// Calcula las respuestas con las mismas cuentas que usan las pantallas. Nunca escribe datos: como mucho, prepara una propuesta.
import { fetchOracle, fetchPriceHistory, fetchPriceRefs, fetchRules, fetchSetCards, ownText, spanishText, type Card, type Finish, type Item, type MtgSet, type PriceRef, type SyncState } from "../api";
import { copiesOf, defaults, displayName, eur, finishLabel, itemValue, langLabel, num, percent, plural, priceFor, shortDate } from "../cards";
import { DECK_FORMATS, allocate, cardKey, deckColors, fetchPrintings, formatLabel, isBasic, review, searchDeckCards, shortName, type Board, type Deck, type DeckRow, type DeckStatus } from "../decks";
import { FORMAT_LABELS } from "../mtg";
import { typeLine } from "../cardTypes";
import { MIN_PRICE, byPrice, collectionMoves, linesOf, movers, tallySet, type Line } from "../ranking";
import type { UiPrefs } from "../uiPrefs";
import { changeSince, daysBetween, type Move, type Point } from "../value";
import { proposeCopies, proposeDeck, proposeNewDeck, type Change, type Permissions } from "./changes";
import { key, type Ask, type Filters, type Wanted } from "./understand";

export interface World {
  items: Item[]; byCard: Map<string, Item[]>; sets: MtgSet[]; setMap: Map<string, MtgSet>; refs: Map<string, PriceRef>; valuation: Point[]; sync: SyncState | null; prefs: UiPrefs;
  decks: Deck[]; status: Map<string, DeckStatus>; holds: Map<string, { deck: Deck; n: number }[]>; owned: Map<string, number>; can: Permissions;
}
export interface Row { card: Card; note: string; value?: string; pct?: number | null }
export interface Option { label: string; ask: Ask }
/** data: leído tal cual. calc: calculado aquí. tip: opinión. none: no hay respuesta. */
export interface Answer {
  kind: "data" | "calc" | "tip" | "none" | "change";
  text: string;
  facts?: { label: string; value: string }[];
  moves?: { name: string; move: Move | null }[];
  rows?: Row[];
  body?: string;
  links?: { label: string; href: string }[];
  options?: Option[];
  change?: Change;
  /** Qué pasará al aplicarlo. */
  effects?: string;
  /** De dónde sale. */
  basis?: string;
  /** Para seguir el hilo. */
  about?: Ask;
}

const TOP = 8;
const AREAS = { read_collection: "consultar tu álbum", read_decks: "consultar tus mazos", read_prices: "consultar los precios", read_catalog: "consultar el catálogo", propose_collection: "proponer cambios en tu álbum", propose_decks: "proponer cambios en tus mazos" } as const;
type Area = keyof typeof AREAS;
const NEEDS: Partial<Record<Ask["intent"], Area[]>> = {
  value: ["read_collection", "read_prices"], count: ["read_collection"], set: ["read_collection", "read_catalog"], dups: ["read_collection"], top: ["read_collection", "read_prices"], movers: ["read_collection", "read_prices"],
  deck: ["read_decks", "read_collection"], decks: ["read_decks", "read_collection"], deckLegal: ["read_decks", "read_catalog"], fits: ["read_decks", "read_collection", "read_catalog"],
  card: ["read_collection", "read_catalog"], cardMove: ["read_catalog", "read_prices"], cardText: ["read_catalog"], cardLegal: ["read_catalog"], inDecks: ["read_decks", "read_collection"],
  swap: ["read_decks", "propose_decks"], newDeck: ["propose_decks"], copyDeck: ["read_decks", "propose_decks"]
};
const none = (text: string, more: Partial<Answer> = {}): Answer => ({ kind: "none", text, ...more });
const prices = (w: World) => (w.sync?.prices_day ? `los precios de Cardmarket del ${shortDate(w.sync.prices_day)}` : "los últimos precios de Cardmarket");
const named = (c: Card, w: World) => displayName(c, w.prefs.language);
const print = (c: Card, w: World) => `${w.setMap.get(c.set_code)?.name ?? c.set_code} ${c.collector_number}`;
const typeName: Record<string, string> = { Creature: "criaturas", Instant: "instantáneos", Sorcery: "conjuros", Artifact: "artefactos", Enchantment: "encantamientos", Planeswalker: "planeswalkers", Land: "tierras" };
const colorName: Record<string, string> = { W: "blancas", U: "azules", B: "negras", R: "rojas", G: "verdes", C: "incoloras" };
const list = (l: string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} y ${l[l.length - 1]}`);
const front = (c: Card) => (c.type_line ?? "").split(" // ")[0];

function pass(c: Card, f: Filters | undefined): boolean {
  if (!f) return true;
  return (!f.type || front(c).includes(f.type)) && (!f.colors?.length || f.colors.some((x) => (x === "C" ? c.colors.length === 0 : c.colors.includes(x))))
    && (f.maxCost === undefined || (c.cmc ?? 0) <= f.maxCost) && (f.cost === undefined || (c.cmc ?? 0) === f.cost);
}
const filterText = (f: Filters | undefined) => [f?.type && typeName[f.type], f?.colors?.length && list(f.colors.map((c) => colorName[c])), f?.maxCost !== undefined && `de coste ${f.maxCost} o menos`, f?.cost !== undefined && `de coste ${f.cost}`].filter(Boolean).join(" ");

/** Copias de una carta que ningún mazo montado tiene reservadas. */
const freeOf = (k: string, w: World) => (w.owned.get(k) ?? 0) - (w.holds.get(k) ?? []).reduce((n, h) => n + h.n, 0);
const decksWith = (k: string, w: World) => w.decks.flatMap((d) => { const n = d.cards.reduce((a, r) => a + (cardKey(r.card) === k ? r.quantity : 0), 0); return n ? [{ deck: d, n }] : []; });

type Found = { card: Card } | { options: Card[] } | { none: true };
/** La carta de la que se habla: antes una mía que una del catálogo, y un nombre entero antes que un trozo. */
async function findCard(want: Wanted, w: World, pool?: Card[]): Promise<Found> {
  const local = pool ?? [...w.items.map((i) => i.card), ...w.decks.flatMap((d) => d.cards.map((r) => r.card))];
  if (want.id) {
    const c = local.find((x) => x.id === want.id);
    if (c) return { card: c };
  }
  const uniq = (l: Card[]) => [...new Map(l.map((c) => [cardKey(c), c])).values()];
  const names = (c: Card) => [c.name, ...c.name.split(" // "), c.name_es ?? "", ...(c.name_es ?? "").split(" // ")].map(key).filter(Boolean);
  const tries = [want.name, want.name.replace(/^(?:al?|la|el|los|las|una?|carta|mis?)\s+/, "")].filter((x, i, a) => x && a.indexOf(x) === i);
  let half: Card[] = [], more: Card[] = [];
  for (const name of tries) {
    const k = key(name);
    if (!k) continue;
    const same = uniq(local.filter((c) => names(c).includes(k)));
    if (same.length) return { card: same[0] };
    half = half.length ? half : uniq(local.filter((c) => ` ${key(`${c.name} ${c.name_es ?? ""}`)} `.includes(` ${k} `)));
    if (pool || !w.can.read_catalog) continue;
    // El catálogo guarda comas y apóstrofos: si con el nombre tal cual no sale nada, se busca por su palabra más larga.
    let found = await searchDeckCards(name);
    if (!found.length) {
      const long = k.split(" ").sort((a, b) => b.length - a.length)[0];
      if (long.length > 3) found = (await searchDeckCards(long)).filter((c) => { const all = key(`${c.name} ${c.name_es ?? ""}`).split(" "); return k.split(" ").every((x) => all.includes(x)); });
    }
    more = more.length ? more : found;
    const hit = found.filter((c) => names(c).includes(k));
    if (hit.length) return { card: local.find((c) => cardKey(c) === cardKey(hit[0])) ?? hit[0] };
    if (!want.exact && half.length === 0 && found.length) return found.length === 1 ? { card: found[0] } : { options: found.slice(0, 6) };
  }
  if (half.length === 1) return { card: half[0] };
  return half.length ? { options: uniq([...half, ...more]).slice(0, 8) } : { none: true };
}
/** «card» del resultado, o la respuesta que pide aclararlo. */
async function need(ask: Ask, want: Wanted | undefined, w: World, put: (x: Wanted) => Ask, pool?: Card[], where = ""): Promise<Card | Answer> {
  if (!want) return none("Dime de qué carta hablas.", { about: ask });
  const f = await findCard(want, w, pool);
  if ("card" in f) return f.card;
  if ("options" in f) return none(`Hay varias cartas con «${want.name}». ¿Cuál es?`, { options: f.options.map((c) => ({ label: named(c, w), ask: put({ ...want, name: c.name, exact: true }) })) });
  return none(where ? `No hay ninguna carta que se llame «${want.name}»${where}.` : `No encuentro ninguna carta que se llame «${want.name}». Revisa el nombre; vale en inglés o en español.`);
}
const isAnswer = (x: Card | Answer): x is Answer => "kind" in x;

const lineRow = (l: Line, w: World, value?: string): Row => ({ card: l.card, note: `${w.setMap.get(l.card.set_code)?.name ?? l.card.set_code}, ${finishLabel(l.finish).toLowerCase()}${l.copies > 1 ? `, ${plural(l.copies, "copia", "copias")}` : ""}`, value: value ?? (w.can.read_prices ? eur(l.price) : undefined), pct: w.can.read_prices && l.v ? l.v.now / l.v.prev - 1 : null });
const deckLink = (d: Deck) => ({ label: d.name, href: `#/mazos/${d.id}` });

export async function answer(ask: Ask, w: World): Promise<Answer> {
  if (!w.can.enabled) return none("El Archivista está desactivado.", { links: [{ label: "Permisos", href: "#/archivista/permisos" }] });
  const areas = ask.intent === "add" || ask.intent === "remove" || ask.intent === "set_to" ? (ask.to === "deck" ? ["read_decks", "propose_decks"] : ask.to === "collection" ? ["read_collection", "propose_collection"] : []) as Area[] : NEEDS[ask.intent] ?? [];
  const lacks = areas.find((a) => !w.can[a]);
  if (lacks) return none(`No tengo permiso para ${AREAS[lacks]}.`, { links: [{ label: "Permisos", href: "#/archivista/permisos" }] });
  const a = await reply(ask, w);
  return { about: ask, ...a };
}

async function reply(ask: Ask, w: World): Promise<Answer> {
  const { items, decks, can } = w, copies = copiesOf(items);
  const empty = none("Tu álbum está vacío. Añade cartas desde una expansión o con el buscador y podré contestarte.", { links: [{ label: "Ver expansiones", href: "#/expansiones" }] });
  const cost = (v: number | null) => (can.read_prices ? eur(v) : null);
  const deck = ask.deck ? decks.find((d) => d.id === ask.deck) : undefined;
  const pickDeck = (q: string): Answer => decks.length === 0 ? none("Aún no tienes mazos.", { links: [{ label: "Crear uno", href: "#/mazos" }] }) : none(ask.deck ? `No encuentro el mazo «${ask.deck}». ${q}` : q, { options: decks.slice(0, 8).map((d) => ({ label: d.name, ask: { ...ask, deck: d.id } })) });

  switch (ask.intent) {
    case "help": return none("Contesto con tus cartas, tus mazos y los precios de Cardmarket. También preparo cambios, y solo se aplican si tú los apruebas.");
    case "thanks": return none("Cuando quieras.");
    case "unknown": return none("No he entendido la pregunta. Todavía no entiendo cualquier frase: prueba con una de estas.");

    case "count": {
      if (!copies) return empty;
      const foil = copiesOf(items.filter((i) => i.finish !== "nonfoil"));
      return { kind: "data", text: `Tienes ${plural(copies, "carta", "cartas")}: ${plural(new Set(items.map((i) => i.card_id)).size, "distinta", "distintas")} de ${plural(new Set(items.map((i) => i.card.set_code)).size, "expansión", "expansiones")}${foil ? `. ${plural(foil, "es foil", "son foil")}` : ""}.`, basis: "Dato de tu álbum." };
    }

    case "value": {
      if (!copies) return empty;
      const total = items.reduce((n, i) => n + itemValue(i), 0), blind = copiesOf(items.filter((i) => priceFor(i.card, i.finish) === null));
      const moves = collectionMoves(items, w.refs, w.valuation, w.sync), one = ask.days === 1 ? moves[0] : ask.days === 7 ? moves[1] : ask.days === 30 ? moves[2] : null;
      const said = one ? one.move ? ` En ${one.name === "Día" ? "el último día" : one.name === "Semana" ? "una semana" : "un mes"} ha ${one.move.diff > 0.0049 ? `subido ${eur(one.move.diff)}` : one.move.diff < -0.0049 ? `bajado ${eur(-one.move.diff)}` : "quedado igual"} por los precios.` : " Todavía no tengo datos de todo ese tiempo." : "";
      const best = w.valuation.reduce<Point | null>((a, p) => (!a || p.value > a.value ? p : a), null);
      return { kind: "calc", text: `Tu álbum vale ${eur(total)}.${said}`, moves, facts: [{ label: "Cartas", value: num(copies) }, ...(best && w.valuation.length > 1 ? [{ label: "Máximo", value: `${eur(best.value)}, ${shortDate(best.day)}` }] : [])], links: [{ label: "Ver el valor con detalle", href: "#/coleccion/valor" }],
        basis: `Calculado con tus cartas y ${prices(w)}.${blind ? ` ${plural(blind, "copia no tiene precio y no suma", "copias no tienen precio y no suman")}.` : ""}` };
    }

    case "set": {
      const set = ask.set ? w.setMap.get(ask.set) : undefined;
      if (!set) return none(ask.name ? `No encuentro un mazo ni una expansión que se llame «${ask.name}». Las expansiones valen por su nombre en español, en inglés o por su código.` : "Dime de qué expansión hablas: su nombre en español, en inglés o su código.", { links: [{ label: "Ver expansiones", href: "#/expansiones" }] });
      const all = (await fetchSetCards(set.code)).filter((c) => !w.prefs.baseOnly || c.is_base), t = tallySet(all, (id) => copiesOf(w.byCard.get(id))), lack = all.filter((c) => !w.byCard.has(c.id));
      const mine = copiesOf(items.filter((i) => i.card.set_code === set.code));
      if (!all.length) return none(`Aún no tengo las cartas de ${set.name}.`);
      return { kind: "calc", text: lack.length === 0 ? `Tienes ${set.name} completa: ${plural(all.length, "carta", "cartas")}.` : `Tienes ${num(t.own)} de ${num(all.length)} cartas de ${set.name} (${percent(t.own, all.length)})${mine > t.own ? `, ${num(mine)} contando repetidas` : ""}. ${lack.length === 1 ? "Te falta 1" : `Te faltan ${num(lack.length)}`}${can.read_prices ? `, y completarla cuesta unos ${eur(t.cost)}` : ""}.`,
        rows: lack.slice(0, TOP).map((c) => ({ card: c, note: "Te falta", value: cost(c.eur_min) ?? undefined })), links: [{ label: lack.length > TOP ? `Ver las ${num(lack.length)} que faltan` : `Abrir ${set.name}`, href: `#/expansiones/${set.code}` }],
        basis: `Calculado con tu álbum${can.read_prices ? ` y ${prices(w)}, con la versión más barata de cada carta` : ""}. ${w.prefs.baseOnly ? "Cuenta la colección base." : "Cuenta también las versiones."}${t.unpriced && can.read_prices ? ` ${plural(t.unpriced, "carta que falta no tiene precio", "cartas que faltan no tienen precio")}.` : ""}` };
    }

    case "dups": {
      const lines = linesOf(items.filter((i) => !ask.set || i.card.set_code === ask.set), null), per = new Map<string, number>();
      for (const l of lines) per.set(l.card.id, (per.get(l.card.id) ?? 0) + l.copies);
      const dup = [...per.values()].filter((n) => n > 1), extra = dup.reduce((n, x) => n + x - 1, 0);
      if (!copies) return empty;
      if (!dup.length) return { kind: "data", text: `No tienes cartas repetidas${ask.set ? ` de ${w.setMap.get(ask.set)?.name}` : ""}.`, basis: "Dato de tu álbum." };
      // Sobra lo que queda al guardar una de cada edición y todas las que usa algún mazo.
      const spare: { l: Line; n: number }[] = [], keep = new Map<string, number>();
      if (can.read_decks) for (const k of new Set(lines.map((l) => cardKey(l.card)))) {
        const held = (w.holds.get(k) ?? []).reduce((n, h) => n + h.n, 0), loose = Math.max(0, ...decksWith(k, w).filter((x) => !x.deck.built_at).map((x) => x.n));
        keep.set(k, held + loose);
      }
      const seen = new Set<string>();
      for (const l of [...lines].sort((a, b) => (b.price ?? 0) - (a.price ?? 0))) {
        const k = cardKey(l.card), kept = seen.has(l.card.id) ? 0 : 1, used = Math.max(0, (keep.get(k) ?? 0) - kept), left = l.copies - kept, take = Math.min(left, used);
        seen.add(l.card.id);
        keep.set(k, Math.max(0, (keep.get(k) ?? 0) - kept - take));
        if (left - take > 0) spare.push({ l, n: left - take });
      }
      spare.sort((a, b) => (b.l.price ?? 0) * b.n - (a.l.price ?? 0) * a.n);
      const n = spare.reduce((s, x) => s + x.n, 0), worth = spare.reduce((s, x) => s + (x.l.price ?? 0) * x.n, 0);
      return { kind: "calc", text: `Tienes ${plural(dup.length, "carta repetida", "cartas repetidas")} y ${plural(extra, "copia", "copias")} de más. ${n === 0 ? "Tus mazos las usan todas." : `Quitando las que usan tus mazos, te ${n === 1 ? "sobra 1" : `sobran ${num(n)}`}${can.read_prices ? `, que ${n === 1 ? "vale" : "valen"} ${eur(worth)}` : ""}.`}`,
        rows: spare.slice(0, TOP).map(({ l, n: k }) => ({ card: l.card, note: `${w.setMap.get(l.card.set_code)?.name}, ${finishLabel(l.finish).toLowerCase()}. ${k === 1 ? "Sobra 1" : `Sobran ${k}`} de ${per.get(l.card.id)}`, value: cost(l.price === null ? null : l.price * k) ?? undefined })), links: [{ label: "Ver todas las repetidas", href: "#/coleccion/repetidas" }],
        basis: `Calculado guardando una de cada edición${can.read_decks ? " y las que necesita cada mazo" : ""}${can.read_prices ? `, con ${prices(w)}` : ""}.` };
    }

    case "top": {
      if (!copies) return empty;
      if (ask.filters?.unused && !can.read_decks) return none(`No tengo permiso para ${AREAS.read_decks}.`, { links: [{ label: "Permisos", href: "#/archivista/permisos" }] });
      const used = new Set(decks.flatMap((d) => d.cards.map((r) => cardKey(r.card)))), all = items.reduce((n, i) => n + itemValue(i), 0);
      const l = byPrice(linesOf(items, w.refs)).filter((x) => (!ask.set || x.card.set_code === ask.set) && pass(x.card, ask.filters) && (!ask.filters?.unused || !used.has(cardKey(x.card))));
      const what = [filterText(ask.filters), ask.set && `de ${w.setMap.get(ask.set)?.name}`, ask.filters?.unused && "sin usar en ningún mazo"].filter(Boolean).join(" ");
      if (!l.length) return none(`No tienes cartas con precio${what ? ` ${what}` : ""}.`);
      const some = l.slice(0, ask.filters?.limit ?? TOP), sum = some.reduce((n, x) => n + x.price! * x.copies, 0);
      return { kind: "calc", text: `${some.length === 1 ? "La más valiosa" : `Las ${some.length} más valiosas`}${what ? `, ${what}` : ""}. ${some.length === 1 ? "Es" : "Son"} el ${percent(sum, all)} del valor de tu álbum.`, rows: some.map((x) => lineRow(x, w)), links: [{ label: "Ver el valor con detalle", href: "#/coleccion/valor" }], basis: `Calculado con tus cartas y ${prices(w)}. El precio es por copia.` };
    }

    case "movers": {
      if (!copies) return empty;
      const days = ask.days ?? 7, dir = ask.dir ?? "up", refs = days === 1 ? w.refs : new Map((await fetchPriceRefs(days)).map((r) => [r.card_id, r]));
      const span = { 1: "desde la víspera", 7: "en una semana", 30: "en un mes", 90: "en tres meses", 365: "en un año" }[days] ?? `en ${days} días`;
      if (!refs.size) return none(`Todavía no hay precios de hace tanto: el histórico empieza el 29 sept 2026.`);
      const l = movers(linesOf(items, refs), dir);
      if (!l.length) return { kind: "calc", text: `Ninguna de tus cartas de ${eur(MIN_PRICE)} o más ha ${dir === "up" ? "subido" : "bajado"} ${span}.`, basis: `Calculado con ${prices(w)}.` };
      return { kind: "calc", text: `${l.length === 1 ? "Una carta tuya ha" : `${num(l.length)} cartas tuyas han`} ${dir === "up" ? "subido" : "bajado"} ${span}.${l.length > 1 ? ` La que más, ${named(l[0].card, w)}.` : ""}`, rows: l.slice(0, TOP).map((x) => lineRow(x, w)), links: [{ label: "Ver las clasificaciones", href: "#/coleccion/valor" }], basis: `Calculado con ${prices(w)}. Solo cartas de ${eur(MIN_PRICE)} o más.` };
    }

    case "decks": {
      if (!decks.length) return pickDeck("");
      const near = decks.filter((d) => { const s = w.status.get(d.id)!; return s.total > s.owned; }).sort((a, b) => w.status.get(a.id)!.cost - w.status.get(b.id)!.cost), sum = near.reduce((n, d) => n + w.status.get(d.id)!.cost, 0);
      return { kind: "data", text: `Tienes ${plural(decks.length, "mazo", "mazos")}: ${list(decks.map((d) => { const s = w.status.get(d.id)!; return `${d.name} (${formatLabel(d.format)}, ${s.total === 0 ? "vacío" : s.owned >= s.total ? "completo" : `${s.total - s.owned === 1 ? "falta 1 carta" : `faltan ${s.total - s.owned} cartas`}${can.read_prices ? `, ${eur(s.cost)}` : ""}`})`; }))}.`, body: can.read_prices && near.length > 1 ? `Completarlos todos cuesta unos ${eur(sum)}. El más barato de completar es ${near[0].name}.` : undefined, links: decks.slice(0, 8).map(deckLink), basis: can.read_prices ? `Calculado con tus mazos, tu álbum y ${prices(w)}, con la edición más barata.` : "Dato de tus mazos y tu álbum." };
    }

    case "deck": {
      if (!deck) return pickDeck("¿De qué mazo?");
      const s = w.status.get(deck.id)!, lack = deck.cards.map((r) => ({ r, n: r.quantity - (s.have.get(r.id) ?? 0) })).filter((x) => x.n > 0).sort((a, b) => (b.r.low ?? 0) * b.n - (a.r.low ?? 0) * a.n), n = s.total - s.owned;
      if (!deck.cards.length) return { kind: "data", text: `${deck.name} está vacío.`, links: [deckLink(deck)], basis: "Dato de tus mazos." };
      return { kind: "calc", text: n === 0 ? `Tienes ${deck.name} entero: ${plural(s.total, "carta", "cartas")}.` : `A ${deck.name} le ${n === 1 ? "falta 1 carta" : `faltan ${num(n)} cartas`} de ${num(s.total)}${can.read_prices ? `, unos ${eur(s.cost)}` : ""}.`,
        rows: lack.slice(0, TOP).map(({ r, n: k }) => ({ card: r.card, note: `${k === 1 ? "Falta 1" : `Faltan ${k}`} de ${r.quantity}${r.pinned ? `, solo vale ${print(r.card, w)}` : ""}`, value: cost(r.low === null ? null : r.low * k) ?? undefined })), links: [{ label: lack.length > TOP ? `Ver las ${lack.length} en ${deck.name}` : `Abrir ${deck.name}`, href: `#/mazos/${deck.id}` }],
        basis: `Calculado con tu mazo, tu álbum${can.read_prices ? ` y ${prices(w)}, con la edición más barata` : ""}. Las copias de mazos montados no cuentan.${s.unpriced && can.read_prices ? ` ${plural(s.unpriced, "copia no tiene precio", "copias no tienen precio")}.` : ""}` };
    }

    case "deckLegal": {
      if (!deck) return pickDeck("¿De qué mazo?");
      const basis = `Legalidad de Scryfall, ${shortDate(deck.cards.reduce((d, r) => { const x = w.setMap.get(r.card.set_code)?.cards_synced_at ?? ""; return !d || x < d ? x : d; }, ""))}.`;
      const format = ask.format ?? deck.format, links = [deckLink(deck)];
      if (format === "libre") return none(`${deck.name} no tiene formato. ¿En cuál lo miro?`, { options: DECK_FORMATS.slice(1).map((f) => ({ label: f.label, ask: { ...ask, format: f.code } })) });
      if (!deck.cards.length) return { kind: "data", text: `${deck.name} está vacío.`, links, basis: "Dato de tus mazos." };
      let d = { ...deck, format };
      if (format !== deck.format) { const rules = await fetchRules([...new Set(deck.cards.map((r) => cardKey(r.card)))]); d = { ...d, cards: deck.cards.map((r) => ({ ...r, legal: rules.get(cardKey(r.card))?.legalities[format] ?? null })) }; }
      const c = review(d, w.prefs.language), label = formatLabel(format), short = c.goal - c.size, issues = [...c.problems, ...(short > 0 ? [`Le ${short === 1 ? "falta 1 carta" : `faltan ${short} cartas`} para llegar a ${c.goal}.`] : format === "commander" && short < 0 ? [`Le sobran ${-short} cartas.`] : [])];
      if (c.unknown) return { kind: "none", text: `No puedo asegurarlo: ${plural(c.unknown, "carta no tiene", "cartas no tienen")} datos de legalidad.`, body: issues.join("\n"), links, basis };
      return { kind: "calc", text: issues.length ? `${deck.name} no es legal en ${label} tal como está.` : `Sí, ${deck.name} es legal en ${label}.`, body: issues.join("\n") || undefined, links, basis };
    }

    case "fits": {
      if (!deck) return pickDeck("¿Para qué mazo?");
      if (!copies) return empty;
      const inside = new Set(deck.cards.map((r) => cardKey(r.card))), chief = deck.cards.some((r) => r.board === "commander"), colors = new Set(deckColors(deck));
      if (!inside.size) return none(`${deck.name} está vacío, así que no sé qué le iría bien. Mete algunas cartas y pregúntame otra vez.`, { links: [deckLink(deck)] });
      const mine = [...new Map(items.map((i) => [cardKey(i.card), i.card])).values()].filter((c) => !isBasic(c) && !inside.has(cardKey(c)) && freeOf(cardKey(c), w) > 0 && pass(c, ask.filters) && c.colors.every((x) => colors.has(x)));
      const rules = await fetchRules(mine.map(cardKey)), ok = mine.filter((c) => { const r = rules.get(cardKey(c)); return r && (deck.format === "libre" || ["legal", "restricted"].includes(r.legalities[deck.format])) && (!chief || r.color_identity.every((x) => colors.has(x))); });
      // Primero las que comparten tipo de criatura con el mazo; a igualdad, las más jugadas.
      const kinds = new Map<string, number>(), sub = (c: Card) => (front(c).includes("Creature") ? (front(c).split(" — ")[1] ?? "").split(" ").filter(Boolean) : []);
      for (const r of deck.cards) for (const x of sub(r.card)) kinds.set(x, (kinds.get(x) ?? 0) + r.quantity);
      const kin = (c: Card) => Math.max(0, ...sub(c).map((x) => ((kinds.get(x) ?? 0) >= 4 ? kinds.get(x)! : 0))), rank = (c: Card) => rules.get(cardKey(c))?.edhrec_rank ?? 1e9;
      ok.sort((a, b) => kin(b) - kin(a) || rank(a) - rank(b));
      const f = filterText(ask.filters), looked = `He mirado tus cartas libres${f ? ` (${f})` : ""}, de los colores del mazo${deck.format === "libre" ? "" : ` y legales en ${formatLabel(deck.format)}`}.`;
      if (!ok.length) return none(`No tienes ninguna carta libre que encaje en ${deck.name}.`, { basis: looked, links: [deckLink(deck)] });
      return { kind: "tip", text: `${ok.length === 1 ? "Podría encajarle una carta que ya tienes." : `Podrían encajarle ${plural(ok.length, "carta", "cartas")} que ya tienes.`} Yo miraría primero ${ok.length === 1 ? "esta" : "estas"}.`, rows: ok.slice(0, 6).map((c) => { const k = freeOf(cardKey(c), w), share = sub(c).filter((x) => (kinds.get(x) ?? 0) >= 4); return { card: c, note: `${k === 1 ? "1 copia libre" : `${k} copias libres`}, coste ${c.cmc ?? 0}${share.length ? `, comparte tipo con ${kinds.get(share[0])} de tus criaturas` : ""}` }; }),
        links: [deckLink(deck)], basis: `${looked} Primero las que comparten tipo con tus criaturas y luego las más jugadas según EDHREC. Es una opinión, no un dato.` };
    }

    case "card": {
      const card = await need(ask, ask.card, w, (x) => ({ ...ask, card: x }));
      if (isAnswer(card)) return card;
      const k = cardKey(card), mine = linesOf(items.filter((i) => cardKey(i.card) === k), w.refs).sort((a, b) => (b.price ?? 0) - (a.price ?? 0)), n = mine.reduce((s, l) => s + l.copies, 0), about = { ...ask, card: { n: 1, name: card.name, exact: true } };
      if (n) return { kind: "data", about, text: `Tienes ${plural(n, "copia", "copias")} de ${named(card, w)}${mine.length > 1 ? `, en ${mine.length} versiones` : ""}.${mine.length > 1 && can.read_prices && mine[0].price ? ` La que más vale es ${print(mine[0].card, w)}${mine[0].finish === "nonfoil" ? "" : ` ${finishLabel(mine[0].finish).toLowerCase()}`}: ${eur(mine[0].price)}.` : ""}`, rows: mine.slice(0, TOP).map((l) => lineRow(l, w)), basis: `Dato de tu álbum${can.read_prices ? ` y ${prices(w)}. El precio es por copia` : ""}.` };
      const all = (await fetchPrintings(k)).filter((c) => w.setMap.has(c.set_code) && c.eur_min !== null).sort((a, b) => a.eur_min! - b.eur_min!);
      return { kind: "data", about, text: `No tienes ${named(card, w)}.${can.read_prices ? all.length ? ` La edición más barata cuesta ${eur(all[0].eur_min)}.` : " Cardmarket no da precio de ninguna edición." : ""}`, rows: (all.length ? all : [card]).slice(0, 3).map((c) => ({ card: c, note: w.setMap.get(c.set_code)?.name ?? c.set_code, value: cost(c.eur_min) ?? undefined })), basis: `Dato de tu álbum${can.read_prices ? ` y ${prices(w)}` : ""}.` };
    }

    case "cardMove": {
      const card = await need(ask, ask.card, w, (x) => ({ ...ask, card: x }));
      if (isAnswer(card)) return card;
      const mine = can.read_collection ? byPrice(linesOf(items.filter((i) => cardKey(i.card) === cardKey(card)), null)) : [], c = mine[0]?.card ?? card, finish: Finish = mine[0]?.finish ?? (c.eur !== null ? "nonfoil" : "foil"), k = finish === "nonfoil" ? "eur" : "foil";
      const points = (await fetchPriceHistory(c.id)).flatMap((h) => (h[k] === null ? [] : [{ day: h.day, value: Number(h[k]), flow: 0 }])), which = `${named(c, w)} (${print(c, w)}, ${finishLabel(finish).toLowerCase()})`, about = { ...ask, card: { n: 1, name: card.name, exact: true } };
      if (!points.length) return none(`Cardmarket no ha dado ningún precio de ${which}.`, { about });
      const last = points[points.length - 1], high = points.reduce((a, p) => (p.value > a.value ? p : a)), low = points.reduce((a, p) => (p.value < a.value ? p : a));
      const moves = [["Día", 1], ["Semana", 7], ["Mes", 30], ["Año", 365]].map(([name, d]) => ({ name: name as string, move: changeSince(points, d as number) })), one = ask.days ? changeSince(points, ask.days) : null;
      return { kind: "calc", about, text: `${which} está a ${eur(last.value)}.${ask.days ? one ? ` En ese tiempo ha ${one.diff > 0.0049 ? `subido ${eur(one.diff)}` : one.diff < -0.0049 ? `bajado ${eur(-one.diff)}` : "quedado igual"}.` : " No tengo precios de todo ese tiempo." : ""}`, moves, facts: [{ label: "Máximo", value: `${eur(high.value)}, ${shortDate(high.day)}` }, { label: "Mínimo", value: `${eur(low.value)}, ${shortDate(low.day)}` }],
        rows: [{ card: c, note: w.setMap.get(c.set_code)?.name ?? c.set_code }], basis: `Cardmarket, tendencia, en euros. Última lectura, ${shortDate(last.day)}.${daysBetween(last.day, w.sync?.prices_day ?? last.day) > 0 ? " Desde entonces no da otro precio." : ""}${mine.length > 1 ? " Es la más cara de las que tienes." : ""}` };
    }

    case "cardText": case "cardLegal": {
      const card = await need(ask, ask.card, w, (x) => ({ ...ask, card: x }));
      if (isAnswer(card)) return card;
      const o = await fetchOracle(cardKey(card)), about = { ...ask, card: { n: 1, name: card.name, exact: true } }, legal = Object.entries(o?.legalities ?? {}).filter(([f]) => f in FORMAT_LABELS);
      const rows = [{ card, note: typeLine(card.type_line, w.prefs.language) }];
      if (ask.intent === "cardText") {
        const es = w.prefs.language === "es" && !!spanishText(o), text = es ? spanishText(o) : o?.oracle_text;
        return { kind: "data", about, text: text ? named(card, w) : `${named(card, w)} no tiene texto de reglas.`, body: text ?? undefined, rows: [{ card, note: (es && o?.type_es) || typeLine(card.type_line, w.prefs.language) }], basis: es && ownText(o) ? "Traducción hecha para Grimorio del texto vigente en inglés, porque no hay texto oficial en español. Si hay duda, vale el original." : es ? `Texto impreso en ${w.setMap.get(o!.es_set ?? "")?.name ?? "la edición española"}. Si las reglas cambiaron después, vale el original en inglés.` : "Texto vigente en inglés, según Scryfall." };
      }
      const basis = `Legalidad de Scryfall, ${shortDate(w.setMap.get(card.set_code)?.cards_synced_at)}.`, v = ask.format ? o?.legalities[ask.format] : undefined;
      if (!legal.length || (ask.format && !v)) return none(`No tengo datos de legalidad de ${named(card, w)}, así que no puedo asegurarlo.`, { about });
      if (ask.format) return { kind: "data", about, text: v === "legal" ? `Sí, ${named(card, w)} es legal en ${formatLabel(ask.format)}.` : v === "restricted" ? `${named(card, w)} está restringida en ${formatLabel(ask.format)}: solo una copia.` : v === "banned" ? `No: ${named(card, w)} está prohibida en ${formatLabel(ask.format)}.` : `No, ${named(card, w)} no es legal en ${formatLabel(ask.format)}.`, rows, basis };
      const yes = legal.filter(([, x]) => x === "legal").map(([f]) => FORMAT_LABELS[f]), ban = legal.filter(([, x]) => x === "banned").map(([f]) => FORMAT_LABELS[f]), one = legal.filter(([, x]) => x === "restricted").map(([f]) => FORMAT_LABELS[f]);
      return { kind: "data", about, text: `${yes.length ? `${named(card, w)} es legal en ${list(yes)}.` : `${named(card, w)} no es legal en ningún formato habitual.`}${one.length ? ` Restringida a una copia en ${list(one)}.` : ""}${ban.length ? ` Prohibida en ${list(ban)}.` : ""}`, rows, basis };
    }

    case "inDecks": {
      const card = await need(ask, ask.card, w, (x) => ({ ...ask, card: x }));
      if (isAnswer(card)) return card;
      const k = cardKey(card), used = decksWith(k, w), n = w.owned.get(k) ?? 0, held = w.holds.get(k) ?? [], free = freeOf(k, w), about = { ...ask, card: { n: 1, name: card.name, exact: true } };
      const where = used.length ? `${named(card, w)} está en ${list(used.map((x) => `${x.deck.name} (${plural(x.n, "copia", "copias")})`))}.` : `${named(card, w)} no está en ningún mazo.`;
      return { kind: "data", about, text: `${where} ${n === 0 ? "No la tienes." : held.length ? `Tienes ${n} y ${free === 0 ? "no te queda ninguna libre" : free === 1 ? "te queda 1 libre" : `te quedan ${free} libres`}: ${list(held.map((h) => `${h.deck.name} reserva ${h.n}`))}.` : `Tienes ${n}, y ninguna está reservada.`}`, links: used.map((x) => deckLink(x.deck)), basis: "Dato de tus mazos y tu álbum. Solo los mazos montados reservan copias." };
    }

    case "deleteDeck": return none("No puedo borrar mazos. Puedes hacerlo tú: ábrelo y entra en sus opciones.", { links: deck ? [deckLink(deck)] : [{ label: "Ver mazos", href: "#/mazos" }] });
    case "undo": return none("Los cambios que has aplicado están en Actividad, cada uno con su botón para deshacerlo.", { links: [{ label: "Actividad", href: "#/archivista/actividad" }] });

    case "newDeck": {
      if (!ask.name) return none("Puedo crear el mazo vacío. Dime cómo se llama, por ejemplo: «Crea un mazo de Modern llamado Fuego rápido». Cuando tenga algunas cartas, pregúntame cuáles de las tuyas encajan.");
      const change = await proposeNewDeck({ name: ask.name.slice(0, 80), format: ask.format ?? "libre", cards: [] });
      return { kind: "change", text: "Lo he preparado. Se crea solo si tú lo apruebas.", change, effects: "Nace vacío. Tu álbum no cambia." };
    }
    case "copyDeck": {
      if (!deck) return pickDeck("¿Qué mazo copio?");
      const change = await proposeNewDeck({ name: `Copia de ${deck.name}`.slice(0, 80), format: deck.format, cards: deck.cards.map((r) => ({ card: r.card.id, board: r.board, quantity: r.quantity, pinned: r.pinned })) });
      return { kind: "change", text: "Lo he preparado. Se crea solo si tú lo apruebas.", change, effects: `Lleva las mismas ${plural(deck.cards.reduce((n, r) => n + r.quantity, 0), "carta", "cartas")}, sin montar. Tu álbum no cambia.` };
    }
    case "swap": return deck ? deckChange(ask, deck, w) : pickDeck("¿En qué mazo?");
    case "add": case "remove": case "set_to": {
      if (!ask.items?.length) return none("Dime qué cartas y cuántas.");
      if (!ask.to) return none(ask.intent === "add" ? "¿Dónde las añado?" : "¿De dónde?", { options: [{ label: "Mi álbum", ask: { ...ask, to: "collection" } }, ...decks.slice(0, 6).map((d) => ({ label: d.name, ask: { ...ask, to: "deck" as const, deck: d.id } }))] });
      return ask.to === "collection" ? copyChange(ask, w) : deck ? deckChange(ask, deck, w) : pickDeck("¿En qué mazo?");
    }
  }
}

const replace = (l: Wanted[], i: number, x: Wanted) => l.map((y, k) => (k === i ? x : y));

/** Cambios en un mazo: añadir, quitar, cambiar unas por otras o dejar un número. */
async function deckChange(ask: Ask, deck: Deck, w: World): Promise<Answer> {
  const rows = (c: Card, b?: Board) => deck.cards.filter((r) => cardKey(r.card) === cardKey(c) && (!b || r.board === b));
  const ops: { card: string; board: Board; after: number }[] = [], next = new Map<string, DeckRow>(deck.cards.map((r) => [r.id, r])), fresh: { card: Card; id: string }[] = [], notes: string[] = [];
  const out = ask.intent === "swap" ? ask.out ?? [] : ask.intent === "remove" ? ask.items ?? [] : [], into = ask.intent === "remove" ? [] : ask.items ?? [];
  for (const [i, x] of out.entries()) {
    const c = await need(ask, x, w, (y) => (ask.intent === "swap" ? { ...ask, out: replace(out, i, y) } : { ...ask, items: replace(out, i, y) }), deck.cards.map((r) => r.card), ` en ${deck.name}`);
    if (isAnswer(c)) return c;
    let left = x.n === "all" ? Infinity : x.n;
    const has = rows(c, ask.board), n = has.reduce((s, r) => s + r.quantity, 0);
    if (!has.length) return none(`${named(c, w)} no está en ${deck.name}.`, { links: [deckLink(deck)] });
    if (left !== Infinity && left > n) notes.push(`Solo hay ${n} de ${named(c, w)}, así que salen todas.`);
    for (const r of has) { const k = Math.min(left, r.quantity); if (k <= 0) break; left -= k; ops.push({ card: r.card.id, board: r.board, after: r.quantity - k }); if (r.quantity > k) next.set(r.id, { ...r, quantity: r.quantity - k }); else next.delete(r.id); }
  }
  for (const [i, x] of into.entries()) {
    const c = await need(ask, x, w, (y) => ({ ...ask, items: replace(into, i, y) }));
    if (isAnswer(c)) return c;
    if (x.n === "all") return none("Dime cuántas copias.");
    const board: Board = ask.board === "commander" && deck.format !== "commander" ? "main" : ask.board ?? "main", old = [...next.values()].find((r) => cardKey(r.card) === cardKey(c) && r.board === board), after = Math.min(999, ask.intent === "set_to" ? x.n : (old?.quantity ?? 0) + x.n);
    ops.push({ card: old?.card.id ?? c.id, board, after });
    if (old) { if (after) next.set(old.id, { ...old, quantity: after }); else next.delete(old.id); }
    else if (after) { const id = `nueva ${c.id} ${board}`; fresh.push({ card: c, id }); next.set(id, { id, board, quantity: after, pinned: false, legal: null, identity: [], copies: isBasic(c) ? 0 : null, low: c.eur_min, card: c }); }
  }
  // La misma línea puede salir y entrar: cuenta la última cantidad.
  const merged = [...new Map(ops.map((o) => [`${o.board} ${o.card}`, o])).values()];
  if (merged.every((o) => (deck.cards.find((r) => r.card.id === o.card && r.board === o.board)?.quantity ?? 0) === o.after)) return none(`${deck.name} ya está así.`, { links: [deckLink(deck)] });
  if (fresh.length) {
    const rules = await fetchRules(fresh.map((f) => cardKey(f.card))), low = await Promise.all(fresh.map((f) => fetchPrintings(cardKey(f.card)).then((l) => l.filter((c) => w.setMap.has(c.set_code)).reduce<number | null>((m, c) => (c.eur_min !== null && (m === null || c.eur_min < m) ? c.eur_min : m), null)).catch(() => f.card.eur_min)));
    fresh.forEach((f, i) => { const r = rules.get(cardKey(f.card)), row = next.get(f.id); if (row) next.set(f.id, { ...row, legal: deck.format === "libre" ? null : r?.legalities[deck.format] ?? null, identity: r?.color_identity ?? [], low: low[i] }); });
  }
  const after: Deck = { ...deck, cards: [...next.values()] }, was = review(deck, w.prefs.language), now = review(after, w.prefs.language);
  const s0 = w.status.get(deck.id)!, s1 = allocate(w.decks.map((d) => (d.id === deck.id ? after : d)), w.items, w.prefs.basics).status.get(deck.id)!;
  const worse = now.problems.filter((p) => !was.problems.includes(p));
  const effects = [was.size === now.size ? `El mazo se queda en ${plural(now.size, "carta", "cartas")}.` : `El mazo pasa de ${was.size} a ${plural(now.size, "carta", "cartas")}.`,
    w.can.read_prices && w.can.read_collection && Math.abs(s0.cost - s1.cost) > 0.0049 ? `Completarlo pasa de ${eur(s0.cost)} a ${eur(s1.cost)}.` : "", ...notes, ...worse.map((p) => `Aviso: ${p}`), "Tu álbum no cambia."].filter(Boolean).join(" ");
  const change = await proposeDeck(deck.id, merged);
  return { kind: "change", text: "Lo he preparado. Se aplica solo si tú lo apruebas.", change, effects, about: { ...ask, card: undefined } };
}

/** Cambios en la colección. Solo copias sueltas: las que llevan coste, sitio o notas no se tocan. */
async function copyChange(ask: Ask, w: World): Promise<Answer> {
  const ops: { card: string; print: string; finish: string; language: string; condition: string; after: number }[] = [], items = ask.items ?? [];
  let worth = 0, diff = 0;
  for (const [i, x] of items.entries()) {
    const put = (y: Wanted): Ask => ({ ...ask, items: replace(items, i, y) }), adding = ask.intent === "add";
    const mine = w.items.map((k) => k.card), c = await need(ask, x, w, put, adding || ask.intent === "set_to" ? undefined : mine, " en tu álbum");
    if (isAnswer(c)) return c;
    const k = cardKey(c), own = w.items.filter((l) => cardKey(l.card) === k), plain = own.filter((l) => l.purchase_price === null && !l.location && !l.notes && (!ask.finish || l.finish === ask.finish) && (!ask.language || l.language === ask.language) && (!x.id || l.card_id === x.id));
    const where = (l: Item) => `${print(l.card, w)}, ${finishLabel(l.finish).toLowerCase()}, ${langLabel(l.language).toLowerCase()}`;
    if (adding || (ask.intent === "set_to" && !plain.length)) {
      if (x.n === "all") return none("Dime cuántas copias.");
      // La edición importa: si hay más de una posible y no se ha dicho cuál, se pregunta.
      const all = x.id ? [] : [...new Map(own.map((l) => [l.card_id, l.card])).values()], prints = x.id || all.length === 1 ? [] : all.length ? all : (await fetchPrintings(k)).filter((p) => w.setMap.has(p.set_code) && (!ask.finish || p.finishes.includes(ask.finish))).sort((a, b) => (w.setMap.get(b.set_code)?.released_at ?? "").localeCompare(w.setMap.get(a.set_code)?.released_at ?? "") || a.sort_key.localeCompare(b.sort_key));
      let card = x.id ? own.find((l) => l.card_id === x.id)?.card ?? (await fetchPrintings(k)).find((p) => p.id === x.id) ?? c : all.length === 1 ? all[0] : prints.length === 1 ? prints[0] : null;
      if (!card) {
        if (!prints.length) card = c;
        else return none(`¿Qué edición de ${named(c, w)}?${prints.length > 8 ? " Estas son las 8 más recientes; si es otra, ábrela desde su expansión." : ""}`, { options: prints.slice(0, 8).map((p) => ({ label: `${print(p, w)}${w.can.read_prices && p.eur_min !== null ? `, ${eur(p.eur_min)}` : ""}`, ask: put({ ...x, name: c.name, exact: true, id: p.id }) })) });
      }
      const d = defaults(card, w.prefs.language), finish = ask.finish ?? d.finish, language = ask.language ?? d.language;
      if (!card.finishes.includes(finish)) return none(`${named(card, w)} (${print(card, w)}) no existe en ${finishLabel(finish).toLowerCase()}.`);
      const line = w.items.find((l) => l.card_id === card!.id && l.finish === finish && l.language === language && l.condition === "NM" && l.purchase_price === null && !l.location && !l.notes), before = line?.quantity ?? 0, after = Math.min(999, ask.intent === "set_to" ? x.n : before + x.n);
      ops.push({ card: card.id, print: print(card, w), finish, language, condition: "NM", after }); diff += after - before; worth += (after - before) * (priceFor(card, finish) ?? 0);
      continue;
    }
    if (!own.length) return none(`No tienes ${named(c, w)} en tu álbum.`);
    if (!plain.length) return none(`Tus copias de ${named(c, w)}${ask.finish || ask.language ? " con esas señas no existen o" : ""} llevan coste, sitio o notas, y esas no las toco. Puedes cambiarlas tú en su ficha.`, { rows: [{ card: own[0].card, note: "Abrir la ficha" }] });
    const total = copiesOf(plain), n = ask.intent === "set_to" ? total - Number(x.n) : x.n === "all" ? total : x.n;
    if (x.n !== "all" && ask.intent === "remove" && n > total) return none(`Solo hay ${plural(total, "copia suelta", "copias sueltas")} de ${named(c, w)}${copiesOf(own) > total ? "; las demás llevan coste, sitio o notas y no las toco" : ""}.`, { rows: [{ card: own[0].card, note: "Abrir la ficha" }] });
    if (plain.length > 1 && x.n !== "all") {
      if (new Set(plain.map((l) => l.card_id)).size > 1) return none(`¿De qué edición de ${named(c, w)}?`, { options: [...new Map(plain.map((l) => [l.card_id, l])).values()].slice(0, 8).map((l) => ({ label: print(l.card, w), ask: put({ ...x, name: c.name, exact: true, id: l.card_id }) })) });
      return none(`¿Cuál de estas copias de ${named(c, w)}?`, { options: plain.slice(0, 8).map((l) => ({ label: `${where(l)}: ${l.quantity}`, ask: { ...put({ ...x, name: c.name, exact: true, id: l.card_id }), finish: l.finish, language: l.language } })) });
    }
    for (const l of plain) { const after = x.n === "all" ? 0 : Math.max(0, l.quantity - n); ops.push({ card: l.card_id, print: print(l.card, w), finish: l.finish, language: l.language, condition: l.condition, after }); diff += after - l.quantity; worth += (after - l.quantity) * (priceFor(l.card, l.finish) ?? 0); }
  }
  if (!diff) return none("Ya está así: no hay nada que cambiar.");
  const change = await proposeCopies(ops), n = copiesOf(w.items);
  const uses = ops.some((o) => { const c = w.items.find((l) => l.card_id === o.card)?.card; return c && o.after < copiesOf(w.byCard.get(o.card)) && decksWith(cardKey(c), w).length > 0; });
  return { kind: "change", text: "Lo he preparado. Se aplica solo si tú lo apruebas.", change, effects: `Tu álbum pasa de ${num(n)} a ${plural(n + diff, "carta", "cartas")}.${w.can.read_prices && Math.abs(worth) > 0.0049 ? ` Su valor ${worth > 0 ? "sube" : "baja"} ${eur(Math.abs(worth))}.` : ""}${diff < 0 && uses && w.can.read_decks ? " Algún mazo usa esa carta: sigue en el mazo, pero puede pasar a faltarte." : " Tus mazos no cambian."}`, about: ask };
}
