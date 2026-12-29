// node --experimental-strip-types supabase/functions/sync-news/parse.test.ts
import assert from "node:assert/strict";
import { parse } from "./parse.ts";

const rss = (body: string) => `<?xml version="1.0"?><rss><channel><title>Canal</title><link>https://a.es/</link>${body}</channel></rss>`;
const item = (title: string, link: string, category = "Magic", date = "Mon, 28 Dec 2026 20:00:00 GMT") => `<item><title>${title}</title><link>${link}</link><pubDate>${date}</pubDate><category>${category}</category></item>`;

const a = parse(rss(item("Uno &amp; otro &#39;dos&#x27;", "https://a.es/1/") + item("Rumor: vuelve algo", "https://a.es/2/") + item("De otro juego", "https://a.es/3/", "Pokémon")), "a.es", "Magic");
assert.deepEqual(a.map((x) => [x.title, x.rumor]), [["Uno & otro 'dos'", false], ["Vuelve algo", true]]);
assert.equal(a[0].published_at, "2026-12-28T20:00:00.000Z");
// Etiquetas, CDATA, enlaces a otra página, direcciones que ejecutan algo y fechas rotas.
assert.equal(parse(rss(item("<![CDATA[Con <b>negrita</b>]]>", "https://a.es/4/")), "a.es")[0].title, "Con negrita");
assert.equal(parse(rss(item("Fuera", "https://b.es/") + item("Trampa", "https://a.es.b.es/") + item("Código", "javascript:alert(1)") + item("Sin cifrar", "http://a.es/") + item("Fecha", "https://a.es/5/", "Magic", "ayer")), "a.es").length, 0);
const atom = `<feed><title>Canal</title><entry><published>2026-12-28T04:00:02Z</published><updated>2026-12-29T04:00:02Z</updated><link rel="alternate" type="text/html" href="https://www.b.com/x?a=1&amp;b=2"/><title>Weekly | S20</title></entry></feed>`;
assert.deepEqual(parse(atom, "www.b.com"), [{ title: "Weekly | S20", url: "https://www.b.com/x?a=1&b=2", rumor: false, published_at: "2026-12-28T04:00:02.000Z" }]);
assert.deepEqual(parse("no es un canal", "a.es"), []);
console.log("titulares: todo correcto");
