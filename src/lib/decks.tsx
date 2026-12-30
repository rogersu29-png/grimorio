import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { errorText, isNetwork, once, supabase, type Card, type Item } from "./api";
import type { Entry } from "./outbox";
import { readSaved, save } from "./saved";
import { displayName, plural } from "./cards";
import { FORMAT_LABELS } from "./mtg";
import { useStore } from "./store";

export type Board = "main" | "side" | "commander";
export type DeckCardData = Card;
export interface DeckRow {
  id: string;
  board: Board;
  quantity: number;
  /** true: tiene que ser justo esta edición; false: vale cualquiera de la misma carta. */
  pinned: boolean;
  legal: string | null;
  identity: string[];
  /** Copias permitidas por la propia carta: 0 es sin límite; null, las normales del formato. */
  copies: number | null;
  /** Precio de la edición más barata que sirve. */
  low: number | null;
  card: DeckCardData;
}
export interface Deck { id: string; name: string; description: string; format: string; built_at: string | null; created_at: string; cards: DeckRow[] }

export const DECK_FORMATS = [{ code: "libre", label: "Sin formato" }, ...["standard", "pioneer", "modern", "legacy", "vintage", "pauper", "commander"].map((code) => ({ code, label: FORMAT_LABELS[code] }))];
export const formatLabel = (code: string) => DECK_FORMATS.find((f) => f.code === code)?.label ?? code;
export const BOARD_LABELS: Record<Board, string> = { commander: "Comandante", main: "Principal", side: "Banquillo" };
export const boardsOf = (format: string): Board[] => (format === "commander" ? ["commander", "main"] : ["main", "side"]);

/** Nombre corto: las cartas con aventura o con dos caras se conocen por la primera parte. */
export const shortName = (c: Card, lang: string) => { const n = displayName(c, lang); return c.has_back || (c.type_line ?? "").includes("Adventure") ? n.split(" // ")[0] : n; };
/** La misma carta en cualquier edición. */
export const cardKey = (c: Card) => c.oracle_id ?? c.id;
export const isBasic = (c: Card) => (c.type_line ?? "").startsWith("Basic");
export const isLand = (c: Card) => /\bLand\b/.test((c.type_line ?? "").split(" // ")[0]);
export const artUrl = (c: Card) => (c.has_image ? `https://cards.scryfall.io/art_crop/front/${c.id[0]}/${c.id[1]}/${c.id}.jpg` : null);
const sum = <T,>(list: Iterable<T>, f: (x: T) => number) => { let n = 0; for (const x of list) n += f(x); return n; };

const TYPES: [string, string][] = [["Creature", "Criaturas"], ["Land", "Tierras"], ["Planeswalker", "Planeswalkers"], ["Battle", "Batallas"], ["Instant", "Instantáneos"], ["Sorcery", "Conjuros"], ["Artifact", "Artefactos"], ["Enchantment", "Encantamientos"]];
const ORDER = ["Comandante", "Criaturas", "Planeswalkers", "Batallas", "Instantáneos", "Conjuros", "Artefactos", "Encantamientos", "Otras", "Tierras", "Banquillo"];
export function groupRows(rows: DeckRow[]) {
  const m = new Map<string, DeckRow[]>();
  for (const r of rows) {
    const front = (r.card.type_line ?? "").split(" // ")[0];
    const name = r.board === "main" ? TYPES.find(([t]) => front.includes(t))?.[1] ?? "Otras" : BOARD_LABELS[r.board];
    m.set(name, [...(m.get(name) ?? []), r]);
  }
  return ORDER.flatMap((name) => (m.has(name) ? [{ name, rows: m.get(name)! }] : []));
}

/** En Commander, la identidad del comandante; en los demás, los colores de las cartas que se juegan. */
export const deckColors = (d: Deck) => ["W", "U", "B", "R", "G"].filter((c) => d.cards.some((r) => r.board === "commander") ? d.cards.some((r) => r.board === "commander" && r.identity.includes(c)) : d.cards.some((r) => r.board !== "side" && !isLand(r.card) && r.card.colors.includes(c)));
/** La portada es el comandante o, si no hay, la carta más cara del mazo. */
export function deckCover(d: Deck): DeckRow | undefined {
  const rows = d.cards.filter((r) => r.card.has_image);
  return rows.find((r) => r.board === "commander") ?? [...rows].filter((r) => !isBasic(r.card)).sort((a, b) => (b.card.eur_min ?? 0) - (a.card.eur_min ?? 0))[0] ?? rows[0];
}
/** Cartas por coste de maná (0 a 6 o más), sin tierras ni banquillo. */
export function manaCurve(d: Deck): number[] {
  const out = [0, 0, 0, 0, 0, 0, 0];
  for (const r of d.cards) if (r.board !== "side" && !isLand(r.card)) out[Math.min(6, Math.floor(r.card.cmc ?? 0))] += r.quantity;
  return out;
}

/** Comprueba tamaño, copias, legalidad y colores según el formato. */
export function review(d: Deck, lang: string) {
  const size = sum(d.cards, (r) => (r.board === "side" ? 0 : r.quantity)), side = sum(d.cards, (r) => (r.board === "side" ? r.quantity : 0));
  const bad = new Map<string, string>(), problems: string[] = [];
  const extra = side ? ` y ${side} de banquillo` : "";
  if (d.format === "libre") return { size, goal: 0, bad, problems, unknown: 0, note: extra ? extra.slice(3).replace(/^./, (c) => c.toUpperCase()) : plural(new Set(d.cards.map((r) => cardKey(r.card))).size, "distinta", "distintas") };
  const commander = d.format === "commander", goal = commander ? 100 : 60;
  const label = formatLabel(d.format);

  /** Cartas de las que no hay datos de legalidad: con alguna, no se puede decir que el mazo sea legal. */
  const unknown = d.cards.filter((r) => r.legal === null && !r.id.startsWith("nueva-")).length;
  const illegal = d.cards.filter((r) => r.legal !== null && r.legal !== "legal" && r.legal !== "restricted");
  for (const r of illegal) bad.set(r.id, r.legal === "banned" ? "Prohibida" : "No legal");
  if (illegal.length) problems.push(illegal.length === 1 ? `${shortName(illegal[0].card, lang)} no se puede jugar en ${label}.` : `${illegal.length} cartas no se pueden jugar en ${label}.`);

  const byCard = new Map<string, DeckRow[]>();
  for (const r of d.cards) byCard.set(cardKey(r.card), [...(byCard.get(cardKey(r.card)) ?? []), r]);
  for (const rows of byCard.values()) {
    const max = rows[0].copies ?? (commander || rows[0].legal === "restricted" ? 1 : 4), n = sum(rows, (r) => r.quantity);
    if (max === 0 || n <= max) continue;
    problems.push(`${shortName(rows[0].card, lang)}: llevas ${n} y el máximo es ${max}.`);
    for (const r of rows) if (!bad.has(r.id)) bad.set(r.id, `Máximo ${max}`);
  }
  if (commander) {
    const chiefs = d.cards.filter((r) => r.board === "commander");
    if (d.cards.length > 0 && chiefs.length === 0) problems.push("Falta elegir el comandante.");
    if (chiefs.length > 0) {
      const allowed = new Set(chiefs.flatMap((r) => r.identity));
      const out = d.cards.filter((r) => r.identity.some((c) => !allowed.has(c)));
      for (const r of out) if (!bad.has(r.id)) bad.set(r.id, "Fuera de color");
      if (out.length) problems.push(`${out.length === 1 ? `${shortName(out[0].card, lang)} tiene` : `${out.length} cartas tienen`} colores que no están en tu comandante.`);
    }
  }
  if (!commander && side > 15) problems.push(`El banquillo admite 15 cartas y llevas ${side}.`);
  const note = size < goal ? `${goal - size === 1 ? "Falta" : "Faltan"} ${goal - size}` : commander && size > goal ? `${size - goal === 1 ? "Sobra" : "Sobran"} ${size - goal}` : side ? `Y ${side} de banquillo` : "Mazo completo";
  return { size, goal, bad, problems, unknown, note };
}

export interface DeckStatus {
  /** Copias disponibles para cada línea. */
  have: Map<string, number>;
  total: number;
  owned: number;
  cost: number;
  /** Copias que faltan y no tienen precio. */
  unpriced: number;
  value: number;
}
interface Hold { deck: Deck; n: number }

/** Reparte las copias de la colección: primero los mazos montados, por orden de montaje; los demás comparten lo que queda. */
export function allocate(decks: Deck[], items: Item[], freeBasics: boolean) {
  const pool = new Map<string, number>(), prints = new Map<string, Set<string>>(), owned = new Map<string, number>();
  for (const i of items) {
    const k = cardKey(i.card);
    pool.set(i.card_id, (pool.get(i.card_id) ?? 0) + i.quantity);
    owned.set(k, (owned.get(k) ?? 0) + i.quantity);
    prints.set(k, (prints.get(k) ?? new Set()).add(i.card_id));
  }
  const status = new Map<string, DeckStatus>(), holds = new Map<string, Hold[]>();
  const fill = (d: Deck, from: Map<string, number>) => {
    const have = new Map<string, number>();
    const s: DeckStatus = { have, total: 0, owned: 0, cost: 0, unpriced: 0, value: 0 };
    // Las líneas con edición fijada eligen antes: las demás se conforman con cualquiera.
    const rank = { commander: 0, main: 1, side: 2 };
    for (const r of [...d.cards].sort((a, b) => Number(b.pinned) - Number(a.pinned) || rank[a.board] - rank[b.board])) {
      let left = r.quantity;
      if (freeBasics && isBasic(r.card)) left = 0;
      else for (const id of r.pinned ? [r.card.id] : [r.card.id, ...(prints.get(cardKey(r.card)) ?? [])]) {
        const n = Math.min(left, from.get(id) ?? 0);
        if (n > 0) { from.set(id, from.get(id)! - n); left -= n; }
      }
      const got = r.quantity - left;
      have.set(r.id, got);
      s.total += r.quantity;
      s.owned += got;
      s.value += r.quantity * (r.card.eur ?? r.card.eur_min ?? r.low ?? 0);
      if (r.low === null) s.unpriced += left; else s.cost += left * r.low;
      if (d.built_at && got > 0 && !(freeBasics && isBasic(r.card))) {
        const k = cardKey(r.card), list = holds.get(k) ?? [], same = list.find((h) => h.deck.id === d.id);
        if (same) same.n += got; else holds.set(k, [...list, { deck: d, n: got }]);
      }
    }
    status.set(d.id, s);
  };
  const built = decks.filter((d) => d.built_at).sort((a, b) => a.built_at!.localeCompare(b.built_at!));
  for (const d of built) fill(d, pool);
  for (const d of decks) if (!d.built_at) fill(d, new Map(pool));
  return { status, holds, owned };
}

/** «Tienes 3, 2 en Pájaros de Dale». Solo cuenta como ocupadas las copias de otros mazos montados. */
export function ownText(owned: number, holds: Hold[] | undefined, except?: string): string {
  if (owned === 0) return "No la tienes";
  const busy = (holds ?? []).filter((h) => h.deck.id !== except);
  return `Tienes ${owned}${busy.map((h) => `, ${h.n} en ${h.deck.name}`).join("")}`;
}

/** Lista en texto, con el formato que entienden las demás apps. */
export function deckText(rows: DeckRow[], count: (r: DeckRow) => number = (r) => r.quantity): string {
  const lines = (b: Board) => rows.filter((r) => r.board === b && count(r) > 0).map((r) => `${count(r)} ${r.card.name}${r.pinned ? ` (${r.card.set_code.toUpperCase()}) ${r.card.collector_number}` : ""}`);
  return ([["commander", "Commander"], ["main", "Deck"], ["side", "Sideboard"]] as const).flatMap(([b, title]) => { const l = lines(b); return l.length ? [[title, ...l].join("\n")] : []; }).join("\n\n");
}

export async function searchDeckCards(q: string, signal: AbortSignal = new AbortController().signal): Promise<Card[]> {
  const { data, error } = await supabase.rpc("search_deck_cards", { q, max_rows: 40 }, { get: true }).abortSignal(signal);
  if (error) throw error;
  return data as Card[];
}
export async function fetchPrintings(oracle: string): Promise<Card[]> {
  const { data, error } = await supabase.from("cards").select("*").eq("oracle_id", oracle).eq("retired", false).limit(1000);
  if (error) throw error;
  return data as Card[];
}

export interface ListCard { card: string; board: Board; quantity: number; pinned: boolean }
/** Qué carta es cada línea de una lista. Las que no aparecen en el resultado no se han encontrado. */
export async function matchCards(lines: { name: string; set?: string; num?: string }[]): Promise<Map<number, { card: Card; exact: boolean }>> {
  const { data, error } = await supabase.rpc("match_cards", { p: lines.map((l, i) => ({ i, name: l.name, set: l.set, num: l.num })) });
  if (error) throw error;
  return new Map((data as { i: number; card: Card; exact: boolean }[]).map((x) => [x.i, x]));
}

interface DecksStore extends ReturnType<typeof allocate> {
  decks: Deck[] | null;
  error: string | null;
  reload: () => Promise<void>;
  create: (name: string, format: string, cards?: ListCard[], extra?: { /** Solo con cartas propias o para ir completándolo. */ plan?: "own" | "want"; about?: string }) => Promise<string | null>;
  update: (id: string, patch: Partial<Pick<Deck, "name" | "description" | "format" | "built_at">>) => Promise<boolean>;
  duplicate: (id: string) => Promise<string | null>;
  remove: (id: string) => Promise<boolean>;
  changeCard: (deck: string, card: Card, board: Board, delta: number) => void;
  editCard: (deck: string, row: string, patch: { board?: Board; card?: string; pinned?: boolean }) => Promise<boolean>;
}
const Ctx = createContext<DecksStore | null>(null);
export const useDecks = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error("Falta DecksProvider");
  return s;
};

async function fetchDecks(id?: string): Promise<Deck[]> {
  const { data, error } = await supabase.rpc("my_decks", id ? { p_deck: id } : {}, { get: true });
  if (error) throw error;
  return data as Deck[];
}

/** Los mazos como quedarán cuando se guarde lo pendiente. Mismas reglas que set_deck_card en la base de datos. */
function withDeckPending(decks: Deck[], entries: Entry[]): Deck[] {
  let out = decks;
  for (const { op, p, card } of entries) {
    if (op !== "set_deck_card") continue;
    const board = p.board as Board, delta = Number(p.delta);
    out = out.map((d) => {
      if (d.id !== p.deck) return d;
      const row = d.cards.find((r) => r.board === board && r.card.id === card.id) ?? d.cards.find((r) => r.board === board && !r.pinned && cardKey(r.card) === cardKey(card));
      if (!row) return delta <= 0 ? d : { ...d, cards: [...d.cards, { id: `nueva-${board}-${card.id}`, board, quantity: delta, pinned: false, legal: null, identity: [], copies: null, low: card.eur_min, card: { ...card, cmc: (card as DeckCardData).cmc ?? null } }] };
      return { ...d, cards: d.cards.flatMap((r) => (r !== row ? [r] : r.quantity + delta <= 0 ? [] : [{ ...r, quantity: r.quantity + delta }])) };
    });
  }
  return out;
}

export function DecksProvider({ children }: { children: React.ReactNode }) {
  const { items, prefs, userId, stamp, pending: waiting, push, flush, unsure, onDeckSaved } = useStore();
  // Lo que dice el servidor; encima van los cambios pendientes de guardar.
  const [base, setDecks] = useState<Deck[] | null>(null);
  const decks = useMemo(() => base && withDeckPending(base, waiting), [base, waiting]);
  const [error, setError] = useState<string | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const pending = useRef(0);
  /** Lo último leído de la base de datos: si un cambio falla y no se puede releer, se vuelve aquí. */
  const saved = useRef<Deck[] | null>(null);
  /** Si lo que se ve viene del servidor. Mientras no, son los mazos guardados en el dispositivo. */
  const read = useRef(false);

  const reload = useCallback(async () => {
    try {
      await flush();
      if (saved.current && unsure()) throw new Error("no contesta");
      const d = await fetchDecks();
      saved.current = d;
      read.current = true;
      if (pending.current === 0) setDecks(d);
      setError(null);
    } catch (e) {
      read.current = false;
      setError(errorText(e));
    }
  }, [flush, unsure]);
  // Cuando el servidor vuelve a contestar, los mazos que no se pudieron leer se piden otra vez.
  useEffect(() => { if (stamp && !read.current) void reload(); }, [stamp, reload]);
  useEffect(() => { if (!base || !read.current) return; const t = setTimeout(() => void save(userId, "mazos", base), 1500); return () => clearTimeout(t); }, [userId, base]);
  useEffect(() => {
    void readSaved<Deck[]>(userId, "mazos").then((s) => { if (s && !read.current && !saved.current) { saved.current = s.data; setDecks(s.data); } });
    void reload();
    let last = Date.now();
    const onShow = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < 30_000) return;
      last = Date.now();
      void reload();
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [reload, userId]);

  /** Los cambios van en cola. Al vaciarse se vuelve a leer el mazo, y así no se pisan pulsaciones seguidas. */
  const enqueue = useCallback((id: string, job: () => PromiseLike<{ error: unknown } | string | null>) => {
    pending.current++;
    const task = queue.current.then(async () => {
      let ok = true;
      try {
        if (!(await flush())) throw new Error(navigator.onLine ? "no contesta" : "Sin conexión");
        const r = await job();
        if (r && typeof r === "object" && r.error) throw r.error;
      } catch (e) {
        ok = false;
        toast.error(errorText(e));
      }
      if (--pending.current > 0) return ok;
      try {
        const [fresh] = await fetchDecks(id);
        const put = (old: Deck[] | null) => old && (fresh ? old.map((d) => (d.id === id ? fresh : d)) : old.filter((d) => d.id !== id));
        saved.current = put(saved.current);
        if (pending.current === 0) setDecks(put);
      } catch {
        // No se ha podido releer: se vuelve a lo último seguro y se pide todo cuando conteste el servidor.
        read.current = false;
        if (!ok && saved.current) setDecks(saved.current);
      }
      return ok;
    });
    queue.current = task;
    return task;
  }, [flush]);

  // Al guardarse un cambio de un mazo: si no quedan más de ese mazo, se relee; si quedan, se suma a lo que se ve.
  useEffect(() => {
    onDeckSaved.current = async (e, last) => {
      const id = String(e.p.deck), fresh = last ? await fetchDecks(id).then((l) => l[0] ?? null, () => undefined) : undefined;
      if (fresh === undefined && last) read.current = false;
      const put = (old: Deck[] | null) => old && (fresh ? old.map((d) => (d.id === id ? fresh : d)) : fresh === null ? old.filter((d) => d.id !== id) : withDeckPending(old, [e]));
      return () => { saved.current = put(saved.current); setDecks(put); };
    };
    return () => { onDeckSaved.current = null; };
  }, [onDeckSaved]);

  const patchDeck = useCallback((id: string, f: (d: Deck) => Deck) => setDecks((old) => old && old.map((d) => (d.id === id ? f(d) : d))), []);

  const create = useCallback<DecksStore["create"]>(async (name, format, cards, extra) => {
    try {
      const id = await once("create_deck", { name: name.trim(), format, cards: cards ?? [], ...extra });
      await reload();
      return id;
    } catch (e) { toast.error(errorText(e)); if (isNetwork(e)) read.current = false; return null; }
  }, [reload]);

  const update = useCallback((id: string, patch: Partial<Pick<Deck, "name" | "description" | "format" | "built_at">>) => {
    patchDeck(id, (d) => ({ ...d, ...patch }));
    return enqueue(id, () => supabase.from("decks").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id));
  }, [enqueue, patchDeck]);

  const duplicate = useCallback(async (id: string) => {
    try {
      if (!(await flush())) throw new Error(navigator.onLine ? "no contesta" : "Sin conexión");
      const copy = await once("copy_deck", { deck: id });
      await reload();
      return copy;
    } catch (e) { toast.error(errorText(e)); if (isNetwork(e)) read.current = false; return null; }
  }, [flush, reload]);

  const remove = useCallback(async (id: string) => {
    if (!(await flush())) { toast.error(errorText(new Error(navigator.onLine ? "no contesta" : "Sin conexión"))); return false; }
    const { error: e } = await supabase.from("decks").delete().eq("id", id);
    if (e) { toast.error(errorText(e)); return false; }
    saved.current = saved.current && saved.current.filter((d) => d.id !== id);
    setDecks((old) => old && old.filter((d) => d.id !== id));
    return true;
  }, [flush]);

  const changeCard = useCallback((deck: string, card: Card, board: Board, delta: number) => void push("set_deck_card", { deck, card: card.id, board, delta }, card), [push]);

  const editCard = useCallback((id: string, row: string, patch: { board?: Board; card?: string; pinned?: boolean }) =>
    enqueue(id, () => supabase.rpc("edit_deck_card", { p_row: row, p_board: patch.board ?? null, p_card: patch.card ?? null, p_pinned: patch.pinned ?? null })), [enqueue]);

  const shares = useMemo(() => allocate(decks ?? [], items, prefs.basics), [decks, items, prefs.basics]);
  const value = useMemo<DecksStore>(() => ({ decks, error, reload, create, update, duplicate, remove, changeCard, editCard, ...shares }), [decks, error, reload, create, update, duplicate, remove, changeCard, editCard, shares]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
