import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Card, Finish, ScannedLine } from "../api";
import type { Quad } from "./geometry";
import { dropBox, type Box } from "./keep";
import type { Seen } from "./scanner";

/** Una carta escaneada. Se queda en el dispositivo hasta que se confirma la lista. */
export interface Scan {
  id: string;
  photo: string;
  /** ready: lista para añadir; pick: hay que elegir versión; none: no se reconoce; wait: falta conexión para saber cuál es. */
  state: "ready" | "pick" | "none" | "wait";
  card: Card | null;
  options: Card[];
  why?: "versions" | "text" | "weak";
  finish: Finish;
  language: string;
  quantity: number;
  /** Se ha escaneado más de una vez: puede ser la misma copia. */
  repeated: boolean;
  /** Hay otra versión igual, salvo por un sello: se ha puesto la normal. */
  stamped?: boolean;
  seen?: Seen;
}
export type Entry = Omit<Scan, "id" | "quantity" | "repeated">;
/** Una carta señalada en una foto de la caja. */
export interface Mark { at: number; quad: Quad; /** Con qué carta de la caja se corresponde, cuando ya se sabe cuál es. */ id: string | null; /** Lo que ha visto el escáner: basta para saber si se tiene, sin conexión. */ seen: { ids: string[]; oracles: string[]; sure: boolean } | null }
/** Una foto de la caja. «busy»: todavía se está mirando. */
export interface Shot { id: string; url: string; w: number; h: number; busy: boolean; marks: Mark[] }
/** Lo que se recuerda mientras la app está abierta, al ir a otra pantalla y volver. */
export const session: {
  /** La última carta apuntada: si sigue en la mesa, no se apunta otra vez. */ latest: { art: string; card: string | null; entry: Entry; id: string } | null;
  /** Las cartas y las fotos de la caja. «asked»: ya se ha mirado si había una guardada. */ box: Box; asked: boolean;
} = { latest: null, box: { cards: [], shots: [] }, asked: false };
interface Saved { scans: Scan[]; /** Último envío: si se corta, se repite con el mismo número para no duplicar. */ sent: { batch: string; lines: string } | null; set: string }
interface List extends Saved {
  /** De quién es la lista. */ user: string;
  /** Añade un escaneo. Si ya estaba la misma carta, suma una copia y devuelve cuántas van. */
  add: (s: Entry) => { id: string; quantity: number };
  update: (id: string, patch: Partial<Scan>) => void;
  remove: (id: string) => Scan | undefined;
  restore: (s: Scan[]) => void;
  /** Número de lote para lo que está listo ahora mismo. */
  batchFor: (lines: ScannedLine[]) => string;
  sentOk: (ids: string[]) => void;
  setSet: (code: string) => void;
}

const Ctx = createContext<List | null>(null);
export const useScans = () => { const l = useContext(Ctx); if (!l) throw new Error("Falta ScansProvider"); return l; };
const place = (user: string) => `grimorio_escaner_${user}`;
/** Las fotos y la lista sin añadir se van al cerrar sesión. */
export const forgetScans = (user: string) => { localStorage.removeItem(place(user)); session.latest = null; session.box = { cards: [], shots: [] }; session.asked = false; void dropBox(); };
const EMPTY: Saved = { scans: [], sent: null, set: "" };

function open(key: string): Saved {
  try { return { ...EMPTY, ...(JSON.parse(localStorage.getItem(key) ?? "{}") as Partial<Saved>) }; } catch { return EMPTY; }
}
function save(key: string, s: Saved) {
  try { localStorage.setItem(key, JSON.stringify(s)); }
  catch { try { localStorage.setItem(key, JSON.stringify({ ...s, scans: s.scans.map((x) => ({ ...x, photo: "" })) })); } catch { /* Sin sitio: la lista vive solo mientras la app esté abierta. */ } }
}

export function ScansProvider({ userId, children }: { userId: string; children: React.ReactNode }) {
  const key = place(userId), [data, setData] = useState(() => open(key));
  useEffect(() => save(key, data), [key, data]);
  const patch = useCallback((f: (s: Scan[]) => Scan[]) => setData((d) => ({ ...d, scans: f(d.scans) })), []);

  const add = useCallback<List["add"]>((s) => {
    const twin = s.state === "ready" ? data.scans.find((x) => x.state === "ready" && x.card!.id === s.card!.id && x.finish === s.finish && x.language === s.language) : undefined;
    if (twin) { patch((l) => l.map((x) => (x.id === twin.id ? { ...x, quantity: x.quantity + 1, repeated: true } : x))); return { id: twin.id, quantity: twin.quantity + 1 }; }
    const id = crypto.randomUUID();
    patch((l) => [{ ...s, id, quantity: 1, repeated: false }, ...l]);
    return { id, quantity: 1 };
  }, [data.scans, patch]);
  const update = useCallback<List["update"]>((id, p) => patch((l) => {
    const now = { ...l.find((x) => x.id === id)!, ...p };
    // Si al elegir queda igual que otra de la lista, se juntan.
    const twin = now.state === "ready" ? l.find((x) => x.id !== id && x.state === "ready" && x.card!.id === now.card!.id && x.finish === now.finish && x.language === now.language) : undefined;
    return twin ? l.filter((x) => x.id !== id).map((x) => (x.id === twin.id ? { ...x, quantity: Math.min(99, x.quantity + now.quantity), repeated: true } : x)) : l.map((x) => (x.id === id ? now : x));
  }), [patch]);
  const remove = useCallback<List["remove"]>((id) => { patch((l) => l.filter((x) => x.id !== id)); return data.scans.find((x) => x.id === id); }, [data.scans, patch]);
  const restore = useCallback<List["restore"]>((s) => patch((l) => [...s.filter((x) => !l.some((y) => y.id === x.id)), ...l]), [patch]);
  const batchFor = useCallback<List["batchFor"]>((lines) => {
    const text = JSON.stringify(lines);
    if (data.sent?.lines === text) return data.sent.batch;
    const batch = crypto.randomUUID();
    setData((d) => { const next = { ...d, sent: { batch, lines: text } }; save(key, next); return next; });
    return batch;
  }, [data.sent, key]);
  const sentOk = useCallback<List["sentOk"]>((ids) => setData((d) => ({ ...d, sent: null, scans: d.scans.filter((x) => !ids.includes(x.id)) })), []);
  const setSet = useCallback((set: string) => setData((d) => ({ ...d, set })), []);

  const value = useMemo(() => ({ ...data, user: userId, add, update, remove, restore, batchFor, sentOk, setSet }), [data, userId, add, update, remove, restore, batchFor, sentOk, setSet]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
