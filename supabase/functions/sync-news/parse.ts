// Saca título, enlace y fecha de los canales RSS y Atom. Nada más: el artículo se lee en su página.
export interface Item { title: string; url: string; rumor: boolean; published_at: string }

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const plain = (s: string) =>
  s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]*>/g, " ")
    .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, d, h, n) => {
      const code = d ? Number(d) : h ? parseInt(h, 16) : 0;
      return n ? NAMED[n.toLowerCase()] ?? all : code > 31 && code <= 0x10ffff ? String.fromCodePoint(code) : " ";
    }).replace(/\s+/g, " ").trim();
const inside = (x: string, tag: string) => x.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`))?.[1] ?? "";
const all = (x: string, tag: string) => [...x.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "g"))].map((m) => m[1]);

/** «host» evita guardar enlaces a otras páginas; «category», quedarse con noticias de otros juegos. */
export function parse(xml: string, host: string, category?: string): Item[] {
  const out: Item[] = [];
  for (const x of [...all(xml, "item"), ...all(xml, "entry")]) {
    if (category && !all(x, "category").some((c) => plain(c) === category)) continue;
    const link = plain(inside(x, "link")) || plain(x.match(/<link(?=[^>]*rel="alternate")[^>]*href="([^"]+)"/)?.[1] ?? "");
    const date = new Date(plain(inside(x, "pubDate") || inside(x, "published")));
    const raw = plain(inside(x, "title")), title = raw.replace(/^rumor:\s*/i, "");
    let url: URL;
    try { url = new URL(link); } catch { continue; }
    if (url.protocol !== "https:" || url.host !== host || title.length < 3 || Number.isNaN(date.getTime())) continue;
    out.push({ title: (title[0].toUpperCase() + title.slice(1)).slice(0, 300), url: url.href, rumor: raw !== title, published_at: date.toISOString() });
  }
  return out;
}
