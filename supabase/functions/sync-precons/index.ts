// Lee de MTGJSON (licencia MIT) las listas de los preconstruidos de Commander y las guarda. Solo descarga los que faltan o llevan un mes sin mirar.
// Solo la puede ejecutar la tarea programada de la base de datos (cabecera x-sync-secret). Cada llamada hace una tanda y dice cuántos quedan.
const URL_BASE = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SOURCE = "https://mtgjson.com/api/v5";
const auth = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const BATCH = 5, LIMIT_MS = 80_000;

async function db(path: string, init: RequestInit = {}): Promise<any> {
  const r = await fetch(`${URL_BASE}/rest/v1/${path}`, { ...init, headers: auth });
  const text = await r.text();
  if (!r.ok) throw new Error(`${path.slice(0, 40)}: ${r.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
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
  const all = list.filter((d) => d.type === "Commander Deck" && !/collector'?s edition/i.test(d.name));
  if (all.length < 100) throw new Error(`La lista de MTGJSON trae solo ${all.length} mazos de Commander`);
  const old = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const known = new Set(((await db(`precons?select=file&read_at=gte.${old}&limit=1000`)) as { file: string }[]).map((x) => x.file));
  const todo = all.filter((d) => !known.has(d.fileName)).sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));
  const skipped: unknown[] = [];
  let saved = 0, seen = 0;
  while (seen < todo.length && Date.now() - start < LIMIT_MS) {
    const part = todo.slice(seen, seen + BATCH);
    seen += part.length;
    await Promise.all(part.map(async (d) => {
      try {
        const deck = await get(`decks/${encodeURIComponent(d.fileName)}.json`);
        const line = (board: string) => (c: any) => ({ card: c.identifiers?.scryfallId ?? null, oracle: c.identifiers?.scryfallOracleId ?? null, name: c.name, board, n: c.count });
        const bad = await db("rpc/ingest_precon", { method: "POST", body: JSON.stringify({ p: { file: d.fileName, name: d.name, code: d.code, released: d.releaseDate, cards: [...(deck.commander ?? []).map(line("commander")), ...(deck.mainBoard ?? []).map(line("main"))] } }) });
        if (bad) skipped.push(bad); else saved++;
      } catch (e) { skipped.push({ file: d.fileName, error: String(e).slice(0, 200) }); }
    }));
  }
  return Response.json({ mazos: all.length, pendientes: todo.length - seen, guardados: saved, descartados: skipped, ms: Date.now() - start });
});
