import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { changeQuantity, errorText, isNetwork, Unsure, fetchCardItems, fetchItems, fetchPriceRefs, fetchSets, fetchSync, fetchValuation, type Card, type DayValue, type Finish, type Item, type MtgSet, type PriceRef, type SyncState } from "./api";
import { defaults, itemValue, progressBySet, type SetProgress } from "./cards";
import { readSaved, save } from "./saved";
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
  apply: (cardId: string, job: () => Promise<unknown>) => Promise<boolean>;
  /** Devuelve si el cambio se guardó. */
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

export function StoreProvider({ userId, children }: { userId: string; children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sets, setSets] = useState<MtgSet[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [refs, setRefs] = useState<Map<string, PriceRef>>(new Map());
  const [days, setDays] = useState<DayValue[]>([]);
  const [historyOk, setHistoryOk] = useState(true);
  const [sync, setSync] = useState<SyncState | null>(null);
  const [prefs, setPrefsState] = useState<UiPrefs>(loadUiPrefs);
  const [freshness, setFreshness] = useState<Freshness>({ state: "waiting", at: null }), [stamp, setStamp] = useState(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve()), changes = useRef(0), read = useRef(false), retry = useRef(0), opened = useRef<Promise<void>>(Promise.resolve());

  const setPrefs = useCallback((p: Partial<UiPrefs>) => setPrefsState((old) => ({ ...old, ...p })), []);
  useEffect(() => {
    applyPrefs(prefs);
    saveUiPrefs(prefs);
  }, [prefs]);

  const reload = useCallback(async (): Promise<void> => {
    clearTimeout(retry.current);
    await queue.current;
    const before = changes.current;
    try {
      if (!navigator.onLine) throw new Error("Sin conexión");
      // Si falla el histórico o la fecha de los precios, la app sigue: solo se queda sin ese dato.
      const [s, i, y, p, v] = await Promise.all([fetchSets(), fetchItems(), fetchSync().catch(() => null), fetchPriceRefs().catch(() => null), fetchValuation().catch(() => null)]);
      // Se ha cambiado algo mientras se leía: lo leído ya es viejo.
      if (changes.current !== before) return void reload();
      read.current = true;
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
  }, []);
  useEffect(() => {
    let live = true;
    // Primero lo guardado, si llega antes que el servidor.
    opened.current = Promise.all([readSaved<Base>(userId, "base"), readSaved<Item[]>(userId, "cartas")]).then(([b, i]) => {
      if (!live || read.current || !b || !i) return;
      setSets(b.data.sets); setItems(i.data); setDays(b.data.days); setSync(b.data.sync); setRefs(new Map(b.data.refs.map((r) => [r.card_id, r])));
      setFreshness((f) => ({ ...f, at: b.at < i.at ? b.at : i.at }));
      setLoading(false);
    });
    void reload();
    const again = () => void reload();
    window.addEventListener("online", again);
    return () => { live = false; clearTimeout(retry.current); window.removeEventListener("online", again); };
  }, [reload, userId]);
  // Se guarda al rato de dejar de cambiar, no en cada pulsación.
  useEffect(() => { if (!read.current) return; const t = setTimeout(() => void save(userId, "base", { sets, refs: [...refs.values()], days, sync } satisfies Base), 1500); return () => clearTimeout(t); }, [userId, sets, refs, days, sync, stamp]);
  useEffect(() => { if (!read.current) return; const t = setTimeout(() => void save(userId, "cartas", items), 1500); return () => clearTimeout(t); }, [userId, items, stamp]);

  // Al volver a la app se recogen los cambios hechos desde el otro dispositivo.
  useEffect(() => {
    let last = Date.now();
    const onShow = () => {
      if (document.visibilityState === "visible" && Date.now() - last > 30_000) {
        last = Date.now();
        void reload();
      }
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [reload]);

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
  }, [refreshCard, reload]);

  const change = useCallback((card: Card, delta: number, finish: Finish, language: string, condition = "NM") => {
    // En cola: varias pulsaciones seguidas se aplican en orden.
    const task = queue.current.then(() => apply(card.id, () => changeQuantity(card.id, delta, finish, language, condition)));
    queue.current = task;
    return task;
  }, [apply]);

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
    () => ({ userId, loading, error, freshness, stamp, sets, setMap, items, byCard, progress, refs, valuation, historyOk, sync, prefs, setPrefs, reload, refreshCard, apply, refreshRefs, change, quickChange }),
    [userId, loading, error, freshness, stamp, sets, setMap, items, byCard, progress, refs, valuation, historyOk, sync, prefs, setPrefs, reload, refreshCard, apply, refreshRefs, change, quickChange]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
