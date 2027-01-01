import { storedUser, supabase } from "./session";

export { supabase };

export type Finish = "nonfoil" | "foil" | "etched";

export interface MtgSet {
  code: string;
  /** En el idioma elegido en Ajustes. */
  name: string;
  /** El nombre en inglés, cuando «name» está en español. */
  name_en?: string;
  /** La expansión de la que cuelgan estas fichas, promos o mazos. */
  parent_set_code?: string | null;
  set_type: string;
  released_at: string | null;
  icon_svg_uri: string | null;
  total: number;
  total_base: number;
  value_min: number;
  value_min_base: number;
  cards_synced_at: string | null;
  cover_id: string | null;
  cover_artist: string | null;
}

export interface Card {
  id: string;
  oracle_id: string | null;
  set_code: string;
  collector_number: string;
  sort_key: string;
  lang: string;
  name: string;
  name_es: string | null;
  id_es: string | null;
  /** false: la carta salió en español, pero no hay imagen de ella. */
  es_image?: boolean;
  /** La carta que presta su imagen, si de esta no hay: la misma con el borde blanco. */
  image_id?: string | null;
  rarity: string;
  mana_cost: string | null;
  cmc: number | null;
  type_line: string | null;
  colors: string[];
  finishes: Finish[];
  artist: string | null;
  has_image: boolean;
  has_back: boolean;
  is_base: boolean;
  retired: boolean;
  cardmarket_id: number | null;
  eur: number | null;
  eur_foil: number | null;
  eur_etched: number | null;
  eur_min: number | null;
  /** Desde qué día Cardmarket no da precio. El que se ve es el último que dio. */
  eur_missing: string | null;
  foil_missing: string | null;
}

export interface Item {
  id: string;
  card_id: string;
  quantity: number;
  finish: Finish;
  language: string;
  condition: string;
  purchase_price: number | null;
  location: string | null;
  notes: string | null;
  created_at: string;
  card: Card;
}

export interface SyncState {
  /** Día de la última lectura de precios. */
  prices_day: string | null;
  /** Día de la última lectura de «desde» y media de 30 días. */
  quotes_day: string | null;
  /** Cuándo publicó Cardmarket esos precios. */
  prices_at: string | null;
  /** Tamaño de la base de datos, en MB. El plan gratuito admite 500. */
  db_mb: number | null;
  last_run_at: string | null;
  last_error: string | null;
}

/** Valor de la colección un día. «moved» es lo que cambió por añadir o quitar cartas; el primer día no tiene. */
export interface DayValue { day: string; total_eur: number; copies: number; unpriced: number; price_change: number | null; moved: number | null; price_day: string | null }
/** Precio de una impresión en una lectura. Lo más antiguo de las cartas que nadie ha tenido va por semanas. */
export interface PricePoint { day: string; eur: number | null; foil: number | null; weekly: boolean; source: number }
/** Precio que tenía una carta en una lectura anterior. */
export interface PriceRef { card_id: string; day: string; prev_day: string; prev_eur: number | null; prev_eur_foil: number | null; prev_eur_etched: number | null }
/** Texto vigente en inglés y, si existe, el impreso en la edición española más reciente (es_set). own_es es la traducción propia de las que no lo tienen. */
export interface Oracle { power: string | null; toughness: string | null; oracle_text: string | null; text_es: string | null; own_es: string | null; type_es: string | null; es_set: string | null; legalities: Record<string, string> }

export const CARD_COLS =
  "id,oracle_id,set_code,collector_number,sort_key,lang,name,name_es,id_es,es_image,image_id,rarity,mana_cost,cmc,type_line,colors,finishes,artist,has_image,has_back,is_base,retired,cardmarket_id,eur,eur_foil,eur_etched,eur_min,eur_missing,foil_missing";
const ITEM_COLS = `id,card_id,quantity,finish,language,condition,purchase_price,location,notes,created_at,card:cards(${CARD_COLS})`;

const PAGE = 1000;

const rawText = (e: unknown) => (e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : String(e));
/** La petición no ha llegado o no ha vuelto la respuesta. No es que el servidor haya dicho que no. */
export const isNetwork = (e: unknown) => /failed to fetch|networkerror|load failed|abort|signal timed out|upstream|sin conexión|no contesta/i.test(rawText(e));
export function errorText(e: unknown): string {
  const raw = rawText(e);
  if (e instanceof Unsure) return raw;
  if (isNetwork(e)) return navigator.onLine ? "El servidor no contesta. Prueba otra vez en un momento." : "Sin conexión. Inténtalo de nuevo cuando tengas internet.";
  if (/statement timeout|57014/i.test(raw)) return "Ha tardado demasiado y se ha parado. Prueba otra vez.";
  if (/permission denied|row-level security/i.test(raw)) return "Tu cuenta no puede hacer eso. Cierra sesión y vuelve a entrar.";
  if (/duplicate key/i.test(raw)) return "Ya tienes otra línea con ese mismo acabado, idioma y estado.";
  if (/jwt expired|invalid jwt/i.test(raw)) return "No se ha podido renovar tu sesión. Vuelvo a intentarlo enseguida.";
  return raw;
}

/** El servidor ha entendido el cambio y dice que no. Repetirlo no serviría de nada. */
export const isRefusal = (e: unknown) => { const s = (e as { status?: number } | null)?.status ?? 0; return s >= 400 && s < 500 && ![401, 408, 429].includes(s); };
/** Se ha enviado un cambio y no se sabe si llegó a guardarse. */
export class Unsure extends Error {
  /** status: lo último que contestó el servidor, 0 si nada. undone: la propia base de datos dice que ha fallado, así que seguro que no se guardó. */
  constructor(message: string, readonly status = 0, readonly undone = false) { super(message); }
}
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
/**
 * Un cambio que no se puede aplicar dos veces. Si no llega la respuesta, se repite con la misma clave y la base de datos sabe que es el mismo.
 * Lleva escrito de quién es: si mientras tanto entra otra cuenta, no se envía, y si llegara a salir el servidor no lo aplica.
 */
export async function once(op: string, p: Record<string, unknown>, key: string = crypto.randomUUID(), user = storedUser()?.id): Promise<string | null> {
  if (!navigator.onLine) throw new Error("Sin conexión");
  let last = { status: 0, undone: false };
  for (const wait of [800, 2500, 0]) {
    if (!user || storedUser()?.id !== user) throw new Unsure("La sesión se ha cerrado. El cambio espera a que vuelvas a entrar.");
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 8000);
    const { data, error, status } = await supabase.rpc("apply_once", { p_key: key, p_op: op, p: { ...p, user } }).abortSignal(stop.signal);
    clearTimeout(t);
    if (!error) return data as string | null;
    // Solo se para si el servidor dice que no. Con la sesión renovándose (401), saturado (408, 429) o averiado (5xx), se repite.
    if (isRefusal({ status })) throw Object.assign(new Error(error.message), { status, code: error.code });
    // Con código de error de la base de datos, todo lo de esta clave se ha deshecho. Sin él, puede haber fallado algo por el camino.
    last = { status, undone: status === 500 && /^[0-9A-Z]{5}$/.test(error.code ?? "") };
    if (wait) await pause(wait);
  }
  if (last.status === 500) throw new Unsure(last.undone ? "El servidor falla con este cambio y no se ha guardado." : "El servidor falla con este cambio. En cuanto conteste, comprobaré si se guardó.", 500, last.undone);
  throw new Unsure("El servidor no contesta. En cuanto vuelva, comprobaré si el cambio se guardó.", last.status);
}

// La API devuelve como mucho 1.000 filas por petición.
/** Con «expect» (cuántas filas se esperan) se piden a la vez todas las páginas que hacen falta, sin esperar a la primera. */
async function all<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>, expect = 0): Promise<T[]> {
  const get = async (from: number) => {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw error;
    return data as T[];
  };
  const first = Math.min(6, Math.max(1, Math.ceil(expect / PAGE))), out: T[] = [];
  for (const rows of await Promise.all(Array.from({ length: first }, (_, k) => get(k * PAGE)))) out.push(...rows);
  // Casi siempre basta con eso. Si no, las siguientes van a la vez, de cuatro en cuatro.
  for (let from = first * PAGE; out.length === from; from += 4 * PAGE)
    for (const rows of await Promise.all([0, 1, 2, 3].map((k) => get(from + k * PAGE)))) out.push(...rows);
  return out;
}

export const fetchSets = () =>
  all<MtgSet>((a, b) =>
    supabase.from("sets")
      .select("code,name,parent_set_code,set_type,released_at,icon_svg_uri,total,total_base,value_min,value_min_base,cards_synced_at,cover_id,cover_artist")
      .eq("digital", false).order("released_at", { ascending: false, nullsFirst: false }).order("code").range(a, b));

export const fetchSetCards = (code: string, expect = 0) =>
  all<Card>((a, b) =>
    supabase.from("cards").select(CARD_COLS).eq("set_code", code).eq("retired", false).order("sort_key").order("id").range(a, b), expect);

// Las últimas expansiones abiertas, para volver a ellas al momento. Los precios cambian una vez al día: con un rato de margen basta.
const seenSets = new Map<string, { at: number; cards: Card[] }>();
const KEEP = 6, FRESH_MS = 10 * 60_000;
export const seenSet = (code: string): Card[] | null => seenSets.get(code)?.cards ?? null;
export async function openSet(code: string, expect: number): Promise<Card[]> {
  const had = seenSets.get(code);
  if (had && Date.now() - had.at < FRESH_MS) return had.cards;
  const cards = await fetchSetCards(code, expect);
  seenSets.delete(code);
  seenSets.set(code, { at: Date.now(), cards });
  if (seenSets.size > KEEP) seenSets.delete(seenSets.keys().next().value!);
  return cards;
}

export const fetchItems = () =>
  all<Item>((a, b) => supabase.from("collection_items").select(ITEM_COLS).order("id").range(a, b));

export async function fetchCardItems(cardId: string): Promise<Item[]> {
  const { data, error } = await supabase.from("collection_items").select(ITEM_COLS).eq("card_id", cardId).order("created_at");
  if (error) throw error;
  return data as unknown as Item[];
}

export type ItemPatch = Partial<Pick<Item, "finish" | "language" | "condition" | "purchase_price" | "location" | "notes">>;

/** Cambia una línea entera o, con «count», solo algunas de sus copias. Si ya hay otra igual, se juntan. */
export async function editCopies(id: string, patch: ItemPatch, count?: number) {
  await once("edit_copies", { item: id, patch, count: count ?? null });
}

/** Precio de mis cartas hace «days» días. */
export const fetchPriceRefs = (days = 1) => all<PriceRef>((a, b) => supabase.rpc("price_changes", { p_days: days }, { get: true }).range(a, b));

export async function deleteItem(id: string) {
  const { error } = await supabase.from("collection_items").delete().eq("id", id);
  if (error) throw error;
}

/** Oferta más barata y media de lo vendido en 30 días, en céntimos. Solo la última lectura. */
export interface Quote { low: number | null; low_foil: number | null; avg30: number | null; avg30_foil: number | null }
const QUOTE_COLS = "low,low_foil,avg30,avg30_foil";
export type MarketCard = Card & { quote: Quote | null };
export const SEARCH_LIMIT = 250;

/** Todas las versiones de las cartas con ese nombre. Primero las que se llaman justo así. */
export async function searchCards(q: string, signal: AbortSignal = new AbortController().signal): Promise<MarketCard[]> {
  const { data, error } = await supabase.rpc("search_cards", { q, max_rows: SEARCH_LIMIT }, { get: true }).select(`${CARD_COLS},quote:card_quotes(${QUOTE_COLS})`).abortSignal(signal);
  if (error) throw error;
  return data as unknown as MarketCard[];
}

export async function fetchQuote(cardId: string): Promise<Quote | null> {
  const { data, error } = await supabase.from("card_quotes").select(QUOTE_COLS).eq("card_id", cardId).maybeSingle();
  if (error) throw error;
  return data as Quote | null;
}

/** La oferta y la media de varias cartas a la vez. */
export async function fetchQuotes(ids: string[]): Promise<Map<string, Quote>> {
  const out = new Map<string, Quote>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase.from("card_quotes").select(`card_id,${QUOTE_COLS}`).in("card_id", ids.slice(i, i + 100));
    if (error) throw error;
    for (const q of data as unknown as (Quote & { card_id: string })[]) out.set(q.card_id, q);
  }
  return out;
}

/** Una impresión y un acabado que se siguen. «hit» es cuándo llegó al precio pedido y a cuánto. */
export interface Follow {
  id: string; card_id: string; finish: Finish; direction: "down" | "up"; target: number | null;
  hit_day: string | null; hit_price: number | null; seen: boolean; created_at: string; card: Card;
}
const FOLLOW_COLS = `id,card_id,finish,direction,target,hit_day,hit_price,seen,created_at,card:cards(${CARD_COLS})`;
export const fetchFollows = () => all<Follow>((a, b) => supabase.from("price_follows").select(FOLLOW_COLS).order("created_at", { ascending: false }).order("id").range(a, b));
export async function addFollow(f: Pick<Follow, "card_id" | "finish" | "direction" | "target">): Promise<Follow> {
  const { data, error } = await supabase.from("price_follows").insert(f).select(FOLLOW_COLS).single();
  if (error) throw error;
  return data as unknown as Follow;
}
export async function editFollow(id: string, patch: Pick<Follow, "direction" | "target">): Promise<Follow> {
  const { data, error } = await supabase.from("price_follows").update(patch).eq("id", id).select(FOLLOW_COLS).single();
  if (error) throw error;
  return data as unknown as Follow;
}
export async function removeFollow(id: string) {
  const { error } = await supabase.from("price_follows").delete().eq("id", id);
  if (error) throw error;
}
export async function seeFollows(ids: string[]) {
  const { error } = await supabase.from("price_follows").update({ seen: true }).in("id", ids);
  if (error) throw error;
}

export async function fetchSync(): Promise<SyncState> {
  const [{ data, error }, read] = await Promise.all([
    supabase.from("sync_state").select("prices_day,quotes_day,db_mb,last_run_at,last_error").single(),
    supabase.from("price_readings").select("file_at").order("day", { ascending: false }).limit(1)
  ]);
  if (error) throw error;
  return { ...data, prices_at: read.data?.[0]?.file_at ?? null } as SyncState;
}

export const fetchValuation = () => all<DayValue>((a, b) => supabase.rpc("my_valuation", {}, { get: true }).range(a, b));

export async function fetchOracle(id: string): Promise<Oracle | null> {
  const { data, error } = await supabase.from("oracles").select("oracle_text,text_es,own_es,type_es,es_set,legalities,power,toughness").eq("oracle_id", id).maybeSingle();
  if (error) throw error;
  const o = data as Oracle | null;
  // Las cartas de arte no tienen texto: la fuente solo trae el separador de las dos caras.
  return o && { ...o, oracle_text: /\p{L}{2}|\{/u.test(o.oracle_text ?? "") ? o.oracle_text : null };
}
/** El texto en español: el oficial y, si no hay, la traducción propia. */
export const spanishText = (o: Oracle | null | undefined): string | null => o?.text_es ?? o?.own_es ?? null;
export const ownText = (o: Oracle | null | undefined): boolean => !o?.text_es && !!o?.own_es;

export const fetchPriceHistory = (cardId: string) => all<PricePoint>((a, b) => supabase.rpc("card_history", { p_card: cardId }, { get: true }).range(a, b));

/** Lo que dicen las reglas de varias cartas a la vez. */
export interface Rules { oracle_id: string; legalities: Record<string, string>; color_identity: string[]; edhrec_rank: number | null }
export async function fetchRules(oracles: string[]): Promise<Map<string, Rules>> {
  const out = new Map<string, Rules>();
  for (let i = 0; i < oracles.length; i += 100) {
    const { data, error } = await supabase.from("oracles").select("oracle_id,legalities,color_identity,edhrec_rank").in("oracle_id", oracles.slice(i, i + 100));
    if (error) throw error;
    for (const r of data as Rules[]) out.set(r.oracle_id, r);
  }
  return out;
}

const chunks = <T,>(l: T[], n: number) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n));
export async function fetchCards(ids: string[]): Promise<Card[]> {
  const parts = await Promise.all(chunks(ids, 80).map(async (part) => {
    const { data, error } = await supabase.from("cards").select(CARD_COLS).in("id", part).eq("retired", false);
    if (error) throw error;
    return data as Card[];
  }));
  return parts.flat();
}
/** Las versiones que llevan impresas esa edición y ese número. */
export async function fetchPrinted(sets: string[], numbers: string[]): Promise<Card[]> {
  const { data, error } = await supabase.from("cards").select(CARD_COLS).in("set_code", sets).in("collector_number", numbers).eq("retired", false).limit(20);
  if (error) throw error;
  return data as Card[];
}

export interface ScannedLine { card: string; finish: Finish; language: string; quantity: number }
/** Añade la lista entera o nada. Repetir el mismo lote no duplica. */
export async function addScanned(batch: string, lines: ScannedLine[]): Promise<number> {
  const { data, error } = await supabase.rpc("add_scanned", { p_batch: batch, p_lines: lines });
  if (error) throw error;
  return data as number;
}
export async function undoScanned(batch: string): Promise<number> {
  const { data, error } = await supabase.rpc("undo_scanned", { p_batch: batch });
  if (error) throw error;
  return data as number;
}
