import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { changeQuantity, errorText, fetchCardItems, fetchItems, fetchSets, fetchSync, type Card, type Finish, type Item, type MtgSet, type SyncState } from "./api";
import { defaults, displayName, progressBySet, type SetProgress } from "./cards";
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
  sync: SyncState | null;
  prefs: UiPrefs;
  setPrefs: (p: Partial<UiPrefs>) => void;
  reload: () => Promise<void>;
  refreshCard: (cardId: string) => Promise<void>;
  /** Devuelve si el cambio se guardó. */
  change: (card: Card, delta: number, finish: Finish, language: string, condition?: string) => Promise<boolean>;
  /** Añade una copia y ofrece deshacerlo. */
  quickAdd: (card: Card) => Promise<void>;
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
      const [s, i, y] = await Promise.all([fetchSets(), fetchItems(), fetchSync()]);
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

  const quickAdd = useCallback(async (card: Card) => {
    const d = defaults(card, prefs.language);
    if (!(await change(card, 1, d.finish, d.language))) return;
    toast(`Añadida: ${displayName(card, prefs.language)}`, {
      id: "add", action: { label: "Deshacer", onClick: () => void change(card, -1, d.finish, d.language) }
    });
  }, [change, prefs.language]);

  const byCard = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const i of items) m.set(i.card_id, [...(m.get(i.card_id) ?? []), i]);
    return m;
  }, [items]);
  const progress = useMemo(() => progressBySet(items), [items]);
  const setMap = useMemo(() => new Map(sets.map((s) => [s.code, s])), [sets]);

  const value = useMemo<Store>(
    () => ({ loading, error, sets, setMap, items, byCard, progress, sync, prefs, setPrefs, reload, refreshCard, change, quickAdd }),
    [loading, error, sets, setMap, items, byCard, progress, sync, prefs, setPrefs, reload, refreshCard, change, quickAdd]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
