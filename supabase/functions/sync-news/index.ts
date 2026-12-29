// Lee cada tres horas los titulares que publican GodCards (español) y MTGGoldfish (inglés) en sus canales.
// Solo la puede ejecutar la tarea programada de la base de datos (cabecera x-sync-secret).
import { parse } from "./parse.ts";

const URL_BASE = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const FEEDS = [
  { id: "godcards", url: "https://godcards.es/rss.xml", host: "godcards.es", category: "Magic: The Gathering" },
  { id: "mtggoldfish", url: "https://www.mtggoldfish.com/feed", host: "www.mtggoldfish.com" },
];

async function rpc(name: string, args: unknown): Promise<any> {
  const r = await fetch(`${URL_BASE}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${name}: ${r.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

Deno.serve(async (req) => {
  const secret = req.headers.get("x-sync-secret") ?? "";
  if (!secret || !(await rpc("sync_check_secret", { p: secret }))) return new Response("No autorizado", { status: 401 });
  const done: Record<string, unknown> = {};
  let failed = 0;
  // Cada página por su lado: si una falla, los titulares de la otra entran igual.
  for (const f of FEEDS) {
    try {
      const r = await fetch(f.url, { headers: { "User-Agent": "Grimorio/1.0 (coleccion personal MTG)" }, signal: AbortSignal.timeout(20_000) });
      if (!r.ok) throw new Error(`respuesta ${r.status}`);
      const items = parse(await r.text(), f.host, f.category);
      if (!items.length) throw new Error("el canal no trae titulares con el formato esperado");
      done[f.id] = { leidos: items.length, nuevos: await rpc("ingest_news", { p_source: f.id, p_items: items }) };
    } catch (e) {
      failed++;
      done[f.id] = { error: String(e) };
      console.error(f.id, String(e));
    }
  }
  return Response.json(done, { status: failed === FEEDS.length ? 502 : 200 });
});
