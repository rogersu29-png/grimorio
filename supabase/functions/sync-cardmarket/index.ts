// Lee una vez al día la guía de precios que publica Cardmarket y guarda el precio de todo el mercado.
// Solo la puede ejecutar la tarea programada de la base de datos (cabecera x-sync-secret).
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
async function archive(day: string, rows: [number, number, number][]) {
  let last = 0;
  const lines = rows.map(([id, t, f]) => { const jump = id - last; last = id; return `${jump},${t || ""},${f || ""}`; });
  const csv = `salto_producto,tendencia_cent,tendencia_foil_cent\n${lines.join("\n")}\n`;
  const body = await new Response(new Blob([csv]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer();
  const r = await fetch(`${URL_BASE}/storage/v1/object/precios/cardmarket/${day}.csv.gz`, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/gzip", "x-upsert": "true" },
    body,
  });
  if (!r.ok) throw new Error(`archivo: ${r.status} ${(await r.text()).slice(0, 200)}`);
  return body.byteLength;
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
  if (await rpc("price_day_done", { p_day: day })) return Response.json({ day, ya_estaba: true });

  const rows = list.map((x): [number, number, number] => [x.idProduct, cents(x.trend), cents(x["trend-foil"])]).sort((a, b) => a[0] - b[0]);
  const size = await archive(day, rows);
  let from = 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const part = rows.slice(i, i + CHUNK), to = i + CHUNK >= rows.length ? LAST : part[part.length - 1][0];
    // Repetir una parte no cambia nada, así que un fallo suelto se reintenta.
    await rpc("ingest_prices", { p_day: day, p_from: from, p_to: to, p_ids: part.map((x) => x[0]), p_trend: part.map((x) => x[1]), p_foil: part.map((x) => x[2]) }, 3);
    from = to + 1;
  }
  const changed = await rpc("finish_prices", { p_day: day, p_file_at: file.toISOString() }, 3);
  return Response.json({ day, productos: rows.length, cambios: changed, archivo_bytes: size, ms: Date.now() - start });
});
