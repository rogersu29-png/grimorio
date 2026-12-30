import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { errorText, isNetwork, isRefusal, once, Unsure, fetchCardItems, fetchItems, fetchPriceRefs, fetchSets, fetchSync, fetchValuation, type Card, type DayValue, type Finish, type Item, type MtgSet, type PriceRef, type SyncState } from "./api";
import { copiesOf, defaults, displayName, itemValue, plural, progressBySet, type SetProgress } from "./cards";
import { dropEntry, dropRefused, holdEntry, holdRefused, isNew, lane, nextTry, openEntries, openRefused, TELL, tooLate, withPending, type Entry, type Op, type Refused } from "./outbox";
import { forgetOthers, readSaved, save } from "./saved";
import { inSpanish } from "./setNames";
import { madridToday, type Point } from "./value";
import { loadUiPrefs, saveUiPrefs, applyPrefs, type UiPrefs } from "./uiPrefs";
import { toast } from "sonner";

/** De cuándo es lo que se ve: al día, esperando respuesta con lo guardado delante, o sin poder actualizar. */
export interface Freshness { state: "ok" | "waiting" | "failed"; at: string | null }
interface Base { sets: MtgSet[]; refs: PriceRef[]; days: DayValue[]; sync: SyncState | null }
interface Store {
  userId: string;
  loading: boolean;
  error: string | null;
  freshness: Freshness;
  /** Sube con cada lectura completa: quien dependa de los datos sabe cuándo volver a pedir los suyos. */
  stamp: number;
  sets: MtgSet[];
  setMap: Map<string, MtgSet>;
  items: Item[];
  byCard: Map<string, Item[]>;
  progress: Map<string, SetProgress>;
  /** Precio anterior de cada carta de la colección. */
  refs: Map<string, PriceRef>;
  /** Valor de la colección cada día. El último es el de hoy, al momento. */
  valuation: Point[];
  historyOk: boolean;
  sync: SyncState | null;
  prefs: UiPrefs;
  setPrefs: (p: Partial<UiPrefs>) => void;
  reload: () => Promise<void>;
  refreshCard: (cardId: string) => Promise<void>;
  /** Un cambio que necesita conexión. Antes se envía lo pendiente. Devuelve si se guardó. */
  apply: (cardId: string, job: () => Promise<unknown>) => Promise<boolean>;
  /** Cambios hechos aquí que faltan por guardar, y los que el servidor ha rechazado. */
  pending: Entry[];
  refused: Refused[];
  /** Hay cambios esperando y ahora mismo no se pueden enviar. */
  stuck: boolean;
  /** Cartas con copias esperando a guardarse. */
  waiting: ReadonlySet<string>;
  flush: (now?: boolean) => Promise<boolean>;
  /** Hay un envío sin respuesta: lo que se lea ahora podría incluirlo ya. */
  unsure: () => boolean;
  dismiss: (key: string) => void;
  /** Quita un cambio con el que el servidor falla una y otra vez. */
  forget: (key: string) => void;
  /** Apunta un cambio y lo envía en cuanto se pueda. Se ve al momento. Devuelve false si el servidor lo rechaza. */
  push: (op: Op, p: Entry["p"], card: Card) => Promise<boolean>;
  /** Los mazos se releen aparte: aquí dicen cómo, cuando se ha guardado un cambio suyo. */
  onDeckSaved: React.RefObject<((e: Entry, last: boolean) => Promise<() => void>) | null>;
  /** Suma o quita copias de una línea concreta. */
  changeLine: (item: Item, delta: number) => Promise<boolean>;
  /** Devuelve si el cambio se guardó o ha quedado apuntado. */
  change: (card: Card, delta: number, finish: Finish, language: string, condition?: string) => Promise<boolean>;
  /** Suma o resta una copia desde la lista, del acabado que toque o del que se diga. Devuelve false si hay varias versiones y toca elegir cuál quitar. */
  quickChange: (card: Card, delta: 1 | -1, finish?: Finish) => boolean;
  /** Vuelve a pedir los cambios de precio. */
  refreshRefs: () => Promise<void>;
}

const Ctx = createContext<Store | null>(null);
export const useStore = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error("Falta StoreProvider");
  return s;
};

const SLOW = "lento";
/** Cada cuánto se vuelve a intentar mientras el servidor no conteste. */
const RETRY_MS = 15_000;
/** Veces que se insiste cuando el servidor falla por dentro, antes de darlo por rechazado. */
const GIVE_UP = 5;
/** Cartas o mazos distintos con los que tiene que fallar el servidor para dar por hecho que falla con todo. */
const DOWN = 3;
const full = () => toast.error("No queda sitio en el dispositivo para guardar el cambio. No cierres la app hasta que se envíe.", { id: "lleno", duration: 10_000 });

export function StoreProvider({ userId, children }: { userId: string; children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [given, setSets] = useState<MtgSet[]>([]);
  // Lo que dice el servidor. Lo que se ve lleva encima los cambios pendientes.
  const [base, setItems] = useState<Item[]>([]);
  const [pending, setPending] = useState<Entry[]>(() => openEntries(userId)), [refused, setRefused] = useState<Refused[]>(() => openRefused(userId)), [stuck, setStuck] = useState(false);
  const items = useMemo(() => withPending(base, pending), [base, pending]);
  const [refs, setRefs] = useState<Map<string, PriceRef>>(new Map());
  const [days, setDays] = useState<DayValue[]>([]);
  const [historyOk, setHistoryOk] = useState(true);
  const [sync, setSync] = useState<SyncState | null>(null);
  const [prefs, setPrefsState] = useState<UiPrefs>(loadUiPrefs);
  const sets = useMemo(() => (prefs.language === "es" ? inSpanish(given) : given), [given, prefs.language]);
  const [freshness, setFreshness] = useState<Freshness>({ state: "waiting", at: null }), [stamp, setStamp] = useState(0);
  const queue = useRef<Entry[]>(pending), sending = useRef<Promise<boolean> | null>(null), waiters = useRef(new Map<string, (ok: boolean) => void>()), again = useRef(0), seen = useRef(items), onDeckSaved = useRef<((e: Entry, last: boolean) => Promise<() => void>) | null>(null);
  seen.current = items;
  const changes = useRef(0), read = useRef(false), shown = useRef(false), retry = useRef(0), opened = useRef<Promise<void>>(Promise.resolve());

  const setPrefs = useCallback((p: Partial<UiPrefs>) => setPrefsState((old) => ({ ...old, ...p })), []);
  useEffect(() => {
    applyPrefs(prefs);
    saveUiPrefs(prefs);
  }, [prefs]);

  const flushRef = useRef<(now?: boolean) => Promise<boolean>>(() => Promise.resolve(true));
  /**
   * Envía lo pendiente. Los cambios de una misma carta o mazo van en orden; si el servidor falla con una, las demás siguen.
   * Devuelve si no queda nada, o solo cambios con los que el servidor falla. now: probar también los que esperan su hora.
   */
  const flush = useCallback((now = false): Promise<boolean> => {
    // Si ya se está enviando y ahora se pide probarlo todo, se hace otra pasada al acabar.
    if (sending.current) return now ? sending.current.then(() => flushRef.current(true)) : sending.current;
    clearTimeout(again.current);
    if (!queue.current.length) return Promise.resolve(true);
    const leave = (e: Entry, ok: boolean, commit?: () => void) => {
      queue.current = queue.current.filter((x) => x.key !== e.key);
      dropEntry(userId, e.key);
      // Las dos cosas a la vez: si no, la cifra daría un salto.
      commit?.();
      setPending(queue.current);
      waiters.current.get(e.key)?.(ok);
      waiters.current.delete(e.key);
    };
    let sent = 0;
    const skip = new Set<string>();
    let broken = 0;
    // Si tarda, se dice que falta por guardar.
    const slow = setTimeout(() => setStuck(true), 4000);
    const run = async () => {
      for (;;) {
        const e = queue.current.find((x) => !skip.has(lane(x)));
        if (!e) break;
        if (!now && e.after && e.after > new Date().toISOString()) { skip.add(lane(e)); continue; }
        const late = e.off || e.tries > 0 || Date.now() - Date.parse(e.at) > 5000;
        try {
          if (tooLate(e)) throw Object.assign(new Error("Se envió hace más de 25 días y no se sabe si llegó. Mira cuántas tienes."), { status: 410 });
          await once(e.op, e.p, e.key, userId);
        } catch (err) {
          const tries = e.tries + 1;
          if (isRefusal(err) || (!isNetwork(err) && !(err instanceof Unsure) && tries >= GIVE_UP)) {
            const no: Refused = { key: e.key, at: new Date().toISOString(), card: e.card, delta: Number(e.p.delta), why: errorText(err) };
            holdRefused(userId, no);
            setRefused((l) => [no, ...l]);
            toast.error(no.why);
            leave(e, false);
            continue;
          }
          const only = err instanceof Unsure && err.status === 500;
          // Sin red ni siquiera ha salido de aquí: no cuenta como intento.
          if (navigator.onLine) {
            const next: Entry = { ...e, tries, sent: err instanceof Unsure && err.undone ? undefined : e.sent ?? new Date().toISOString(), why: only ? err.message : undefined, after: only ? nextTry(tries) : undefined };
            if (!holdEntry(userId, next)) full();
            queue.current = queue.current.map((x) => (x.key === e.key ? next : x));
            setPending(queue.current);
            if (only && tries === TELL) toast.error(`${displayName(e.card, loadUiPrefs().language)}: el servidor falla al guardar este cambio. Sigue apuntado y los demás se guardan con normalidad. Está en Ajustes.`, { duration: 8000 });
          }
          // Si falla con varias cartas distintas, no es cosa de una: se espera.
          if (!only || ++broken >= DOWN) return false;
          skip.add(lane(e));
          continue;
        }
        changes.current++;
        if (late) sent++;
        const last = !queue.current.some((x) => x.key !== e.key && (e.op === "set_deck_card" ? x.p.deck === e.p.deck : x.op !== "set_deck_card" && x.card.id === e.card.id));
        if (e.op === "set_deck_card") leave(e, true, await onDeckSaved.current?.(e, last).catch(() => undefined));
        else {
          const fold = () => setItems((old) => withPending(old, [e]));
          // Con más cambios de la misma carta detrás, se relee al final.
          const fresh = last ? await fetchCardItems(e.card.id).catch(() => null) : null;
          if (fresh && late && copiesOf(fresh) !== copiesOf(seen.current.filter((i) => i.card_id === e.card.id)) && !queue.current.some((x) => x.key !== e.key && x.card.id === e.card.id))
            toast(`${displayName(e.card, loadUiPrefs().language)}: ahora tienes ${copiesOf(fresh)}. También se cambió en otro dispositivo.`);
          leave(e, true, fresh ? () => setItems((old) => [...old.filter((i) => i.card_id !== e.card.id), ...fresh]) : fold);
        }
      }
      return queue.current.every((x) => x.why);
    };
    sending.current = run().then((done) => {
      const left = queue.current.length > 0;
      sending.current = null;
      clearTimeout(slow);
      setStuck(left);
      // Apuntado queda: quien esperaba ya puede seguir.
      if (left) { for (const ok of waiters.current.values()) ok(true); waiters.current.clear(); }
      if (done && sent) toast(`${plural(sent, "cambio guardado", "cambios guardados")}.`);
      const later = () => { if (document.visibilityState === "visible" && navigator.onLine) void flush(); else again.current = window.setTimeout(later, RETRY_MS); };
      if (left) again.current = window.setTimeout(later, done ? Math.max(RETRY_MS, Math.min(...queue.current.map((x) => Date.parse(x.after ?? "") || 0)) - Date.now()) : RETRY_MS);
      return done;
    });
    return sending.current;
  }, [userId]);
  flushRef.current = flush;

  const push = useCallback((op: Op, p: Entry["p"], card: Card) => {
    const e: Entry = { key: crypto.randomUUID(), n: (queue.current.at(-1)?.n ?? 0) + 1, at: new Date().toISOString(), op, p, card, tries: 0, off: !navigator.onLine };
    const kept = holdEntry(userId, e), asked = new Promise<boolean>((done) => waiters.current.set(e.key, done));
    queue.current = [...queue.current, e];
    setPending(queue.current);
    if (!kept && !navigator.onLine) full();
    // Instalada, se pide al navegador que no borre lo pendiente si necesita sitio.
    if (!navigator.onLine && matchMedia("(display-mode: standalone)").matches) void navigator.storage?.persist?.().catch(() => undefined);
    void flush();
    return navigator.onLine ? asked : Promise.resolve(true);
  }, [flush, userId]);
  const dismiss = useCallback((key: string) => { dropRefused(userId, key); setRefused((l) => l.filter((x) => x.key !== key)); }, [userId]);

  /** Quita un cambio con el que falla el servidor. Solo a petición del usuario. */
  const forget = useCallback((key: string) => { queue.current = queue.current.filter((x) => x.key !== key); dropEntry(userId, key); setPending(queue.current); setStuck(queue.current.length > 0); waiters.current.delete(key); }, [userId]);

  const unsure = useCallback(() => queue.current.some((e) => e.tries > 0 && !!e.sent && e.tries < (e.why ? 2 : GIVE_UP)), []);
  const reload = useCallback(async (): Promise<void> => {
    clearTimeout(retry.current);
    // Primero se envía lo pendiente: así lo que se lee ya lo incluye.
    await flush();
    const before = changes.current;
    try {
      if (!navigator.onLine) throw new Error("Sin conexión");
      // Un envío sin respuesta puede estar ya guardado: leer ahora lo contaría dos veces. Si hay algo que enseñar, se espera un poco.
      if (unsure()) { await opened.current; if (shown.current) throw new Error("no contesta"); }
      // Si falla el histórico o la fecha de los precios, la app sigue: solo se queda sin ese dato.
      const [s, i, y, p, v] = await Promise.all([fetchSets(), fetchItems(), fetchSync().catch(() => null), fetchPriceRefs().catch(() => null), fetchValuation().catch(() => null)]);
      // Se ha cambiado algo mientras se leía: lo leído ya es viejo.
      if (changes.current !== before) return void reload();
      read.current = shown.current = true;
      if (v) setDays(v);
      setHistoryOk(v !== null);
      if (p) setRefs(new Map(p.map((r) => [r.card_id, r])));
      setSets(s);
      setItems(i);
      if (y) setSync(y);
      setError(null);
      setFreshness({ state: "ok", at: new Date().toISOString() });
      setStamp((n) => n + 1);
    } catch (e) {
      // Sin red falla al instante: antes de enseñar el aviso, que esté puesto lo guardado.
      await opened.current;
      setError(errorText(e));
      setFreshness((f) => ({ ...f, state: "failed" }));
      const again = () => { if (document.visibilityState === "visible" && navigator.onLine) void reload(); else retry.current = window.setTimeout(again, RETRY_MS); };
      retry.current = window.setTimeout(again, RETRY_MS);
    } finally {
      setLoading(false);
    }
  }, [flush, unsure]);
  useEffect(() => {
    let live = true;
    void forgetOthers(userId);
    // Primero lo guardado, si llega antes que el servidor.
    opened.current = Promise.all([readSaved<Base>(userId, "base"), readSaved<Item[]>(userId, "cartas")]).then(([b, i]) => {
      if (!live || read.current || !b || !i) return;
      shown.current = true;
      setSets(b.data.sets); setItems(i.data); setDays(b.data.days); setSync(b.data.sync); setRefs(new Map(b.data.refs.map((r) => [r.card_id, r])));
      setFreshness((f) => ({ ...f, at: b.at < i.at ? b.at : i.at }));
      setLoading(false);
    });
    // Al abrir se prueba también lo que esperaba su hora.
    void flush(true);
    void reload();
    const back = () => { void flush(true); void reload(); }, gone = () => setStuck(queue.current.length > 0);
    window.addEventListener("online", back);
    window.addEventListener("offline", gone);
    return () => { live = false; clearTimeout(retry.current); clearTimeout(again.current); window.removeEventListener("online", back); window.removeEventListener("offline", gone); };
  }, [reload, flush, userId]);
  // Se guarda al rato de dejar de cambiar, no en cada pulsación.
  useEffect(() => { if (!read.current) return; const t = setTimeout(() => void save(userId, "base", { sets: given, refs: [...refs.values()], days, sync } satisfies Base), 1500); return () => clearTimeout(t); }, [userId, given, refs, days, sync, stamp]);
  useEffect(() => { if (!read.current) return; const t = setTimeout(() => void save(userId, "cartas", base), 1500); return () => clearTimeout(t); }, [userId, base, stamp]);

  // Al volver a la app se recogen los cambios hechos desde el otro dispositivo.
  useEffect(() => {
    let last = Date.now();
    const onShow = () => {
      if (document.visibilityState === "visible" && Date.now() - last > 30_000) {
        last = Date.now();
        void flush(true);
        void reload();
      }
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [reload, flush]);

  const refreshRefs = useCallback(async () => {
    const p = await fetchPriceRefs().catch(() => null);
    if (p) setRefs(new Map(p.map((r) => [r.card_id, r])));
  }, []);

  const refreshCard = useCallback(async (cardId: string) => {
    const fresh = await fetchCardItems(cardId);
    changes.current++;
    setItems((old) => [...old.filter((i) => i.card_id !== cardId), ...fresh]);
  }, []);

  /** Hace un cambio en una carta y la vuelve a leer. Devuelve si se guardó. */
  const apply = useCallback(async (cardId: string, job: () => Promise<unknown>) => {
    const slow = setTimeout(() => toast.loading("Guardando. La conexión va lenta.", { id: SLOW }), 2500);
    try {
      if (!(await flush())) throw new Error(navigator.onLine ? "no contesta" : "Sin conexión");
      await job();
      changes.current++;
      // Guardado está. Si no se puede volver a leer la carta, se lee todo en cuanto conteste el servidor.
      await refreshCard(cardId).catch(() => { toast("Guardado. Lo verás en cuanto vuelva la conexión."); void reload(); });
      return true;
    } catch (e) {
      toast.error(errorText(e));
      if (e instanceof Unsure || isNetwork(e)) { changes.current++; void reload(); }
      return false;
    } finally { clearTimeout(slow); toast.dismiss(SLOW); }
  }, [flush, refreshCard, reload]);

  const change = useCallback((card: Card, delta: number, finish: Finish, language: string, condition = "NM") => push("change_quantity", { card: card.id, delta, finish, language, condition }, card), [push]);
  const changeLine = useCallback((i: Item, delta: number) => (isNew(i) ? change(i.card, delta, i.finish, i.language, i.condition) : push("change_item", { item: i.id, delta }, i.card)), [change, push]);

  const waiting = useMemo(() => new Set(stuck ? pending.filter((e) => e.op !== "set_deck_card").map((e) => e.card.id) : []), [stuck, pending]);
  const byCard = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const i of items) m.set(i.card_id, [...(m.get(i.card_id) ?? []), i]);
    return m;
  }, [items]);
  const quickChange = useCallback((card: Card, delta: 1 | -1, finish?: Finish) => {
    const d = { ...defaults(card, prefs.language), ...(finish && { finish }) };
    if (delta === 1) { void change(card, 1, d.finish, d.language); return true; }
    const mine = (byCard.get(card.id) ?? []).filter((i) => !finish || i.finish === finish);
    const item = mine.find((i) => i.finish === d.finish && i.language === d.language && i.condition === "NM") ?? (mine.length === 1 ? mine[0] : undefined);
    // Si hay copias con coste, sitio o notas, se elige en la ficha cuál sale.
    if (!item || mine.filter((i) => i.finish === item.finish && i.language === item.language && i.condition === item.condition).length > 1) return false;
    void change(card, -1, item.finish, item.language, item.condition);
    return true;
  }, [byCard, change, prefs.language]);
  const progress = useMemo(() => progressBySet(items), [items]);
  const valuation = useMemo<Point[]>(() => {
    const today = madridToday(), total = items.reduce((n, i) => n + itemValue(i), 0);
    const past = days.map((d) => ({ day: d.day, value: Number(d.total_eur), flow: Number(d.moved ?? 0) }));
    const last = past[past.length - 1];
    if (items.length === 0 && !last) return [];
    // Lo que se añade o se quita con la app abierta cuenta como movimiento de hoy.
    if (last?.day === today) return [...past.slice(0, -1), { ...last, value: total, flow: past.length > 1 ? last.flow + total - last.value : 0 }];
    return [...past, { day: today, value: total, flow: last ? total - last.value : 0 }];
  }, [days, items]);
  const setMap = useMemo(() => new Map(sets.map((s) => [s.code, s])), [sets]);

  const value = useMemo<Store>(
    () => ({ userId, loading, error, freshness, stamp, sets, setMap, items, byCard, progress, refs, valuation, historyOk, sync, prefs, setPrefs, reload, refreshCard, apply, pending, refused, stuck, waiting, flush, unsure, dismiss, forget, push, onDeckSaved, changeLine, refreshRefs, change, quickChange }),
    [userId, loading, error, freshness, stamp, sets, setMap, items, byCard, progress, refs, valuation, historyOk, sync, prefs, setPrefs, reload, refreshCard, apply, pending, refused, stuck, waiting, flush, unsure, dismiss, forget, push, changeLine, refreshRefs, change, quickChange]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
