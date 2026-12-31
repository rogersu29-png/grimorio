// Servidor e imágenes de mentira para la muestra. Todo vive en la memoria de la página: al recargar, se empieza de cero.
import datos from "../datos.json";
import movimientos from "../movimientos.json";

type Fila = Record<string, any>;
const hash = (t: string) => { let h = 7; for (const c of t) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const dia = (n = 0) => { const d = new Date(Date.now() - n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const id = () => crypto.randomUUID();
const coste = (m: string | null) => ((m ?? "").split(" // ")[0].match(/\{([^}]+)\}/g) ?? []).reduce((n, x) => { const v = x.slice(1, -1); return n + (/^\d+$/.test(v) ? +v : v === "X" ? 0 : 1); }, 0);

// ---------- Datos ----------
// Símbolos inventados: tres formas sencillas que la app pinta en oro.
const FORMAS = ["M50 5 61 38 96 38 68 59 79 93 50 72 21 93 32 59 4 38 39 38Z", "M50 4 90 30V70L50 96 10 70V30ZM50 24 28 38V62L50 76 72 62V38Z", "M10 90 50 8 90 90 50 66Z"];
const sets: Fila[] = (datos as any).sets.map((s: Fila, n: number) => ({ ...s, icon_svg_uri: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill-rule="evenodd" d="${FORMAS[n % 3]}"/></svg>`)}`, cover_id: n % 9 ? `portada-${n}` : null, cover_artist: "Autor de ejemplo", ...(s.total ? {} : { total: 200, total_base: 200, cards_synced_at: dia(1) }) }));
const cartas = new Map<string, Fila>();
const mete = (c: Fila) => { const x = { ...c, cmc: coste(c.mana_cost), artist: "Autor de ejemplo" }; cartas.set(x.id, x); return x; };
const hob: Fila[] = (datos as any).cards.map(mete);
// Otras ediciones de las primeras cartas, para ver la pestaña Versiones con contenido.
const otras = ["m20", "8ed", "7ed", "tsb"].filter((c) => sets.some((s) => s.code === c));
hob.slice(0, 40).forEach((c, i) => otras.slice(0, 1 + (i % 4)).forEach((set, k) => {
  const p = (c.eur ?? 0.2) * [1.4, 0.7, 2.6, 5][k], foil = Math.round(p * (3 + k * 4) * 100) / 100, num = String(100 + i * 3 + k), base = { ...c, set_code: set, id_es: null, eur_etched: null };
  if (k === 1 || k === 2) { mete({ ...base, id: id(), collector_number: num, sort_key: `000${num}-`, finishes: ["nonfoil"], eur: Math.round(p * 100) / 100, eur_foil: null, eur_min: Math.round(p * 100) / 100 }); mete({ ...base, id: id(), collector_number: `${num}★`, sort_key: `000${num}-★`, finishes: ["foil"], eur: null, eur_foil: foil, eur_min: foil }); }
  else mete({ ...base, id: id(), collector_number: num, sort_key: `000${num}-`, finishes: ["nonfoil", "foil"], eur: Math.round(p * 100) / 100, eur_foil: foil, eur_min: Math.round(p * 100) / 100 });
}));
const movers = (movimientos as any[]).map(([kind, price, prev, i, name, name_es, set_code, collector_number]) => ({ kind, price, prev, day: dia(1), prev_day: dia(8), card: mete({ ...hob[0], id: i, name, name_es, id_es: null, set_code, collector_number, eur: price, eur_foil: Math.round(price * 180) / 100, eur_min: price, rarity: "rare", oracle_id: id(), finishes: ["nonfoil", "foil"] }) }));
let items: Fila[] = hob.slice(0, 34).map((c, n) => ({ id: id(), card_id: c.id, quantity: 1 + (n % 3), finish: c.finishes[0], language: n % 2 ? "es" : "en", condition: "NM", purchase_price: n % 5 === 2 ? 1.5 : null, location: n % 4 === 1 ? "Carpeta roja" : null, notes: null, created_at: `2026-12-${String(28 - (n % 9)).padStart(2, "0")}T19:00:${String(n).padStart(2, "0")}Z` }));
let decks: Fila[] = [{ id: "00000000-0000-4000-8000-000000000001", name: "Marea verde", description: "", format: "modern", built_at: null, created_at: "2026-12-29T10:00:01Z" }, { id: "00000000-0000-4000-8000-000000000002", name: "Señores del norte", description: "", format: "libre", built_at: null, created_at: "2026-12-29T10:00:02Z" }];
let rows: Fila[] = [...hob.slice(4, 22).map((c, n) => ({ deck: decks[0].id, card: c.id, quantity: n < 12 ? 4 : 2 })), ...hob.slice(20, 48).map((c) => ({ deck: decks[1].id, card: c.id, quantity: 1 }))].map((r) => ({ id: id(), board: "main", pinned: false, ...r }));
let follows: Fila[] = movers.slice(0, 4).map((m, n) => ({ id: id(), card_id: m.card.id, finish: "nonfoil", direction: "down", target: n === 3 ? null : Math.round(m.price * (n ? 0.8 : 1.1)), created_at: `2026-12-2${n}T08:00:00Z`, hit_day: n ? null : dia(1), hit_price: n ? null : m.price, seen: true }));
const ajustes: Fila = {}, hecho = new Map<string, any>();

const precio = (i: Fila) => { const c = cartas.get(i.card_id)!; return (i.finish === "nonfoil" ? c.eur : c.eur_foil) ?? 0; };
const oferta = (c: Fila) => { const k = hash(c.id), a = [0.66, 0.74, 0.81, 0.58, 0.7][k % 5], b = [0.98, 1.03, 0.95, 1.01][k % 4], z = (v: number | null, m: number) => (v === null ? null : Math.max(2, Math.round(v * m * 100))); return { low: z(c.eur, a), low_foil: z(c.eur_foil, a), avg30: z(c.eur, b), avg30_foil: z(c.eur_foil, b) }; };
function historia(c: Fila) {
  const h = hash(c.id), f = (k: number) => 1 + 0.16 * Math.sin(k / 13 + (h % 7)) - 0.16 * Math.sin(1 / 13 + (h % 7)) + 0.012 * Math.sin(k * 2.1 + h) - 0.012 * Math.sin(2.1 + h), out = [];
  for (let k = 90; k > 0; k--) if (k <= 35 || k % 7 === 0) out.push({ day: dia(k), eur: c.eur && +(c.eur * f(k)).toFixed(2), foil: c.eur_foil && +(c.eur_foil * f(k)).toFixed(2), weekly: k > 35, source: 1 });
  return out;
}
function valor() {
  let v = items.reduce((n, i) => n + i.quantity * precio(i), 0); const out = [];
  for (let k = 0; k <= 60; k++) { const flow = k === 20 ? 12 : 0, prev = (v - flow) / (1 + 0.004 * Math.sin(k * 1.3) + 0.0008); out.push({ day: dia(k), total_eur: +v.toFixed(2), copies: 60, unpriced: 0, price_change: k < 60 ? +(v - flow - prev).toFixed(2) : null, moved: k < 60 ? flow : null, price_day: dia(k) }); v = prev; }
  return out.reverse();
}
const TEXTOS: [string, string][] = [["Vigilance\n{2}{W}, {T}: Put a +1/+1 counter on target creature you control.", "Vigilancia.\n{2}{W}, {T}: Pon un contador +1/+1 sobre la criatura objetivo que controles."], ["This creature can’t attack unless a creature with greater power also attacks.", "Esta criatura no puede atacar si no ataca también otra criatura con más fuerza."], ["When this enters, draw a card, then discard a card.\n{1}{U}: This gains flying until end of turn.", "Cuando esto entre en el campo de batalla, roba una carta y luego descarta una carta.\n{1}{U}: Esto gana la habilidad de volar hasta el final del turno."]];
function reglas(oracle: string) {
  const c = [...cartas.values()].find((x) => x.oracle_id === oracle) ?? hob[0], h = hash(c.name), criatura = /Creature/.test(c.type_line ?? ""), t = TEXTOS[h % 3];
  return { oracle_id: oracle, oracle_text: t[0], text_es: h % 5 ? t[1] : null, type_es: null, es_set: h % 5 ? c.set_code : null, power: criatura ? String(1 + (h % 5)) : null, toughness: criatura ? String(1 + (h % 4)) : null, legalities: { modern: "legal", commander: "legal", legacy: "legal", vintage: "restricted" }, color_identity: c.colors, edhrec_rank: h % 900 };
}
const mazos = () => [...decks].reverse().map((d) => ({ ...d, cards: rows.filter((r) => r.deck === d.id).map((r) => { const c = cartas.get(r.card)!; return { id: r.id, board: r.board, quantity: r.quantity, pinned: r.pinned, legal: d.format === "libre" ? null : "legal", identity: c.colors, copies: (c.type_line ?? "").startsWith("Basic") ? 0 : null, low: c.eur_min, card: c }; }).sort((a, b) => a.card.cmc - b.card.cmc || a.card.name.localeCompare(b.card.name)) }));
const conCarta = (x: Fila) => ({ ...x, card: cartas.get(x.card_id) });
// Catálogo de mazos: unos cuantos de tienda y de torneo, con nombres inventados.
const TIENDA: [string, string, string][] = [["Raíces y colmillos", "Commander Deck", "2026-06-13"], ["Marea de acero", "Theme Deck", "1998-03-02"], ["Duendes con prisa", "Jumpstart", "2024-11-15"], ["Fuego contra hielo", "Duel Deck", "2012-09-07"], ["Final de Yokohama", "World Championship Deck", "2003-08-10"], ["Primeros hechizos", "Starter Kit", "2025-08-01"], ["La corte de ceniza", "Commander Deck", "2025-02-14"], ["Vuelo rasante", "Intro Pack", "2011-10-01"]];
const TORNEOS: [string, string, string, number, number][] = [["Campeonato mundial de ejemplo", "Standard", "2026-11-13", 127, 3], ["Regional de ejemplo, Lille", "Modern", "2026-10-10", 1194, 3], ["Challenge de ejemplo 32", "Pauper", "2026-12-27", 32, 1], ["Challenge de ejemplo 32", "Legacy", "2026-12-26", 32, 1], ["Commander de ejemplo a cuatro", "Commander", "2026-12-20", 76, 2]];
const hechizos = hob.filter((c) => !/Land/.test(c.type_line ?? "")), basicas = hob.filter((c) => /^Basic/.test(c.type_line ?? ""));
const surtido = (k: number, jefe: boolean) => [...new Set(Array.from({ length: 14 }, (_, j) => hechizos[(k * 11 + j * 5) % hechizos.length]))].map((c, j) => ({ c, n: jefe ? 1 : 3, b: jefe && !j ? "commander" : !jefe && j > 11 ? "side" : "main" })).concat({ c: basicas[k % basicas.length], n: jefe ? 36 : 22, b: "main" });
const catalogo = [...TIENDA.map(([name, type, released], k) => ({ id: 100 + k, name, type, released, evento: -1, place: null as number | null, cartas: surtido(k, type === "Commander Deck") })),
  ...TORNEOS.flatMap((t, e) => [1, 2, 3].map((place) => ({ id: 200 + e * 10 + place, name: null as string | null, type: null as string | null, released: null as string | null, evento: e, place, cartas: surtido(20 + e * 3 + place, t[1] === "Commander") })))];
const letras = (l: Fila[]) => ["W", "U", "B", "R", "G"].reduce((n, x, i) => n | (l.some((c) => c.colors?.includes(x)) ? 1 << i : 0), 0);
function estante(torneo: boolean) {
  const tengo = new Map<string, number>(); for (const i of items) { const o = cartas.get(i.card_id)!.oracle_id; tengo.set(o, (tengo.get(o) ?? 0) + i.quantity); }
  return { events: torneo ? TORNEOS.map(([name, format, held, players, level], i) => [i, name, format, held, players, level]) : [], decks: catalogo.filter((d) => (d.evento >= 0) === torneo).map((d) => {
    const [a, b] = d.cartas, basica = (x: Fila) => /^Basic/.test(x.c.type_line ?? ""), libres = d.cartas.filter(basica).reduce((n, x) => n + x.n, 0), jefe = a.b === "commander";
    return [d.id, d.name, d.type, torneo ? null : "hob", d.released, letras(d.cartas.filter((x) => x.b !== "side").map((x) => x.c)), d.cartas.reduce((n, x) => n + x.n, 0), Math.round(d.cartas.reduce((n, x) => n + (basica(x) ? 0 : x.n * (x.c.eur_min ?? 0)), 0) * 100), 0, libres + d.cartas.reduce((n, x) => n + (basica(x) ? 0 : Math.min(x.n, tengo.get(x.c.oracle_id) ?? 0)), 0), a.c.id, a.c.name, a.c.name_es, "Autor de ejemplo", torneo ? d.evento : null, d.place, torneo ? "Persona de ejemplo" : null, d.name || jefe ? null : b.c.name, d.name || jefe ? null : b.c.name_es, libres, Math.round(d.cartas.reduce((n, x) => n + (basica(x) ? 0 : Math.min(x.n, tengo.get(x.c.oracle_id) ?? 0) * (x.c.eur_min ?? 0)), 0) * 100)];
  }) };
}
function delEstante(n: number) {
  const d = catalogo.find((x) => x.id === n); if (!d) return null;
  const [a, b] = d.cartas, e = d.evento >= 0 ? TORNEOS[d.evento] : null, jefe = a.b === "commander";
  return { id: d.id, name: d.name, type: d.type, set_code: e ? null : "hob", released: d.released, lost: 0, place: d.place, player: e ? "Persona de ejemplo" : null, url: null, lead: a.c.name, lead_es: a.c.name_es, mate: d.name || jefe ? null : b.c.name, mate_es: d.name || jefe ? null : b.c.name_es, lead_id: a.c.id,
    event: e && { name: e[0], format: e[1], held: e[2], players: e[3], level: e[4], url: null }, format: e ? e[1].toLowerCase() : jefe ? "commander" : "libre", cards: d.cartas.map((x) => ({ id: `${x.b}-${x.c.id}`, board: x.b, quantity: x.n, pinned: false, legal: "legal", identity: x.c.colors, copies: /^Basic/.test(x.c.type_line ?? "") ? 0 : null, low: x.c.eur_min, card: x.c })) };
}
const noticia = (n: number, source: string, title: string) => ({ id: n, source, title, url: "https://example.com/", rumor: false, published_at: `2026-12-${28 - n}T12:00:00Z` });

// ---------- Cambios ----------
const CAMBIOS: Record<string, (p: Fila) => any> = {
  change_quantity(p) {
    const i = items.find((x) => x.card_id === p.card && x.finish === p.finish && x.language === p.language && x.condition === p.condition);
    if (i) { i.quantity += p.delta; if (i.quantity <= 0) items = items.filter((x) => x !== i); }
    else if (p.delta > 0) items.push({ id: id(), card_id: p.card, quantity: p.delta, finish: p.finish, language: p.language, condition: p.condition, purchase_price: null, location: null, notes: null, created_at: new Date().toISOString() });
  },
  change_item(p) { const i = items.find((x) => x.id === p.item); if (i && (i.quantity += p.delta) <= 0) items = items.filter((x) => x !== i); },
  edit_copies(p) { const o = items.find((x) => x.id === p.item)!, k = p.count ?? o.quantity, n = { ...o, ...p.patch, quantity: k, id: id() }; o.quantity -= k; items = [...items.filter((x) => x !== o || o.quantity > 0), n]; },
  set_deck_card(p) { const r = rows.find((x) => x.deck === p.deck && x.board === p.board && cartas.get(x.card)?.oracle_id === cartas.get(p.card)?.oracle_id); if (r) { r.quantity += p.delta; if (r.quantity <= 0) rows = rows.filter((x) => x !== r); } else if (p.delta > 0) rows.push({ id: id(), deck: p.deck, card: p.card, board: p.board, quantity: p.delta, pinned: false }); },
  create_deck(p) { const d = { id: id(), name: p.name, description: "", format: p.format, built_at: null, created_at: new Date().toISOString() }; decks.push(d); for (const c of p.cards ?? []) rows.push({ id: id(), deck: d.id, pinned: false, ...c }); return d.id; },
  copy_deck(p) { const o = decks.find((d) => d.id === p.deck)!, d = { ...o, id: id(), name: `Copia de ${o.name}`, built_at: null }; decks.push(d); rows.push(...rows.filter((r) => r.deck === o.id).map((r) => ({ ...r, id: id(), deck: d.id }))); return d.id; }
};

// ---------- Servidor ----------
const lista = (v: string) => v.replace(/^in\.\(|\)$/g, "").split(",").map((x) => x.replace(/^"|"$/g, ""));
function contesta(metodo: string, url: URL, b: any): any {
  const p = url.pathname.split("/").pop()!, a = (k: string) => url.searchParams.get(k) ?? "", eq = (k: string) => a(k).replace(/^eq\./, "");
  const busca = (q: string) => { const t = q.toLowerCase(); return [...cartas.values()].filter((c) => `${c.name} ${c.name_es ?? ""}`.toLowerCase().includes(t)); };
  switch (p) {
    case "apply_once": if (!hecho.has(b.p_key)) hecho.set(b.p_key, CAMBIOS[b.p_op]?.(b.p) ?? null); return hecho.get(b.p_key);
    case "sets": return sets;
    case "cards": return [...cartas.values()].filter((c) => (!a("set_code") || (a("set_code").startsWith("in.") ? lista(a("set_code")).includes(c.set_code) : c.set_code === eq("set_code"))) && (!a("oracle_id") || c.oracle_id === eq("oracle_id")) && (!a("id") || lista(a("id")).includes(c.id)) && (!a("collector_number") || lista(a("collector_number")).includes(c.collector_number)));
    case "collection_items": if (metodo === "DELETE") { items = items.filter((i) => i.id !== eq("id")); return []; } return items.filter((i) => !a("card_id") || i.card_id === eq("card_id")).map(conCarta);
    case "price_changes": return [...new Set([...items.map((i) => i.card_id), ...follows.map((f) => f.card_id)])].map((k) => { const h = historia(cartas.get(k)!), prev = h[Math.max(0, h.length - 1 - Math.min(40, Number(a("p_days")) || 1))]; return { card_id: k, day: h[h.length - 1].day, prev_day: prev.day, prev_eur: prev.eur, prev_eur_foil: prev.foil, prev_eur_etched: null }; });
    case "my_valuation": return valor();
    case "card_history": return historia(cartas.get(a("p_card"))!);
    case "card_quotes": return (a("card_id").startsWith("in.") ? lista(a("card_id")) : [eq("card_id")]).filter((k) => cartas.has(k)).map((k) => ({ card_id: k, ...oferta(cartas.get(k)!) }));
    case "oracles": return (a("oracle_id").startsWith("in.") ? lista(a("oracle_id")) : [eq("oracle_id")]).map(reglas);
    case "search_cards": return busca(a("q")).slice(0, 250).map((c) => ({ ...c, quote: oferta(c) }));
    case "search_deck_cards": return [...new Map(busca(a("q")).map((c) => [c.oracle_id, c])).values()].slice(0, 40);
    case "match_cards": return b.p.flatMap((x: Fila) => { const c = busca(x.name)[0]; return c ? [{ i: x.i, exact: false, card: c }] : []; });
    case "my_decks": return mazos().filter((d) => !a("p_deck") || d.id === a("p_deck"));
    case "shelf": return estante(a("p_kind") === "event");
    case "shelf_deck": return delEstante(Number(a("p_id")));
    case "decks": { const d = decks.find((x) => x.id === eq("id")); if (d && metodo === "PATCH") Object.assign(d, b); if (metodo === "DELETE") decks = decks.filter((x) => x !== d); return []; }
    case "edit_deck_card": { const r = rows.find((x) => x.id === b.p_row); if (r) { if (b.p_board) r.board = b.p_board; if (b.p_card) r.card = b.p_card; if (b.p_pinned !== null) r.pinned = b.p_pinned; } return null; }
    case "price_follows": {
      if (metodo === "POST") { const f = { id: id(), created_at: new Date().toISOString(), hit_day: null, hit_price: null, seen: true, ...b }; follows.unshift(f); return conCarta(f); }
      if (metodo === "GET") return follows.map(conCarta);
      const ids = a("id").startsWith("in.") ? lista(a("id")) : [eq("id")];
      if (metodo === "DELETE") { follows = follows.filter((f) => !ids.includes(f.id)); return []; }
      const l = follows.filter((f) => ids.includes(f.id)); l.forEach((f) => Object.assign(f, b)); return a("id").startsWith("eq.") ? conCarta(l[0]) : [];
    }
    case "sync_state": return { prices_day: dia(1), quotes_day: dia(1), db_mb: 352, last_run_at: `${dia(0)}T06:00:00Z`, last_error: null };
    case "price_readings": return [{ file_at: `${dia(1)}T01:41:32Z` }];
    case "market_movers": return movers;
    case "news": return [noticia(1, "godcards", "Titular de ejemplo sobre una expansión nueva"), noticia(2, "mtggoldfish", "Sample headline about this week’s decks"), noticia(3, "godcards", "Titular de ejemplo sobre un torneo en Valencia")];
    case "events": return [{ id: 1, name: "Torneo de ejemplo", format: "Standard", city: "Bilbao", place: "Recinto de ejemplo", starts: "2027-02-12", ends: "2027-02-14", note: "Hay que clasificarse.", url: "https://example.com/" }, { id: 2, name: "Liga de ejemplo", format: "Commander", city: "Toda España", place: null, starts: null, ends: null, note: null, url: "https://example.com/" }];
    case "backups": return [{ id: "1", kind: "daily", copies: 60, decks: 2, made_at: new Date().toISOString(), checked_at: new Date().toISOString() }];
    case "archivist_settings": if (metodo !== "GET") { Object.assign(ajustes, b); return []; } return Object.keys(ajustes).length ? [ajustes] : [];
    case "archivist_changes": return [];
    default: return { error: "Esto no está en la muestra." };
  }
}
window.fetch = async (input, init) => {
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url), metodo = (init?.method ?? "GET").toUpperCase();
  await new Promise((r) => setTimeout(r, 90));
  const out = contesta(metodo, url, init?.body ? JSON.parse(String(init.body)) : null), mal = out && !Array.isArray(out) && "error" in Object(out);
  if (mal) return new Response(JSON.stringify({ message: out.error }), { status: 400, headers: { "content-type": "application/json" } });
  const de = Number(url.searchParams.get("offset") ?? 0), n = Number(url.searchParams.get("limit") ?? 1000);
  return new Response(JSON.stringify(Array.isArray(out) ? out.slice(de, de + n) : structuredClone(out)), { status: 200, headers: { "content-type": "application/json" } });
};

// ---------- Ilustraciones ----------
const svg = (w: number, h: number, dentro: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${dentro}</svg>`)}`;
/** Un paisaje sencillo: cielo, astro y tres lomas. */
function paisaje(k: string, w: number, h: number) {
  const n = hash(k), t = n % 360, u = (t + 40 + (n % 90)) % 360, x = w * (0.2 + (n % 60) / 100), loma = (y: number, a: number, l: number) => `<path d="M0 ${h * y}Q${w * a} ${h * (y - 0.22)} ${w * 0.55} ${h * y}T${w} ${h * (y - 0.05)}V${h}H0Z" fill="hsl(${u} 32% ${l}%)"/>`;
  return `<rect width="${w}" height="${h}" fill="hsl(${t} 42% 62%)"/><rect width="${w}" height="${h * 0.45}" fill="hsl(${t} 40% 50%)"/><circle cx="${x}" cy="${h * 0.34}" r="${h * 0.12}" fill="hsl(${(t + 30) % 360} 75% 86%)"/>${loma(0.66, 0.25, 40)}${loma(0.8, 0.4, 28)}${loma(0.94, 0.2, 17)}`;
}
const MANA: Record<string, string> = { W: "#ece6d2", U: "#8fc0de", B: "#a59bb5", R: "#e59a7f", G: "#9cc79a" };
const porId = new Map<string, Fila>();
function dibujo(url: string): string {
  const f = decodeURIComponent(url.split("/").pop()!.replace(/\.\w+$/, ""));
  if (url.includes("card-symbols")) return svg(32, 32, `<circle cx="16" cy="16" r="15" fill="${MANA[f[0]] ?? "#c9c5bd"}"/><text x="16" y="22" font-family="system-ui" font-size="${f.length > 2 ? 11 : 17}" font-weight="600" text-anchor="middle" fill="#1b1b1b">${f === "T" ? "↷" : f}</text>`);
  if (url.includes("svgs.")) return svg(32, 32, `<path d="M16 3L28 16L16 29L4 16Z" fill="#000"/><circle cx="16" cy="16" r="${3 + (hash(f) % 4)}" fill="#fff"/>`);
  if (url.includes("art_crop")) return svg(626, 457, paisaje(f, 626, 457));
  if (!porId.size) for (const c of cartas.values()) { porId.set(c.id, c); if (c.id_es) porId.set(c.id_es, c); }
  const c = porId.get(f), marco = MANA[c?.colors?.[0] ?? ""] ?? "#b9b6ae", nombre = (c?.name ?? "").replace(/[<&]/g, "").slice(0, 24);
  return svg(630, 880, `<rect width="630" height="880" rx="30" fill="#141414"/><rect x="26" y="26" width="578" height="800" rx="16" fill="${marco}"/><text x="50" y="82" font-family="Georgia,serif" font-size="33" fill="#1b1b1b">${nombre}</text><svg x="46" y="104" width="538" height="392" viewBox="0 0 626 457" preserveAspectRatio="xMidYMid slice">${paisaje(f, 626, 457)}</svg><rect x="46" y="552" width="538" height="250" rx="8" fill="#fff" opacity=".72"/>${[0, 1, 2, 3].map((i) => `<rect x="70" y="${590 + i * 44}" width="${[470, 430, 490, 260][i]}" height="12" rx="6" fill="#1b1b1b" opacity=".35"/>`).join("")}<rect x="50" y="516" width="260" height="14" rx="7" fill="#1b1b1b" opacity=".45"/>`);
}
const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src")!;
Object.defineProperty(HTMLImageElement.prototype, "src", { ...src, set(v: string) { src.set!.call(this, /scryfall\.io/.test(v) ? dibujo(v) : v); } });
const pone = Element.prototype.setAttribute;
Element.prototype.setAttribute = function (k: string, v: string) { return pone.call(this, k, k === "src" && this instanceof HTMLImageElement && /scryfall\.io/.test(v) ? dibujo(v) : v); };

// ---------- Sesión ----------
const guarda = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento, no se puede entrar */ } };
try { for (const k of Object.keys(localStorage)) if (k.startsWith("grimorio_") && k !== "grimorio_ui_prefs_v2") localStorage.removeItem(k); } catch { /* nada que limpiar */ }
try { void caches.delete("guardado"); } catch { /* igual */ }
guarda("sb-tqtzesrqrrsszcpwszkg-auth-token", JSON.stringify({ access_token: "x.eyJzdWIiOiJ1In0.x", token_type: "bearer", expires_in: 36e5, expires_at: Math.floor(Date.now() / 1000) + 36e5, refresh_token: "r", user: { id: "muestra", email: "muestra@example.test", aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01" } }));
