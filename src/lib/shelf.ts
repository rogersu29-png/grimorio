// Mazos de otros: los que se han vendido hechos y los que ganan torneos. La base de datos los manda como listas de datos sueltos (función «shelf») para que pesen poco.
import { useCallback, useEffect, useState } from "react";
import { errorText, supabase, type Item } from "./api";
import type { Deck, DeckRow } from "./decks";
import { FORMAT_LABELS } from "./mtg";
import { readSaved, save } from "./saved";
import { signature } from "./shelfText";
import { useStore } from "./store";

export * from "./shelfText";

export type ShelfKind = "shop" | "event";
export interface ShelfEvent { id: number; name: string; format: string; held: string; players: number; /** 3: mundial, Pro Tour y regionales. 2: clasificatorios. 1: Challenge de MTGO. */ level: 1 | 2 | 3 }
export interface ShelfDeck {
  id: number; name: string; type: string; set: string | null; day: string; colors: string[]; total: number; /** Euros, con la edición más barata de cada carta y sin básicas. */ cost: number | null; /** Lo que cuesta completarlo con lo que hay en el álbum. */ left: number | null; unpriced: number;
  /** Cuántas se tienen, y cuántas de ellas son básicas que se dan por hechas. */ own: number; free: number;
  lead: { id: string; name: string; es: string | null; artist: string | null } | null; mate: { name: string; es: string | null } | null; event: ShelfEvent | null; place: number; player: string;
  /** El mejor clasificado de su torneo. No siempre es el ganador: de algunos Pro Tour la fuente solo trae el mazo de draft del campeón, que no se guarda. */ best: boolean;
}
export interface Shelf { decks: ShelfDeck[]; events: ShelfEvent[] }

type Row = [number, string | null, string | null, string | null, string | null, number, number, number | null, number, number, string | null, string | null, string | null, string | null, number | null, number | null, string | null, string | null, string | null, number, number];
type EventRow = [number, string, string, string, number, 1 | 2 | 3];
export interface Raw { decks: Row[]; events: EventRow[] }

export const colorsOf = (bits: number) => ["W", "U", "B", "R", "G"].filter((_, i) => bits & (1 << i));
export function unpack(raw: Raw): Shelf {
  const events = raw.events.map(([id, name, format, held, players, level]) => ({ id, name, format, held, players, level })), byId = new Map(events.map((e) => [e.id, e]));
  const top = new Map<number, number>();
  for (const r of raw.decks) if (r[14] !== null && r[15] !== null) top.set(r[14], Math.min(r[15], top.get(r[14]) ?? r[15]));
  const decks = raw.decks.map(([id, name, type, set, day, colors, total, cost, unpriced, own, leadId, lead, leadEs, artist, event, place, player, mate, mateEs, free, worth]): ShelfDeck => {
    const e = event === null ? null : byId.get(event) ?? null;
    return {
      id, name: name ?? "", type: type ?? "", set, day: day ?? e?.held ?? "", colors: colorsOf(colors), total, cost: cost === null ? null : cost / 100, left: cost === null ? null : Math.max(0, cost - worth) / 100, unpriced, own, free: free ?? 0,
      lead: leadId && lead ? { id: leadId, name: lead, es: leadEs, artist } : null, mate: mate ? { name: mate, es: mateEs } : null, event: e, place: place ?? 0, player: player ?? "", best: event !== null && place === top.get(event)
    };
  });
  return { decks, events };
}

export const deckTitle = (d: ShelfDeck, lang: string) => d.name || signature(d, lang);
export const leadArt = (id: string | null | undefined) => (id ? `https://cards.scryfall.io/art_crop/front/${id[0]}/${id[1]}/${id}.jpg` : null);

const EVENT_FORMATS: Record<string, string> = { "Duel Commander": "Duel Commander" };
export const eventFormat = (f: string) => EVENT_FORMATS[f] ?? FORMAT_LABELS[f.toLowerCase()] ?? f;
export const placeText = (n: number) => `${n}.º`;

async function fetchShelf(kind: ShelfKind, basics: boolean): Promise<Raw> {
  const { data, error } = await supabase.rpc("shelf", { p_kind: kind, p_basics: basics }, { get: true });
  if (error) throw error;
  return data as Raw;
}
/** «items»: el álbum con el que se contó cuántas se tienen. Si ha cambiado, se vuelve a pedir. */
const seen = new Map<string, { at: number; shelf: Shelf; items: Item[] }>(), FRESH_MS = 10 * 60_000;

/** El catálogo. Sale al momento con lo último que se vio en este dispositivo, también sin conexión, y se renueva por detrás. */
export function useShelf(kind: ShelfKind) {
  const { userId, prefs, items } = useStore(), key = `${kind}${prefs.basics ? "" : "-sin-basicas"}`, had = seen.get(key);
  const [got, setGot] = useState<{ key: string; shelf: Shelf } | null>(had ? { key, shelf: had.shelf } : null), [error, setError] = useState<string | null>(null), [turn, setTurn] = useState(0);
  useEffect(() => {
    let live = true;
    const put = (shelf: Shelf) => { if (live) setGot({ key, shelf }); };
    const now = seen.get(key);
    if (now) put(now.shelf); else void readSaved<Raw>(userId, `catalogo-${key}`).then((s) => { if (s && !seen.has(key)) put(unpack(s.data)); });
    if (now && now.items === items && Date.now() - now.at < FRESH_MS && !turn) return () => { live = false; };
    setError(null);
    fetchShelf(kind, prefs.basics).then((raw) => { const shelf = unpack(raw); seen.set(key, { at: Date.now(), shelf, items }); put(shelf); void save(userId, `catalogo-${key}`, raw); })
      .catch((e) => live && setError(errorText(e)));
    return () => { live = false; };
  }, [key, userId, turn, items]);
  const retry = useCallback(() => setTurn((n) => n + 1), []);
  return { shelf: got?.key === key ? got.shelf : null, error, retry };
}

/** Un mazo del catálogo con sus cartas. */
export interface ShelfFull {
  id: number; name: string | null; type: string | null; set_code: string | null; released: string | null; lost: number; place: number | null; player: string | null; url: string | null; format: string;
  lead: string | null; lead_es: string | null; mate: string | null; mate_es: string | null; lead_id: string | null; event: (Omit<ShelfEvent, "id"> & { url: string | null }) | null; cards: DeckRow[];
}
const opened = new Map<number, ShelfFull>();
export const seenDeck = (id: number) => opened.get(id) ?? null;
export async function fetchShelfDeck(id: number): Promise<ShelfFull | null> {
  const { data, error } = await supabase.rpc("shelf_deck", { p_id: id }, { get: true });
  if (error) throw error;
  const deck = data as ShelfFull | null;
  if (deck) { opened.delete(id); opened.set(id, deck); if (opened.size > 12) opened.delete(opened.keys().next().value!); }
  return deck;
}
/** Con la forma de los mazos del usuario, para contar qué se tiene y qué falta con las mismas reglas. */
export const asDeck = (d: ShelfFull, name: string): Deck => ({ id: `catalogo-${d.id}`, name, description: "", format: d.format === "duel" ? "commander" : d.format, built_at: null, created_at: "", cards: d.cards });
