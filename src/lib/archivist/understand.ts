// Qué se pregunta. Solo reconoce formas conocidas de decirlo: si no encaja con ninguna, lo dice. No consulta datos.
import { normalize } from "../cards";

export type Intent =
  | "help" | "thanks" | "value" | "count" | "set" | "dups" | "top" | "movers" | "deck" | "decks" | "deckLegal" | "fits"
  | "card" | "cardMove" | "cardText" | "cardLegal" | "inDecks"
  | "add" | "remove" | "set_to" | "swap" | "newDeck" | "copyDeck" | "deleteDeck" | "undo" | "unknown";
export interface Filters { type?: string; colors?: string[]; maxCost?: number; cost?: number; unused?: boolean; /** «Mis 5 cartas más caras». */ limit?: number }
export interface Wanted { n: number | "all"; name: string; /** Nombre exacto, elegido entre varios. */ exact?: boolean; /** Edición elegida. */ id?: string }
export interface Ask {
  intent: Intent;
  text: string;
  card?: Wanted;
  deck?: string;
  set?: string;
  days?: number;
  dir?: "up" | "down";
  format?: string;
  filters?: Filters;
  /** Cambios. */
  items?: Wanted[]; out?: Wanted[]; to?: "collection" | "deck"; board?: "main" | "side" | "commander"; finish?: "nonfoil" | "foil" | "etched"; language?: string;
  name?: string;
}
export interface Known { sets: { code: string; name: string; main: boolean }[]; decks: { id: string; name: string }[]; last?: Ask | null }

const soft = (s: string) => normalize(s).replace(/[¿?¡!"«»“”]/g, " ").replace(/’/g, "'").replace(/\s+/g, " ").replace(/[.,;:\s]+$/, "").trim();
/** Solo letras y números, para comparar nombres sin comas, guiones ni apóstrofos. */
export const key = (s: string) => normalize(s).replace(/['’]/g, "").replace(/[^a-z0-9+]+/g, " ").trim();

const NUMBERS: Record<string, number> = { un: 1, una: 1, uno: 1, otra: 1, otro: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, veinte: 20 };
const N = "(\\d{1,3}|un|una|uno|otra|otro|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|veinte)";
const FORMATS: [RegExp, string][] = [[/\b(estandar|standard)\b/, "standard"], [/\bpioneer\b/, "pioneer"], [/\bmodern\b/, "modern"], [/\blegacy\b/, "legacy"], [/\bvintage\b/, "vintage"], [/\bpauper\b/, "pauper"], [/\b(commander|edh)\b/, "commander"]];
const TYPES: [RegExp, string][] = [[/\bcriaturas?\b/, "Creature"], [/\binstantaneos?\b/, "Instant"], [/\bconjuros?\b/, "Sorcery"], [/\bartefactos?\b/, "Artifact"], [/\bencantamientos?\b/, "Enchantment"], [/\bplaneswalkers?\b/, "Planeswalker"], [/\btierras?\b/, "Land"]];
const COLORS: [RegExp, string][] = [[/\bblanc[oa]s?\b/, "W"], [/\bazul(es)?\b/, "U"], [/\bnegr[oa]s?\b/, "B"], [/\broj[oa]s?\b/, "R"], [/\bverdes?\b/, "G"], [/\bincolor[oa]?s?\b/, "C"]];
const ARTICLE = /^(?:a|al|la|el|los|las|un|una|mis?|de|del|en|carta|cartas|copias?|expansion|coleccion|edicion|mazo|baraja|deck|the)\s+/;

const formatIn = (t: string) => FORMATS.find(([r]) => r.test(t))?.[1];
function daysIn(t: string): number | undefined {
  if (/\b(hoy|ayer|(ultimo|un|el|al) dia|24 horas)\b/.test(t)) return 1;
  if (/\b(semanas?|7 dias|siete dias)\b/.test(t)) return 7;
  if (/\b(trimestre|3 meses|tres meses|90 dias)\b/.test(t)) return 90;
  if (/\b(mes|30 dias)\b/.test(t)) return 30;
  return /\b(anos?|365 dias)\b/.test(t) ? 365 : undefined;
}
function filtersIn(t: string): Filters {
  const f: Filters = {}, type = TYPES.find(([r]) => r.test(t))?.[1], colors = COLORS.filter(([r]) => r.test(t)).map(([, c]) => c);
  if (type) f.type = type;
  if (colors.length) f.colors = colors;
  const max = t.match(/(?:coste|cuesten?|mana)(?: de)?(?: mana)?(?: de)? (\d) (?:o menos|como mucho)|(?:hasta|maximo|menos de|como mucho)(?: de)?(?: coste)? (\d)/), same = t.match(/(?:coste|cuesten?)(?: de)?(?: mana)?(?: de)? (\d)/);
  if (max) f.maxCost = Number(max[1] ?? max[2]) - (/menos de (?:coste )?\d/.test(t) ? 1 : 0); else if (same) f.cost = Number(same[1]);
  const top = t.match(/\b(\d{1,2}) (?:cartas )?(?:\w+ )?mas (?:valios|car)/);
  if (top) f.limit = Math.max(1, Number(top[1]));
  if (/(ningun|en ningun) mazo|sin usar|sin mazo|que no (uso|juego)/.test(t)) f.unused = true;
  return f;
}

/** El mazo del que se habla: su nombre entero o, si no hay duda, alguna de sus palabras. */
export function deckIn(t: string, decks: Known["decks"]): string | undefined {
  const k = ` ${key(t)} `;
  const whole = decks.filter((d) => key(d.name) && k.includes(` ${key(d.name)} `)).sort((a, b) => b.name.length - a.name.length)[0];
  if (whole) return whole.id;
  const part = decks.filter((d) => key(d.name).split(" ").some((w) => w.length > 3 && k.includes(` ${w} `)));
  return part.length === 1 ? part[0].id : undefined;
}
/** «The Hobbit» y «El Hobbit» se dicen también sin artículo. */
const noArticle = (n: string) => key(n).replace(/^(?:the|el|la|los|las) /, "");
/** La expansión de la que se habla. Con varias parecidas manda la principal, y luego el nombre más largo. */
export function setIn(t: string, sets: Known["sets"]): string | undefined {
  const k = ` ${key(t)} `, bare = noArticle;
  const hit = sets.filter((s) => bare(s.name).length > 2 && k.includes(` ${bare(s.name)} `)).sort((a, b) => bare(b.name).length - bare(a.name).length || Number(b.main) - Number(a.main))[0];
  if (hit) return hit.code;
  return sets.find((s) => new RegExp(`\\((${s.code})\\)|\\b(?:set|codigo|expansion) ${s.code}\\b`).test(t) || k.trim() === s.code)?.code;
}

const qty = (s: string | undefined): number => (s === undefined ? 1 : NUMBERS[s] ?? Number(s));
/** «3 Old Thrush, 2 Attercop y una Belladonna Took». */
function listOf(t: string): Wanted[] {
  return t.split(new RegExp(`(?:\\s*,\\s*(?:y\\s+)?|\\s+[ye+]\\s+)(?=${N}\\s)`)).filter((_, i) => i % 2 === 0).flatMap((p): Wanted[] => {
    const all = p.match(/^(?:tod[oa]s?|todas las copias de)(?: l[oa]s)?(?: copias de)? (.+)$/);
    if (all) return [{ n: "all", name: clean(all[1]) }];
    const m = p.trim().match(new RegExp(`^(?:${N}\\s*x?\\s+)?(?:copias?\\s+(?:mas\\s+)?de\\s+|mas\\s+de\\s+|mas\\s+)?(.+)$`));
    return m && m[2] ? [{ n: qty(m[1]), name: clean(m[2]) }] : [];
  });
}
const clean = (s: string) => s.replace(/^(?:copias? de|cartas? de|a|la carta|el|la|los|las)\s+/, "").replace(/\s+(?:por favor|porfa)$/, "").replace(/[,.;:\s]+$/, "").trim();

/** Separa el destino («en Enanos», «a mi colección») de las cartas. */
function placeIn(t: string, k: Known): { body: string; to?: "collection" | "deck"; deck?: string; board?: Ask["board"] } {
  let body = t, board: Ask["board"];
  const side = body.match(/\s+(?:al?|en|en el|del?|de el|a el)\s+(?:banquillo|reserva|sideboard)(?:\s+(?=del?\b|en\b)|$)/);
  if (side) { board = "side"; body = body.replace(side[0], " ").trim(); }
  if (/\s+(?:como|de) comandante\b/.test(body)) { board = "commander"; body = body.replace(/\s+(?:como|de) comandante\b/, ""); }
  const ahead = body.match(new RegExp(`^(?:al?|en el|en|del?)\\s+(?:(?:mi |el |ese )?(?:mazo|baraja|deck)\\s+(?:de\\s+)?)?(.+?)\\s+(?=${N}\\s)`)), front = ahead && !/coleccion/.test(ahead[1]) ? deckIn(ahead[1], k.decks) : undefined;
  if (ahead && front) return { body: body.slice(ahead[0].length).trim(), to: "deck", deck: front, board };
  const col = body.match(/\s*\b(?:a|en|de|desde)\s+(?:mi|la)\s+coleccion\b/);
  if (col) return { body: body.replace(col[0], " ").replace(/\s+/g, " ").trim(), to: "collection", board };
  const named = body.match(/\s+(?:al?|en|en el|en mi|a mi|del?|de mi|al)\s+(?:mazo|baraja|deck)(?:\s+(?:de|llamad[oa]))?\s+(.+)$/) ;
  if (named) { const id = deckIn(named[1], k.decks) ?? named[1]; return { body: body.slice(0, named.index).trim(), to: "deck", deck: id, board }; }
  const generic = body.match(/\s+(?:al|en el|en mi|a mi|del|de mi|a ese|en ese|de ese|a este|en este|de este)\s+(?:mazo|baraja|deck)$/);
  if (generic) return { body: body.slice(0, generic.index).trim(), to: "deck", board };
  // Sin la palabra «mazo»: vale si lo que sigue a la preposición es, todo ello, parte del nombre de un único mazo.
  const re = /\s(?:al|a|en|del|de)\s+/g;
  for (let m = re.exec(body); m; m = re.exec(body)) {
    const tail = key(body.slice(m.index + m[0].length)).split(" ");
    const fit = k.decks.filter((d) => { const w = key(d.name).split(" "); return tail.every((x) => w.includes(x)) && tail.some((x) => x.length > 3 || w.length === 1); });
    if (tail[0] && fit.length === 1) return { body: body.slice(0, m.index).trim(), to: "deck", deck: fit[0].id, board };
    re.lastIndex = m.index + 1;
  }
  return { body, board };
}

const ADD = "(?:anade(?:me|le)?|anadir|agrega(?:r|me|le)?|mete(?:r|me|le)?|pon(?:er|me|le)?|suma(?:r|me|le)?|incluye|apunta(?:r|me)?)";
const DEL = "(?:quita(?:r|me|le)?|saca(?:r|me|le)?|elimina(?:r)?|borra(?:r)?|resta(?:r)?|retira(?:r)?)";
const GOT = "(?:(?:me )?(?:he|han|ha) (?:comprado|conseguido|recibido|llegado|dado|regalado|tocado|salido)|compre|me (?:regalaron|dieron|llegaron|llego|toco|tocaron))";
const LOST = "(?:he (?:vendido|perdido|regalado|cambiado|dado)|vendi|perdi|regale)";
const POLITE = /^(?:(?:oye|hola|archivista|por favor|porfa|vale|ok|venga)[, ]+)*(?:(?:puedes|podrias|quiero|quisiera|me gustaria|necesito|hay que|vamos a)(?: que)?\s+)?/;

function change(t: string, k: Known, raw: string): Ask | null {
  const base = (intent: Intent, rest: Partial<Ask>): Ask => ({ intent, text: raw, ...rest });
  const finish = /\bfoils?\b/.test(t) ? "foil" as const : /\b(etched|grabad[oa]s?)\b/.test(t) ? "etched" as const : undefined;
  const language = /\ben ingles\b/.test(t) ? "en" : /\ben (espanol|castellano)\b/.test(t) ? "es" : undefined;
  const u = t.replace(/\s*\b(?:en )?(?:foils?|etched|grabad[oa]s?)\b/g, "").replace(/\s*\ben (?:ingles|espanol|castellano)\b/g, "").replace(/\s+/g, " ").trim();
  const extra = { finish, language };

  if (/^(?:deshaz|deshacer|deshazlo|revierte|revertir|vuelve atras|anula)\b/.test(u)) return base("undo", {});
  if (new RegExp(`^${DEL} (?:el |mi |ese |este |un )?(?:mazo|baraja|deck)\\b`).test(u)) return base("deleteDeck", { deck: deckIn(u, k.decks) });
  if (/^(?:duplica(?:r|me)?|copia(?:r|me)?|clona(?:r)?) (?:el |mi |ese |este )?(?:mazo|baraja|deck)?\b/.test(u)) return base("copyDeck", { deck: deckIn(u, k.decks) });
  if (/^(?:crea(?:r|me)?|haz(?:me)?|hacer|monta(?:r|me)?|empieza|empezar|abre|nuevo) (?:un |una |otro )?(?:nuevo )?(?:mazo|baraja|deck)\b/.test(u) || /^nuevo mazo\b/.test(u)) {
    const name = raw.match(/(?:llamad[oa]|que se llame|de nombre|con el nombre(?: de)?|titulad[oa]|nombre:?)\s+["«“]?(.+?)["»”.]?\s*$/i)?.[1];
    return base("newDeck", { format: formatIn(name ? u.slice(0, Math.max(0, u.indexOf(soft(name)))) : u), name });
  }
  const swap = u.match(/^(?:cambia(?:r|me)?|sustituye|sustituir|reemplaza(?:r)?|intercambia(?:r)?) (.+) por (.+)$/);
  if (swap) {
    const head = placeIn(swap[1], k), tail = placeIn(swap[2], k), p = tail.to ? tail : head, out = listOf(head.body), items = listOf(tail.body);
    // «Cambia 3 X por Y»: entran tantas como salen.
    if (items.length === 1 && out.length === 1 && !new RegExp(`^${N}\\s`).test(tail.body)) items[0].n = out[0].n;
    return base("swap", { out, items, to: "deck", deck: p.deck, board: tail.board ?? head.board, ...extra });
  }
  const both = u.match(new RegExp(`^(${ADD}|${DEL}) (.+?),? y (?:luego |tambien )?(${ADD}|${DEL}) (.+)$`));
  if (both) {
    const isAdd = (v: string) => new RegExp(`^${ADD}$`).test(v), a = placeIn(both[2], k), b = placeIn(both[4], k), p = a.to ? a : b;
    if (isAdd(both[1]) !== isAdd(both[3]) && p.to !== "collection") return base("swap", { items: listOf(isAdd(both[1]) ? a.body : b.body), out: listOf(isAdd(both[1]) ? b.body : a.body), to: "deck", deck: p.deck, board: a.board ?? b.board, ...extra });
  }
  const exact = u.match(new RegExp(`^(?:deja(?:r|me|lo|la)?|que haya) (?:en )?(.+)$`));
  if (exact) { const p = placeIn(exact[1], k), after = p.body.match(new RegExp(`^(.+) (?:en|a) ${N}$`)); return base("set_to", { items: after ? [{ n: qty(after[2]), name: clean(after[1]) }] : listOf(p.body), to: p.to, deck: p.deck, board: p.board, ...extra }); }
  for (const [verb, intent, home] of [[ADD, "add", undefined], [GOT, "add", "collection"], [DEL, "remove", undefined], [LOST, "remove", "collection"]] as const) {
    const m = u.match(new RegExp(`^${verb} (.+)$`));
    if (!m) continue;
    const p = placeIn(m[1], k), items = listOf(p.body);
    if (!items.length) continue;
    return base(intent, { items, to: p.to ?? home, deck: p.deck, board: p.board, ...extra });
  }
  return null;
}

const first = (t: string, rules: RegExp[]) => { for (const r of rules) { const m = t.match(r); if (m?.[1]) return clean(m[1]); } return undefined; };
const TIME = "(?:\\s+(?:de |en |en el |en la |en este |en esta |durante )?(?:hoy|ayer|desde ayer|(?:esta |la |una )?(?:ultima )?semana|(?:este |el |un )?(?:ultimo )?mes|(?:este |el |un )?(?:ultimo )?ano|(?:los )?(?:ultimos )?\\d+ dias|ultimamente|precio))*";

export function understand(raw: string, k: Known): Ask {
  // El álbum se llamaba colección: se entienden las dos palabras.
  const t = soft(raw).replace(/\b(?:el|mi) album\b/g, (x) => (x[0] === "m" ? "mi coleccion" : "la coleccion")).replace(/\bdel album\b/g, "de la coleccion").replace(/\bal album\b/g, "a la coleccion").replace(POLITE, "").trim(), last = k.last ?? null;
  const ask = (intent: Intent, rest: Partial<Ask> = {}): Ask => ({ intent, text: raw.trim(), ...rest });
  const one = (name: string | undefined): Wanted | undefined => (name ? { n: 1, name } : undefined);
  if (!t) return ask("unknown");
  if (/^(?:hola|buenas|ayuda|help)$|que (?:puedes|sabes) hacer|que (?:puedo|te puedo) preguntar|como funcionas|quien eres|para que sirves/.test(t)) return ask("help");

  if (/^(?:muchas )?gracias\b|^(?:vale|ok|okey|perfecto|genial|adios|hasta luego|muy bien|estupendo)$/.test(t)) return ask("thanks");

  const c = change(t, k, raw.trim());
  if (c) return c.to === "deck" && !c.deck && last?.deck ? { ...c, deck: last.deck } : c;

  const deck = deckIn(t, k.decks), set = setIn(t, k.sets), format = formatIn(t), days = daysIn(t);
  const thatDeck = /\b(?:ese|este|el|mi) (?:mazo|baraja|deck)\b/.test(t) ? last?.deck : undefined;
  const mine = /\b(?:mi|la|toda la) coleccion\b|\b(?:todas )?mis cartas\b|\btodo lo que tengo\b/.test(t);

  // Legalidad
  if (/\blegal(?:es|idad)?\b|\bprohibid[oa]s?\b|\bbanead[oa]s?\b|(?:puedo|se puede|podria) jugar\b|formatos/.test(t)) {
    const d = deck ?? thatDeck;
    const name = first(t, [/^(?:es|son|esta|estan|sigue siendo) (?:legal(?:es)?|prohibid[oa]s?|banead[oa]s?) (.+?)(?: en \w+)?$/, /^(?:es|son|esta|estan)?\s*(.+?) (?:es|son|esta|estan)? ?(?:legal(?:es)?|prohibid[oa]s?|banead[oa]s?)(?: en \w+)?$/, /(?:donde|en que formatos?) (?:es|son|esta) legal(?:es)? (.+)$/, /(?:puedo|se puede|podria) jugar (?:con )?(.+?)(?: en \w+)?$/, /(?:donde|en que formatos?) (?:puedo|se puede) jugar (?:con )?(.+)$/, /legalidad de (.+?)(?: en \w+)?$/, /formatos? (?:de|para|admiten) (.+)$/]);
    if (d && (!name || deckIn(name, k.decks) || /\bmazo\b/.test(t))) return ask("deckLegal", { deck: d, format });
    if (/\bmazo\b/.test(t) && !d) return ask("deckLegal", { format });
    const w = one(name) ?? last?.card;
    if (w) return ask("cardLegal", { card: w, format });
  }
  // Qué encaja en un mazo
  if (/\bencaj|\brecomiend|\brecomend|\bsugier|\bsugeren|\bideas? para\b|\bmejora(?:r|ria)?\b|que (?:otra |mas )?cartas? (?:\w+ )?(?:puedo |podria |me )?(?:meter|anadir|poner|meto|pongo|anado|incluir)|que (?:puedo |podria )(?:meter|anadir|poner|incluir)|que (?:le )?(?:meto|pongo|anado)|que otras? cartas?\b/.test(t))
    return ask("fits", { deck: deck ?? thatDeck ?? last?.deck, filters: filtersIn(t) });
  // «Instantáneos azules para Pájaros de Dale»
  if (deck && /\bpara\b/.test(t) && !/falta|necesito|complet/.test(t)) { const f = filtersIn(t.split(/\bpara\b/)[0]); if (Object.keys(f).length) return ask("fits", { deck, filters: f }); }
  // «¿Está Sol Ring en Enanos?»
  const inside = t.match(/^(?:esta|hay|llevo|uso|tengo|juego|lleva) (.+)$/);
  if (inside) { const p = placeIn(inside[1], k); if (p.to === "deck" && p.deck && k.decks.some((d) => d.id === p.deck) && p.body) return ask("inDecks", { card: one(clean(p.body)) }); }
  if (/\bque mazo\b.*\b(?:barato|menos|cerca|antes|facil)\b|\bmis mazos\b.*\b(?:falta|cuesta|gastar|completar)|\b(?:falta|cuesta|gastar|completar)\w*\b.*\bmis mazos\b/.test(t)) return ask("decks");
  // En qué mazos está una carta
  if (/\bque mazos?\b.*\b(?:lleva|tiene|usa|contiene|juega)n?\b|\b(?:en )?(?:que|algun|cuantos|cuales) mazos?\b|\blibres?\b|\bdonde (?:uso|juego|llevo|tengo)\b/.test(t) && !/^(?:que|cuales|cuantos) mazos? (?:tengo|hay)$/.test(t) && !/valios|car[oa]s\b/.test(t)) {
    const name = first(t, [/que mazos? (?:lleva|tiene|usa|contiene|juega)n? (.+)$/, /en (?:que|cuantos|cuales) mazos? (?:esta|estan|uso|tengo|llevo|juego|aparece|sale|hay|va)n? (.+)$/, /(?:tengo|uso|llevo|juego|esta|hay|tienes?) (.+?) (?:metid[oa]s? |puest[oa]s? )?en (?:algun|cuantos|que) mazos?$/, /(?:copias )?libres? (?:me quedan |tengo |hay |quedan )?de (.+)$/, /cuant[oa]s? (.+?) (?:tengo |me quedan |hay |quedan )?libres?$/, /(?:tengo|me quedan?|quedan?|hay) (?:algun[oa]? )?(.+?) libres?$/, /donde (?:uso|juego|llevo|tengo) (.+)$/]);
    const w = one(name) ?? last?.card;
    if (w) return ask("inDecks", { card: w });
  }
  // Repetidas
  if (/\brepetid|\bduplicad|^que (?:cartas )?(?:puedo|podria) vender\b|\bsobra(?:n|ntes?)?\b|\bde sobra\b|\bde mas\b/.test(t)) return ask("dups", { set });
  // Lo que más sube o baja
  if (/\b(?:que|cuales|cartas?|mis)\b.*\b(?:subid|bajad|suben?|bajan?|perdid|ganad)/.test(t) && !mine || /^(?:subidas|bajadas|lo que (?:sube|baja))/.test(t)) {
    if (!/^(?:cuanto|como)\b/.test(t)) return ask("movers", { dir: /baj|perdid/.test(t) ? "down" : "up", days: days ?? (/^y /.test(t) && last?.intent === "movers" ? last.days : undefined) ?? 7 });
  }
  // Valor y cambio de la colección
  if ((mine || /\b(?:en total|valor total)\b/.test(t)) && /\bval(?:e|en|or|dria)\b|\bcuesta|\bcambi|\bsub|\bbaj|\bvari|\bevoluc|\bdinero\b|\beuros\b|\bprecio\b|\bmaximo\b/.test(t)) return ask("value", { days });
  if (/^(?:cual es )?(?:el )?valor$|^cuanto (?:vale|tengo) todo$/.test(t)) return ask("value", { days });
  // Las más valiosas
  if (/\bmas (?:valios|car[oa]s?\b|vale|valen)|\bvalen mas\b|\bmejores cartas\b|\btop\b|\bjoyas?\b|\bvaliosas?\b/.test(t) || filtersIn(t).unused) return ask("top", { set, filters: filtersIn(t) });
  // Texto de una carta
  const says = first(t, [/^que (?:hace|dice|pone|hacia)(?: la carta)? (.+)$/, /^(?:el )?(?:texto|reglas?|habilidad(?:es)?|efecto) (?:de|del) (.+)$/, /^(?:que )?habilidad(?:es)? tiene (.+)$/, /^(?:lee(?:me)?|explica(?:me)?|como funciona) (.+)$/]);
  if (says) return ask("cardText", { card: one(says) });
  if (/^(?:y )?que (?:hace|dice|pone)$/.test(t) && last?.card) return ask("cardText", { card: last.card });
  // Lo que falta: de un mazo o de una expansión
  const lack = /\bfalta|\bcomplet|\bterminar\b|\bacabar\b|\bnecesito\b|\bprogreso\b|\bporcentaje\b|\bllevo\b/.test(t);
  if (lack || /\bcuantas (?:cartas )?(?:\w+ )?(?:tengo|hay)\b.*\b(?:de|en|del)\b/.test(t) || /^(?:que|cuales|cuanto) (?:cartas )?(?:tengo|hay|llevo) (?:de|en|del)\b/.test(t) || (set && /^tengo\b.*\bcartas? (?:de|del)\b/.test(t))) {
    if (deck && !(set && !/\bmazo\b/.test(t) && !deckWhole(t, k, deck))) return ask("deck", { deck });
    if (set) return ask("set", { set });
    if (thatDeck || (lack && last?.deck && !/\bde\b/.test(t))) return ask("deck", { deck: thatDeck ?? last?.deck });
    if (lack && /\bmazo\b/.test(t)) return ask("deck");
    if (lack) { const name = first(t, [/(?:falta|faltan|completar|terminar|acabar|llevo)(?: \w+)?? (?:de|del|a|al|para) (.+)$/, /completar (.+)$/, /progreso (?:de|en) (.+)$/]); return ask("set", { name }); }
  }
  // Mazos
  if (/^(?:que|cuales|cuantos|cuales son|lista(?: de)?|ensename|dime|ver)?\s*(?:son )?(?:mis |los )?mazos?(?: (?:tengo|hay|son))?$/.test(t)) return ask("decks");
  // Cambio de precio de una carta
  const moved = first(t, [new RegExp(`^(?:cuanto|como|en que|si)?\\s*(?:ha|han|va|van)?\\s*(?:cambiado|subido|bajado|variado|evolucionado|sube|baja|cambia)(?: de precio)?(?: el precio de| el valor de)? (.+?)${TIME}$`), new RegExp(`^(?:historico|historial|evolucion|grafica|precios?) (?:de precios? )?(?:de|del) (.+?)${TIME}$`), new RegExp(`^como (?:va|esta|evoluciona) (?:el precio de )?(.+?)${TIME}$`)]);
  const rose = t.match(new RegExp(`^(?!que\\b|cual|cartas?\\b|mis?\\b|y\\b)(.+?) (?:ha|han) (?:subido|bajado|cambiado|variado)(?: de precio)?${TIME}$`))?.[1];
  if (rose && !mine) return ask("cardMove", { card: one(clean(rose)), days });
  if (moved && !mine && /^(?:cuanto|como|en que|si|ha|han|historic|historial|evoluc|grafica)/.test(t)) return deckIn(moved, k.decks) && /\bmazo\b/.test(t) ? ask("deck", { deck }) : ask("cardMove", { card: one(moved), days });
  // Una carta: precio, versiones, copias
  const card = first(t, [/^(?:cuanto|que) (?:vale|valen|cuesta|cuestan|valdria)(?: ahora)? (.+)$/, /^(?:el )?(?:precio|valor) (?:de|del) (.+)$/, /^a cuanto (?:esta|estan|va) (.+)$/, /(?:versiones|ediciones|impresiones)(?: distintas)? (?:tengo |hay |tiene |existen )?(?:de|del)? ?(.+)$/, /^cuant[oa]s? (?:copias|cartas) (?:tengo |hay )?(?:de|del) (.+?)(?: (?:hay|tengo))?(?: en (?:mi|la) coleccion)?$/, /^que (?:version|edicion|impresion) (?:de|del) (.+?) (?:vale|cuesta|es) .+$/, /^precio (?!de\b|del\b)(.+)$/, /^(.+) precio$/, /^cuant[oa]s? (.+?) (?:tengo|hay)$/, /^(?:yo )?(?:tengo|tenemos|tienes?) (?:algun[oa]? |copias de )?(.+)$/, /^cual (?:de mis |es )?(.+?) (?:vale mas|es (?:el |la )?mas car[oa])$/, /^(?:ensename|muestrame|busca(?:me)?|abre|ver|(?:info(?:rmacion)?|resumen|estado|datos) (?:de|del|sobre)|dime de) (.+)$/]);
  if (/^(?:cuantas|cuantos)(?: cartas| copias)?(?: distintas| diferentes| en total)*(?: tengo| hay)?(?: en total| distintas| en mi coleccion)*$/.test(t) || (mine && !card && /^cuant[oa]s\b/.test(t))) return ask("count");
  if (card) {
    if (deck && deckWhole(card, k, deck)) return ask("deck", { deck });
    if (set && k.sets.some((s) => s.code === set && noArticle(s.name) === noArticle(card))) return ask("set", { set });
    return ask("card", { card: one(card) });
  }
  // «¿Y de The Hobbit?», «¿y Attercop?»: lo mismo de antes con otro nombre.
  const again = t.match(/^y (?:(?:de|del|en|a|al|con|la|el|los|las) )*(.+)$/)?.[1];
  if (again && last) {
    const f = filtersIn(again);
    if (days && ["movers", "value", "cardMove"].includes(last.intent)) return { ...last, text: raw.trim(), days };
    if (/^(?:bajan?|baja[dn]|bajado|las que bajan)/.test(again) && last.intent === "movers") return { ...last, text: raw.trim(), dir: "down" };
    if (last.intent === "fits" && Object.keys(f).length) return { ...last, text: raw.trim(), filters: f };
    if (["set", "deck", "dups"].includes(last.intent) && (set || deck)) return deck && !set ? ask("deck", { deck }) : ask("set", { set });
    if (deck && ["deckLegal", "fits"].includes(last.intent)) return { ...last, text: raw.trim(), deck };
    if (last.card) return { ...last, text: raw.trim(), card: one(clean(again)) };
  }
  // Solo un nombre
  const bare = t.replace(ARTICLE, "");
  if (deck && deckWhole(t, k, deck)) return ask("deck", { deck });
  if (set && k.sets.some((s) => s.code === set && noArticle(s.name) === noArticle(bare))) return ask("set", { set });
  if (t.split(" ").length <= 7 && !/^(?:que|quien|cual|cuales|como|cuando|donde|por|porque|cuant[oa]s?|si|no|es|son|hay|he|ha|me|dime|quiero)\b/.test(t)) return ask("card", { card: one(t) });
  return ask("unknown");
}
/** Si el texto nombra el mazo entero, o no dice nada más que palabras suyas. */
function deckWhole(t: string, k: Known, id: string) {
  const name = key(k.decks.find((d) => d.id === id)?.name ?? ""), x = key(t).replace(/^(?:el |mi )?(?:mazo |baraja )?(?:de )?/, "");
  return ` ${key(t)} `.includes(` ${name} `) || x.split(" ").every((w) => name.split(" ").includes(w));
}
