// Lee una vez al día la guía de precios que publica Cardmarket y guarda la tendencia de todo el mercado, la oferta más barata y la media de 30 días.
// Solo la puede ejecutar la tarea programada de la base de datos (cabecera x-sync-secret).
import { sane } from "./sane.ts";

const URL_BASE = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GUIDE = "https://downloads.s3.cardmarket.com/productCatalog/priceGuide/price_guide_1.json";
const CHUNK = 4_000;
const LAST = 2_147_483_647;

const auth = { apikey: KEY, Authorization: `Bearer ${KEY}` };

async function rpc(name: string, args: unknown = {}, tries = 1): Promise<any> {
  const r = await fetch(`${URL_BASE}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  const text = await r.text();
  if (!r.ok) {
    if (tries > 1) return rpc(name, args, tries - 1);
    throw new Error(`${name}: ${r.status} ${text.slice(0, 300)}`);
  }
  return text ? JSON.parse(text) : null;
}

const cents = (v: unknown) => (typeof v === "number" && v > 0 ? Math.round(v * 100) : 0);
const madridDay = (d: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(d);

/** Copia comprimida del día completo. Es el detalle diario que no se borra nunca. Cada producto va como salto desde el anterior: ocupa la mitad. */
async function archive(path: string, header: string, rows: number[][]) {
  let last = 0;
  const lines = rows.map(([id, a, b]) => { const jump = id - last; last = id; return `${jump},${a || ""},${b || ""}`; });
  const body = await new Response(new Blob([`${header}\n${lines.join("\n")}\n`]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer();
  const r = await fetch(`${URL_BASE}/storage/v1/object/precios/${path}.csv.gz`, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/gzip", "x-upsert": "true" },
    body,
  });
  if (!r.ok) throw new Error(`archivo: ${r.status} ${(await r.text()).slice(0, 200)}`);
  return body.byteLength;
}

/** Envía los productos por partes. Repetir una parte no cambia nada, así que un fallo suelto se reintenta. */
async function send(rows: number[][], call: (from: number, to: number, column: (i: number) => number[]) => Promise<unknown>) {
  let from = 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const part = rows.slice(i, i + CHUNK), to = i + CHUNK >= rows.length ? LAST : part[part.length - 1][0];
    await call(from, to, (k) => part.map((x) => x[k]));
    from = to + 1;
  }
}

Deno.serve(async (req) => {
  const secret = req.headers.get("x-sync-secret") ?? "";
  if (!secret || !(await rpc("sync_check_secret", { p: secret }))) return new Response("No autorizado", { status: 401 });

  const start = Date.now();
  const r = await fetch(GUIDE, { headers: { "User-Agent": "Grimorio/1.0 (coleccion personal MTG)" }, signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw new Error(`Cardmarket ${r.status}`);
  const guide = await r.json();
  const file = new Date(String(guide.createdAt).replace(/([+-]\d\d)(\d\d)$/, "$1:$2"));
  const list = guide.priceGuides as Record<string, number>[];
  // Un archivo a medias o con otro formato no se guarda.
  if (Number.isNaN(file.getTime()) || !Array.isArray(list) || list.length < 50_000) throw new Error("La guía de precios no tiene el formato esperado");
  const day = madridDay(file);
  const [todo] = await rpc("price_work", { p_day: day });
  if (!todo.prices && !todo.quotes) return Response.json({ day, ya_estaba: true });
  // Producto, tendencia, tendencia foil, desde, desde foil, media de 30 días y su foil.
  const rows = list.map((x) => [x.idProduct, cents(x.trend), cents(x["trend-foil"]), cents(x.low), cents(x["low-foil"]), cents(x.avg30), cents(x["avg30-foil"])]).sort((a, b) => a[0] - b[0]);
  const done: Record<string, unknown> = { day, productos: rows.length };

  if (todo.prices) {
    done.archivo_bytes = await archive(`cardmarket/${day}`, "salto_producto,tendencia_cent,tendencia_foil_cent", rows);
    // El archivo guarda lo que dice Cardmarket; a las cartas va lo mismo sin las tendencias imposibles.
    const clean = rows.map((x) => [x[0], sane(x[1], x[3], x[5]), sane(x[2], x[4], x[6])]);
    done.corregidos = clean.filter((x, i) => x[1] !== rows[i][1] || x[2] !== rows[i][2]).length;
    await send(clean, (from, to, column) => rpc("ingest_prices", { p_day: day, p_from: from, p_to: to, p_ids: column(0), p_trend: column(1), p_foil: column(2) }, 3));
    done.cambios = await rpc("finish_prices", { p_day: day, p_file_at: file.toISOString() }, 3);
  }
  // Va después: si esto falla, los precios del día ya están guardados y a la hora siguiente solo se repite esta parte.
  if (todo.quotes) {
    done.ofertas_bytes = await archive(`cardmarket-desde/${day}`, "salto_producto,desde_cent,desde_foil_cent", rows.map((x) => [x[0], x[3], x[4]]));
    let written = 0;
    await send(rows, async (from, to, column) => {
      written += await rpc("ingest_quotes", { p_from: from, p_to: to, p_ids: column(0), p_low: column(3), p_low_foil: column(4), p_avg: column(5), p_avg_foil: column(6) }, 3);
    });
    await rpc("finish_quotes", { p_day: day }, 3);
    done.ofertas = written;
  }
  return Response.json({ ...done, ms: Date.now() - start });
});
