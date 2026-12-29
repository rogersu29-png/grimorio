import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { changeQuantity, errorText, fetchCardItems, fetchItems, fetchPriceRefs, fetchSets, fetchSync, fetchValuation, type Card, type DayValue, type Finish, type Item, type MtgSet, type PriceRef, type SyncState } from "./api";
import { defaults, itemValue, progressBySet, type SetProgress } from "./cards";
import { madridToday, type Point } from "./value";
import { loadUiPrefs, saveUiPrefs, applyPrefs, type UiPrefs } from "./uiPrefs";
import { toast } from "sonner";

interface Store {
  loading: boolean;
  error: string | null;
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

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sets, setSets] = useState<MtgSet[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [refs, setRefs] = useState<Map<string, PriceRef>>(new Map());
  const [days, setDays] = useState<DayValue[]>([]);
  const [historyOk, setHistoryOk] = useState(true);
  const [sync, setSync] = useState<SyncState | null>(null);
  const [prefs, setPrefsState] = useState<UiPrefs>(loadUiPrefs);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const setPrefs = useCallback((p: Partial<UiPrefs>) => setPrefsState((old) => ({ ...old, ...p })), []);
  useEffect(() => {
    applyPrefs(prefs);
    saveUiPrefs(prefs);
  }, [prefs]);

  const reload = useCallback(async () => {
    try {
      // Si falla el histórico, la app sigue: solo se queda sin porcentajes ni gráfica.
      const [s, i, y, p, v] = await Promise.all([fetchSets(), fetchItems(), fetchSync(), fetchPriceRefs().catch(() => null), fetchValuation().catch(() => null)]);
      if (v) setDays(v);
      setHistoryOk(v !== null);
      if (p) setRefs(new Map(p.map((r) => [r.card_id, r])));
      setSets(s);
      setItems(i);
      setSync(y);
      setError(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => void reload(), [reload]);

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
    setItems((old) => [...old.filter((i) => i.card_id !== cardId), ...fresh]);
  }, []);

  const change = useCallback((card: Card, delta: number, finish: Finish, language: string, condition = "NM") => {
    // En cola: varias pulsaciones seguidas se aplican en orden.
    const task = queue.current.then(async () => {
      try {
        await changeQuantity(card.id, delta, finish, language, condition);
        await refreshCard(card.id);
        return true;
      } catch (e) {
        toast.error(errorText(e));
        return false;
      }
    });
    queue.current = task;
    return task;
  }, [refreshCard]);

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
    () => ({ loading, error, sets, setMap, items, byCard, progress, refs, valuation, historyOk, sync, prefs, setPrefs, reload, refreshCard, refreshRefs, change, quickChange }),
    [loading, error, sets, setMap, items, byCard, progress, refs, valuation, historyOk, sync, prefs, setPrefs, reload, refreshCard, refreshRefs, change, quickChange]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
