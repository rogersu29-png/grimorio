/** Lo que el escáner necesita guardar en el dispositivo la primera vez. */
export interface PackFile { name: string; bytes: number; hash: string }
export interface Manifest { cards: number; files: PackFile[] }
/** La lista cambia de nombre cuando cambian los modelos: una versión de la app abierta desde antes no se encuentra con archivos que no entiende. */
const BASE = new URL("escaner/", document.baseURI).href, CACHE = "escaner", LIST = `${BASE}lista.json`;
const urlOf = (f: PackFile) => `${BASE}${f.name}?v=${f.hash}`;

/** El índice de lo que hay publicado. Sin conexión, el último que se guardó. */
export async function readManifest(): Promise<Manifest> {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(LIST, { cache: "no-store" });
    if (res.ok) { await cache.put(LIST, res.clone()); return await res.json() as Manifest; }
    if (res.status !== 404) throw new Error(`Respuesta ${res.status}`);
  } catch (e) {
    const old = await cache.match(LIST);
    if (old) return await old.json() as Manifest;
    throw e;
  }
  throw new Error("El escáner todavía no está preparado en este sitio.");
}

/** Qué falta por descargar. */
export async function missingFiles(m: Manifest): Promise<PackFile[]> {
  const cache = await caches.open(CACHE), have = new Set((await cache.keys()).map((r) => r.url));
  return m.files.filter((f) => !have.has(urlOf(f)));
}

/** Descarga lo que falta y borra las versiones antiguas. Si se corta, lo ya descargado vale para la próxima vez. */
export async function download(m: Manifest, files: PackFile[], onBytes: (n: number) => void, signal: AbortSignal) {
  const cache = await caches.open(CACHE);
  let done = 0;
  for (const f of files) {
    const res = await fetch(urlOf(f), { signal });
    if (!res.ok || !res.body) throw new Error("No se ha podido descargar. Inténtalo de nuevo.");
    const parts: BlobPart[] = [], reader = res.body.getReader();
    for (;;) {
      const { done: end, value } = await reader.read();
      if (end) break;
      parts.push(value as BlobPart);
      onBytes((done += value.length));
    }
    const blob = new Blob(parts);
    if (blob.size !== f.bytes) throw new Error("La descarga ha llegado incompleta. Inténtalo de nuevo.");
    await cache.put(urlOf(f), new Response(blob));
  }
  const keep = new Set(m.files.map(urlOf));
  for (const r of await cache.keys()) if (r.url !== LIST && !keep.has(r.url)) await cache.delete(r);
}

export async function loadFiles(m: Manifest): Promise<Record<string, ArrayBuffer>> {
  const cache = await caches.open(CACHE), out: Record<string, ArrayBuffer> = {};
  for (const f of m.files) {
    const res = await cache.match(urlOf(f));
    if (!res) throw new Error("Faltan archivos del escáner. Vuelve a descargarlo.");
    out[f.name] = await res.arrayBuffer();
  }
  return out;
}


let spanish: Promise<Set<string>> | null = null;
/** Expansiones que se imprimieron en español. Si no se sabe, vacío, y entonces no se descarta ninguna. */
export const spanishSets = () => (spanish ??= (async () => {
  const cache = await caches.open(CACHE), key = (await cache.keys()).find((r) => r.url.includes("ediciones-es.json")), res = key && await cache.match(key);
  return new Set(res ? await res.json() as string[] : []);
})().catch(() => new Set<string>()));
