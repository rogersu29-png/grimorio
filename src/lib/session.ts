import { createClient, type Session } from "@supabase/supabase-js";

// Clave pública: es segura en el navegador porque las reglas de la base de datos limitan cada cuenta a sus datos.
const URL = "https://tqtzesrqrrsszcpwszkg.supabase.co", KEY = "sb_publishable_tygLIQ-U10W2qDlzVxYQmg_R4eDTrhV";
const STORED = "sb-tqtzesrqrrsszcpwszkg-auth-token";

/** Con mala cobertura una petición puede quedarse esperando sin fin. Leer se corta antes que guardar: restaurar una copia grande tarda. */
const limited: typeof fetch = (input, init) => {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), (init?.method ?? "GET") === "GET" ? 12_000 : 70_000);
  if (init?.signal?.aborted) stop.abort(); else init?.signal?.addEventListener("abort", () => stop.abort(), { once: true });
  return fetch(input, { ...init, signal: stop.signal }).finally(() => clearTimeout(t));
};

export const auth = createClient(URL, KEY, { global: { fetch: limited } }).auth;

export interface User { id: string; email: string }
/** La sesión guardada en este dispositivo, valga o no todavía. */
function stored(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(STORED) ?? "null") as Session | null;
    return s?.access_token && s.user?.id ? s : null;
  } catch { return null; }
}
export const storedUser = (): User | null => { const u = stored()?.user; return u ? { id: u.id, email: u.email ?? "" } : null; };

/** Cuánto se espera a renovar una sesión caducada antes de seguir con lo que haya guardado. */
const RENEW_MS = 4000;
/**
 * Tras un fallo, la biblioteca se niega a renovar durante un minuto. Tiene sentido con un servidor caído, pero no al recuperar la cobertura:
 * se olvida ese fallo, como mucho una vez cada cinco segundos. Si la sesión no vale de verdad, el servidor lo dirá y se cerrará.
 */
let forgiven = 0;
function forgive() {
  if (Date.now() - forgiven < 5000) return;
  forgiven = Date.now();
  (auth as unknown as { lastRefreshFailure: unknown }).lastRefreshFailure = null;
}
/**
 * La llave para pedir datos. Si ha caducado y no se puede renovar, se devuelve la vieja: sin red, la petición la contesta la caché.
 * Si la red funciona, el servidor la rechaza, y nunca se pregunta como si no hubiera sesión.
 */
async function token(): Promise<string | null> {
  const s = stored();
  if (!s || (s.expires_at ?? 0) * 1000 > Date.now() + 30_000 || !navigator.onLine) return s?.access_token ?? null;
  forgive();
  const fresh = auth.getSession().then(({ data }) => data.session?.access_token ?? null, () => null);
  return (await Promise.race([fresh, new Promise<null>((r) => setTimeout(r, RENEW_MS, null))])) ?? stored()?.access_token ?? null;
}
export const supabase = createClient(URL, KEY, { accessToken: token, global: { fetch: limited } });
