import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { changeQuantity, errorText, fetchCardItems, fetchItems, fetchSets, fetchSync, type Card, type Finish, type Item, type MtgSet, type SyncState } from "./api";
import { progressBySet, type SetProgress } from "./cards";
import { loadUiPrefs, saveUiPrefs, applyThemeToDocument, type UiPrefs } from "./uiPrefs";
import { ToastHost, type ToastMessage } from "../components/ui";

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
  change: (card: Card, delta: number, finish: Finish, language: string, condition?: string) => Promise<void>;
  notify: (text: string, tone?: "emerald" | "bronze") => void;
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
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const toastId = useRef(0);

  const notify = useCallback((text: string, tone: "emerald" | "bronze" = "emerald") => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-2), { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "bronze" ? 6000 : 2600);
  }, []);

  const setPrefs = useCallback((p: Partial<UiPrefs>) => setPrefsState((old) => ({ ...old, ...p })), []);
  useEffect(() => {
    applyThemeToDocument(prefs.theme);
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
      } catch (e) {
        notify(errorText(e), "bronze");
      }
    });
    queue.current = task;
    return task;
  }, [notify, refreshCard]);

  const byCard = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const i of items) m.set(i.card_id, [...(m.get(i.card_id) ?? []), i]);
    return m;
  }, [items]);
  const progress = useMemo(() => progressBySet(items), [items]);
  const setMap = useMemo(() => new Map(sets.map((s) => [s.code, s])), [sets]);

  const value = useMemo<Store>(
    () => ({ loading, error, sets, setMap, items, byCard, progress, sync, prefs, setPrefs, reload, refreshCard, change, notify }),
    [loading, error, sets, setMap, items, byCard, progress, sync, prefs, setPrefs, reload, refreshCard, change, notify]
  );
  return (
    <Ctx.Provider value={value}>
      {children}
      <ToastHost toasts={toasts} />
    </Ctx.Provider>
  );
}
