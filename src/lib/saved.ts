/**
 * Lo último que se vio de la colección, los mazos y el seguimiento, guardado en el dispositivo por cuenta.
 * La app se abre con esto al momento y lo renueva por detrás: así funciona sin conexión y con mala cobertura.
 */
const CACHE = "guardado", VERSION = 1;
export interface Saved<T> { at: string; data: T }
const place = (user: string, key: string) => new URL(`guardado/${user}/${key}`, document.baseURI).href;

export async function readSaved<T>(user: string, key: string): Promise<Saved<T> | null> {
  try {
    const r = await (await caches.open(CACHE)).match(place(user, key)), s = r && ((await r.json()) as Saved<T> & { v: number });
    return s && s.v === VERSION ? s : null;
  } catch { return null; }
}
export async function save(user: string, key: string, data: unknown) {
  // Sin sitio o en una ventana privada, la app sigue igual: solo pierde lo guardado.
  try { await (await caches.open(CACHE)).put(place(user, key), new Response(JSON.stringify({ v: VERSION, at: new Date().toISOString(), data }))); } catch { /* */ }
}
/** Al cerrar sesión no queda nada de la cuenta en el dispositivo. */
export const forget = () => Promise.all([CACHE, "datos"].map((c) => caches.delete(c))).catch(() => undefined);
