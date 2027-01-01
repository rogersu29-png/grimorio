// Descarga expansiones y cartas de Scryfall por tandas. Los precios los lee sync-cardmarket.
// Solo la puede ejecutar la tarea programada de la base de datos (cabecera x-sync-secret).
const URL_BASE = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const API = "https://api.scryfall.com";
const GAP_MS = 550;
const BUDGET_MS = 50_000;
const MAX_REQUESTS = 40;

async function rpc(name: string, args: unknown = {}): Promise<any> {
  const r = await fetch(`${URL_BASE}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${name}: ${r.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

class RateLimited extends Error {}
let last = 0;
let requests = 0;

async function scry(url: string): Promise<any | null> {
  if (new URL(url).origin !== API) throw new Error("URL no permitida");
  const wait = last + GAP_MS - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  requests++;
  try {
    const r = await fetch(url, {
      headers: { "User-Agent": "Grimorio/1.0 (coleccion personal MTG)", Accept: "application/json;q=0.9,*/*;q=0.8" },
      signal: AbortSignal.timeout(20_000),
    });
    if (r.status === 404) { await r.body?.cancel(); return null; }
    if (r.status === 429) { await r.body?.cancel(); throw new RateLimited("Scryfall pide esperar (429)"); }
    if (!r.ok) throw new Error(`Scryfall ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return await r.json();
  } finally {
    last = Date.now();
  }
}

function sortKey(raw: string): string {
  const m = raw.match(/^(\d+)(.*)$/);
  if (m) return `${m[1].padStart(6, "0")}-${m[2].toLowerCase()}`;
  const p = raw.match(/^([^\d]+)(\d+)(.*)$/);
  if (p) return `900000-${p[1].toLowerCase()}-${p[2].padStart(6, "0")}-${p[3].toLowerCase()}`;
  return `990000-${raw.toLowerCase()}`;
}

function mapCard(c: any) {
  const f = c.card_faces ?? [];
  const p = c.prices ?? {};
  return {
    id: c.id,
    oracle_id: c.oracle_id ?? f[0]?.oracle_id ?? null,
    set_code: c.set,
    collector_number: String(c.collector_number),
    sort_key: sortKey(String(c.collector_number)),
    lang: c.lang,
    name: c.name,
    rarity: c.rarity,
    layout: c.layout ?? null,
    mana_cost: c.mana_cost ?? f[0]?.mana_cost ?? null,
    cmc: c.cmc ?? f[0]?.cmc ?? 0,
    type_line: c.type_line ?? f[0]?.type_line ?? null,
    colors: c.colors ?? f[0]?.colors ?? [],
    finishes: c.finishes?.length ? c.finishes : ["nonfoil"],
    artist: c.artist ?? null,
    has_image: c.image_status !== "missing",
    has_back: !c.image_uris && !!f[1]?.image_uris,
    promo: !!c.promo,
    cardmarket_id: c.cardmarket_id ?? null,
    eur: p.eur ?? null,
    eur_foil: p.eur_foil ?? null,
    eur_etched: p.eur_etched ?? null,
    oracle_text: c.oracle_text ?? (f.length ? f.map((x: any) => x.oracle_text ?? "").join("\n//\n") : null),
    color_identity: c.color_identity ?? [],
    keywords: c.keywords ?? [],
    power: c.power ?? f[0]?.power ?? null,
    toughness: c.toughness ?? f[0]?.toughness ?? null,
    legalities: c.legalities ?? {},
    edhrec_rank: c.edhrec_rank ?? null,
  };
}

function searchUrl(q: string): string {
  const u = new URL(`${API}/cards/search`);
  u.searchParams.set("q", q);
  u.searchParams.set("unique", "prints");
  u.searchParams.set("order", "set");
  u.searchParams.set("include_extras", "true");
  u.searchParams.set("include_variations", "true");
  return u.toString();
}

async function eachPage(q: string, fn: (cards: any[]) => Promise<void>) {
  let next: string | null = searchUrl(q);
  while (next) {
    const page: any = await scry(next);
    if (!page) return;
    await fn(page.data);
    next = page.has_more ? page.next_page : null;
  }
}

async function syncSets(): Promise<void> {
  const list = await scry(`${API}/sets`);
  if (!list?.data?.length) throw new Error("Lista de expansiones vacía");
  await rpc("ingest_sets", {
    p: list.data.map((s: any) => ({
      code: s.code, id: s.id, name: s.name, set_type: s.set_type, released_at: s.released_at ?? null,
      printed_size: s.printed_size ?? null, icon_svg_uri: s.icon_svg_uri ?? null,
      parent_set_code: s.parent_set_code ?? null, digital: !!s.digital,
    })),
  });
}

async function syncCards(code: string): Promise<void> {
  const ids: string[] = [];
  await eachPage(`e:${code} game:paper`, async (cards) => {
    const own = cards.filter((c) => c.set === code);
    ids.push(...own.map((c) => c.id));
    await rpc("ingest_cards", { p: own.map(mapCard) });
  });
  await rpc("finish_cards", { p_set: code, p_ids: ids });
}

/** Lo impreso en español. Si a una cara con texto le falta el suyo, no hay traducción completa. */
function printed(c: any, key: string, original: string, join: string): string | null {
  if (c[key]) return c[key];
  const faces: any[] = c.card_faces ?? [];
  if (!faces.length || faces.some((f) => f[original] && !f[key])) return null;
  return faces.some((f) => f[key]) ? faces.map((f) => f[key] ?? "").join(join) : null;
}

async function syncSpanish(code: string): Promise<void> {
  await eachPage(`e:${code} lang:es`, async (cards) => {
    await rpc("ingest_es", {
      p_set: code,
      p: cards.filter((c) => c.set === code).map((c) => ({
        collector_number: String(c.collector_number),
        id_es: c.id,
        es_image: c.image_status === "highres_scan" || c.image_status === "lowres",
        name_es: c.printed_name ?? (c.card_faces?.map((f: any) => f.printed_name ?? f.name).join(" // ") || c.name),
        oracle_id: c.oracle_id ?? c.card_faces?.[0]?.oracle_id ?? null,
        released: c.released_at,
        text_es: printed(c, "printed_text", "oracle_text", "\n//\n"),
        type_es: printed(c, "printed_type_line", "type_line", " // "),
      })),
    });
  });
  await rpc("finish_es", { p_set: code });
}

Deno.serve(async (req) => {
  const secret = req.headers.get("x-sync-secret") ?? "";
  if (!secret || !(await rpc("sync_check_secret", { p: secret }))) return new Response("No autorizado", { status: 401 });
  if (!(await rpc("sync_claim"))) return Response.json({ busy: true });

  const start = Date.now();
  requests = 0;
  const done: string[] = [];
  let error: string | null = null;
  try {
    while (Date.now() - start < BUDGET_MS && requests < MAX_REQUESTS) {
      const [job] = await rpc("sync_next");
      if (!job) break;
      try {
        if (job.task === "sets") await syncSets();
        else if (job.task === "cards") await syncCards(job.code);
        else await syncSpanish(job.code);
        done.push(`${job.task}:${job.code ?? ""}`);
      } catch (e) {
        error = `${job.task}:${job.code ?? ""} ${(e as Error).message}`;
        if (e instanceof RateLimited || !job.code) break;
        await rpc("fail_set", { p_set: job.code, p_error: (e as Error).message });
      }
    }
  } catch (e) {
    error = (e as Error).message;
  } finally {
    await rpc("sync_release", { p_error: error });
  }
  return Response.json({ done, requests, error, ms: Date.now() - start });
});
