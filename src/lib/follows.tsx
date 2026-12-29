import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { addFollow, editFollow, errorText, fetchFollows, removeFollow, seeFollows, type Card, type Finish, type Follow } from "./api";
import { displayName, missingSince, priceFor } from "./cards";
import { readSaved, save } from "./saved";
import { useStore } from "./store";

type Alert = Pick<Follow, "direction" | "target">;
interface Follows {
  /** null: todavía cargando. */
  follows: Follow[] | null;
  error: string | null;
  /** Hay cartas que han llegado a su precio y no se han visto. */
  news: boolean;
  find: (card: Card, finish: Finish) => Follow | undefined;
  follow: (card: Card, finish: Finish, alert?: Alert) => Promise<void>;
  unfollow: (f: Follow) => Promise<void>;
  /** Cambia el aviso. Devuelve si se guardó. */
  setAlert: (f: Follow, alert: Alert) => Promise<boolean>;
  see: () => void;
}
const Ctx = createContext<Follows | null>(null);
export const useFollows = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("Falta FollowsProvider");
  return c;
};

/** Si el precio de ahora cumple el aviso. Un precio que Cardmarket ha dejado de dar no cuenta. */
export function reached({ card, finish, direction, target }: Pick<Follow, "card" | "finish" | "direction" | "target">): boolean {
  const p = priceFor(card, finish);
  return target !== null && p !== null && !missingSince(card, finish) && (direction === "down" ? p <= target : p >= target);
}

export function FollowsProvider({ children }: { children: React.ReactNode }) {
  const { stamp, userId, prefs, refreshRefs } = useStore(), read = useRef(false);
  const [follows, setFollows] = useState<Follow[] | null>(null), [error, setError] = useState<string | null>(null);

  // El almacén se recarga al volver a la app; el seguimiento va con él.
  useEffect(() => {
    if (!stamp) return;
    let live = true;
    fetchFollows().then((l) => { if (live) { read.current = true; setFollows(l); setError(null); } }).catch((e) => live && setError(errorText(e)));
    return () => { live = false; };
  }, [stamp]);
  // Mientras no contesta el servidor, lo que se seguía la última vez.
  useEffect(() => { void readSaved<Follow[]>(userId, "seguimiento").then((s) => { if (s && !read.current) setFollows((l) => l ?? s.data); }); }, [userId]);
  useEffect(() => { if (!follows || !read.current) return; const t = setTimeout(() => void save(userId, "seguimiento", follows), 1500); return () => clearTimeout(t); }, [userId, follows]);

  const find = useCallback((card: Card, finish: Finish) => follows?.find((f) => f.card_id === card.id && f.finish === finish), [follows]);
  const put = (f: Follow) => setFollows((l) => (l ?? []).map((x) => (x.id === f.id ? f : x)));

  const follow = useCallback(async (card: Card, finish: Finish, alert: Alert = { direction: "down", target: null }) => {
    try {
      const f = await addFollow({ card_id: card.id, finish, ...alert });
      setFollows((l) => [f, ...(l ?? []).filter((x) => x.id !== f.id)]);
      void refreshRefs();
    } catch (e) { toast.error(errorText(e)); }
  }, [refreshRefs]);

  const unfollow = useCallback(async (f: Follow) => {
    setFollows((l) => (l ?? []).filter((x) => x.id !== f.id));
    try {
      await removeFollow(f.id);
      toast(`Ya no sigues ${displayName(f.card, prefs.language)}`, { action: { label: "Deshacer", onClick: () => void follow(f.card, f.finish, { direction: f.direction, target: f.target }) } });
    } catch (e) {
      setFollows((l) => [f, ...(l ?? [])]);
      toast.error(errorText(e));
    }
  }, [follow, prefs.language]);

  const setAlert = useCallback(async (f: Follow, { direction, target }: Alert) => {
    try { put(await editFollow(f.id, { direction, target })); return true; } catch (e) { toast.error(errorText(e)); return false; }
  }, []);

  const see = useCallback(() => {
    const ids = (follows ?? []).filter((f) => f.hit_day && !f.seen).map((f) => f.id);
    if (!ids.length) return;
    setFollows((l) => (l ?? []).map((f) => (ids.includes(f.id) ? { ...f, seen: true } : f)));
    // Si no se guarda, el punto vuelve a salir la próxima vez.
    void seeFollows(ids).catch(() => undefined);
  }, [follows]);

  // «Nuevo» solo cuenta con lo que dice el servidor: lo guardado en el dispositivo puede no saber todavía que ya se vio.
  const value = useMemo<Follows>(() => ({ follows, error, news: read.current && !!follows?.some((f) => f.hit_day && !f.seen), find, follow, unfollow, setAlert, see }), [follows, error, find, follow, unfollow, setAlert, see]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
