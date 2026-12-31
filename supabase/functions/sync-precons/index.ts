// Lee de MTGJSON (licencia MIT) las listas de todos los mazos que se han vendido hechos y las guarda. Solo descarga los que faltan y, de los recientes, los que llevan un mes sin mirar.
// Solo la puede ejecutar la tarea programada de la base de datos (cabecera x-sync-secret). Cada llamada hace una tanda y dice cuántos quedan.
const URL_BASE = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SOURCE = "https://mtgjson.com/api/v5";
const auth = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
/** Más de unos 500 por llamada agotan el tiempo de cálculo del plan gratuito. */
const BATCH = 6, MAX = 390, LIMIT_MS = 80_000;
/** Lo que MTGJSON llama mazo y no lo es: cajas, sobres, tierras sueltas y promociones. */
const NOT_DECKS = /secret lair|box set|redemption|toolkit|land pack|land station|booster(?! battle)|comic con|advanced pack|promo(?!tional deck)|bundle|convention|enemy deck/i;

async function db(path: string, init: RequestInit = {}): Promise<any> {
  const r = await fetch(`${URL_BASE}/rest/v1/${path}`, { ...init, headers: auth });
  const text = await r.text();
  if (!r.ok) throw new Error(`${path.slice(0, 40)}: ${r.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}
/** Todas las filas: la base de datos las da de mil en mil. */
async function files(path: string): Promise<string[]> {
  const out: string[] = [];
  for (let at = 0; ; at += 1000) { const part = (await db(`${path}&order=file&limit=1000&offset=${at}`)) as { file: string }[]; out.push(...part.map((x) => x.file)); if (part.length < 1000) return out; }
}
async function get(path: string): Promise<any> {
  const r = await fetch(`${SOURCE}/${path}`, { headers: { "User-Agent": "Grimorio/1.0 (coleccion personal MTG)" }, signal: AbortSignal.timeout(40_000) });
  if (!r.ok) throw new Error(`MTGJSON ${path}: ${r.status}`);
  return (await r.json()).data;
}

interface Head { fileName: string; name: string; code: string; releaseDate: string; type: string }
Deno.serve(async (req) => {
  const secret = req.headers.get("x-sync-secret") ?? "";
  if (!secret || !(await db("rpc/sync_check_secret", { method: "POST", body: JSON.stringify({ p: secret }) }))) return new Response("No autorizado", { status: 401 });

  const start = Date.now(), list = (await get("DeckList.json")) as Head[];
  // La edición de coleccionista lleva las mismas cartas que la normal.
  const all = list.filter((d) => !NOT_DECKS.test(d.type) && !/collector'?s edition/i.test(d.name));
  if (all.length < 1000) throw new Error(`La lista de MTGJSON trae solo ${all.length} mazos`);
  // Las listas antiguas no cambian: solo se repasan las del último año.
  const month = new Date(Date.now() - 30 * 86_400_000).toISOString(), year = month.slice(0, 10).replace(/^\d{4}/, (y) => String(+y - 1));
  const known = new Set([...(await files(`shelf_decks?select=file&file=not.is.null&or=(released.lt.${year},read_at.gte.${month})`)), ...(await files(`shelf_skips?select=file&file=not.like.Tournaments*&read_at=gte.${month}`))]);
  const todo = all.filter((d) => !known.has(d.fileName)).sort((a, b) => (b.releaseDate ?? "").localeCompare(a.releaseDate ?? ""));
  const skipped: unknown[] = [];
  let saved = 0, seen = 0;
  while (seen < Math.min(MAX, todo.length) && Date.now() - start < LIMIT_MS) {
    const part = todo.slice(seen, seen + BATCH);
    seen += part.length;
    await Promise.all(part.map(async (d) => {
      try {
        const deck = await get(`decks/${encodeURIComponent(d.fileName)}.json`);
        const line = (board: string) => (c: any) => ({ card: c.identifiers?.scryfallId ?? null, oracle: c.identifiers?.scryfallOracleId ?? null, board, n: c.count });
        const bad = await db("rpc/ingest_shop", { method: "POST", body: JSON.stringify({ p: { file: d.fileName, name: d.name, type: d.type, code: d.code, released: d.releaseDate, cards: [...(deck.commander ?? []).map(line("commander")), ...(deck.mainBoard ?? []).map(line("main")), ...(deck.sideBoard ?? []).map(line("side"))] } }) });
        if (bad) skipped.push(bad); else saved++;
      } catch (e) { skipped.push({ file: d.fileName, error: String(e).slice(0, 200) }); }
    }));
  }
  return Response.json({ mazos: all.length, pendientes: todo.length - seen, guardados: saved, descartados: skipped.slice(0, 30), ms: Date.now() - start });
});
