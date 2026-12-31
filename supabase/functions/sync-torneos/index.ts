// Lee los resultados de torneos de MTGO, Melee y GetPaird que publica cada semana github.com/Jiliac/MTGODecklistCache y guarda los mazos de arriba de los torneos de nivel.
// Solo la puede ejecutar la tarea programada de la base de datos (cabecera x-sync-secret). Cada llamada hace una tanda y dice cuántos quedan. Si la fuente falla, no se borra nada: se sigue viendo lo último.
import { FORMATS, RULES, bigByName, read, unique, worthReading, type Source } from "./nivel.ts";
const URL_BASE = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const auth = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const REPO = "Jiliac/MTGODecklistCache", SITES = ["mtgo.com_limited_data", "melee.gg", "GetPaird"], FIRST_YEAR = 2020;
/** El plan gratuito da poco tiempo de cálculo: con unos 190 torneos grandes en una llamada se agota. Lo que no quepa se lee en la siguiente. */
const BATCH = 8, MAX = 150, LIMIT_MS = 75_000, UA = { "User-Agent": "Grimorio/1.0 (coleccion personal MTG)" };

async function db(path: string, init: RequestInit = {}): Promise<any> {
  const r = await fetch(`${URL_BASE}/rest/v1/${path}`, { ...init, headers: { ...auth, ...init.headers } });
  const text = await r.text();
  if (!r.ok) throw new Error(`${path.slice(0, 40)}: ${r.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}
const rpc = (name: string, p: unknown) => db(`rpc/${name}`, { method: "POST", body: JSON.stringify({ p }) });
const skip = (rows: { file: string; why: string }[]) => rows.length ? db("shelf_skips?on_conflict=file", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(rows.map((r) => ({ ...r, read_at: new Date().toISOString() }))) }) : null;
async function files(table: string, extra = ""): Promise<string[]> {
  const out: string[] = [];
  for (let at = 0; ; at += 1000) { const part = (await db(`${table}?select=file&file=like.Tournaments*${extra}&order=file&limit=1000&offset=${at}`)) as { file: string }[]; out.push(...part.map((x) => x.file)); if (part.length < 1000) return out; }
}
async function api(path: string): Promise<any> {
  const r = await fetch(`https://api.github.com/repos/${REPO}/${path}`, { headers: { ...UA, Accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(30_000) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub ${path.slice(0, 60)}: ${r.status}`);
  return r.json();
}

Deno.serve(async (req) => {
  const secret = req.headers.get("x-sync-secret") ?? "";
  if (!secret || !(await rpc("sync_check_secret", secret))) return new Response("No autorizado", { status: 401 });
  const start = Date.now(), head = (await api("commits/master"))?.sha as string | undefined;
  if (!head) throw new Error("GitHub no da la última versión");
  // Si la fuente no ha cambiado desde que se acabó de leer, no hay nada que hacer.
  const notes = (await db("shelf_skips?select=file,why,read_at&file=like.@*")) as { file: string; why: string; read_at: string }[], marks = new Map(notes.map((m) => [m.file, m.why])), history = `desde ${FIRST_YEAR}, reglas ${RULES}`, told = marks.get("@historia") === history;
  if (told && marks.get("@leido") === head) return Response.json({ nuevo: false });

  const now = new Date(), wanted: string[] = [];
  const list = async (dir: string, keep: (file: string) => boolean) => {
    const tree = await api(`git/trees/${head}:${encodeURIComponent(dir)}?recursive=1`);
    if (tree?.truncated) throw new Error(`La lista de ${dir} llega cortada`);
    for (const f of tree?.tree ?? []) if (f.type === "blob" && worthReading(`${dir}/${f.path}`) && keep(f.path)) wanted.push(`${dir}/${f.path}`);
  };
  // Los últimos tres meses, enteros; si se leyó hace poco, dos. GitHub da 60 consultas por hora a cada dirección, y la de estas funciones es compartida.
  const fresh = told && Date.now() - Date.parse(notes.find((m) => m.file === "@leido")?.read_at ?? "0") < 20 * 864e5;
  for (const site of SITES) for (const back of fresh ? [0, 1] : [0, 1, 2]) await list(`Tournaments/${site}/${new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1)).toISOString().slice(0, 7).replace("-", "/")}`, () => true);
  if (wanted.length < 50) throw new Error(`La fuente trae solo ${wanted.length} torneos`);
  // Se vuelven a mirar los que se leyeron con otras reglas y los que se apartaron por ser de un formato que ahora sí se sigue.
  const known = new Set([...(await files("tournaments", `&rules=eq.${RULES}`)), ...(await files("shelf_skips", `&why=not.in.(${encodeURIComponent([...FORMATS, "undefined"].map((f) => `"formato ${f}"`).join(","))})`))]);
  const pending = () => unique([...new Set(wanted)]).filter((f) => !known.has(f));
  // De antes, solo los grandes, y una sola vez: lo antiguo no cambia. Para no gastar consultas, espera a que lo reciente quepa en una tanda.
  const past = !told && pending().length < MAX;
  if (past) for (const site of SITES.slice(1)) for (let y = now.getUTCFullYear(); y >= FIRST_YEAR; y--) await list(`Tournaments/${site}/${y}`, bigByName);
  const day = (f: string) => f.split("/").slice(2, 5).join("/"), todo = pending().sort((a, b) => day(b).localeCompare(day(a)));
  const failed: unknown[] = [], lost = new Map<string, number>();
  let saved = 0, seen = 0;
  while (seen < Math.min(MAX, todo.length) && Date.now() - start < LIMIT_MS) {
    const part = todo.slice(seen, seen + BATCH), out: { file: string; why: string }[] = [];
    seen += part.length;
    await Promise.all(part.map(async (file) => {
      try {
        const r = await fetch(`https://raw.githubusercontent.com/${REPO}/${head}/${file.split("/").map(encodeURIComponent).join("/")}`, { headers: UA, signal: AbortSignal.timeout(30_000) });
        if (!r.ok) throw new Error(`${r.status}`);
        const event = read(file, (await r.json()) as Source);
        if (typeof event === "string") { out.push({ file, why: event }); return; }
        const got = (await rpc("ingest_event", event)) as { saved: number; lost: string[] };
        saved += got.saved;
        for (const c of got.lost) lost.set(c, (lost.get(c) ?? 0) + 1);
      } catch (e) { failed.push({ file, error: String(e).slice(0, 160) }); }
    }));
    await skip(out);
  }
  const left = todo.length - seen;
  if (!left && !failed.length && (told || past)) await skip([{ file: "@leido", why: head }, { file: "@historia", why: history }]);
  return Response.json({ torneos: wanted.length, pendientes: left, mazos: saved, fallos: failed.slice(0, 20), sinEncontrar: [...lost].sort((a, b) => b[1] - a[1]).slice(0, 60), ms: Date.now() - start });
});
