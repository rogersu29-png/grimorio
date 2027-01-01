// La caja se guarda en el dispositivo: en una tienda se va y se viene de otras apps, y el móvil cierra las que ocupan mucha memoria.
import type { BoxCard } from "./boxReader";
import type { Shot } from "./list";

export interface Box { cards: BoxCard[]; shots: Shot[] }
const PLACE = "grimorio-caja", LIST = "/caja/lista";
/** Pasado un día desde la última foto, es otra búsqueda y se empieza de cero. */
const DAY = 24 * 3600e3;
const photoOf = (id: string) => `/caja/foto/${id}`;
let last: Promise<unknown> = Promise.resolve();
/** Uno detrás de otro: si no, un guardado antiguo podría llegar después de uno nuevo. */
const inTurn = <T>(f: () => Promise<T>) => { const r = last.then(f, f); last = r.catch(() => undefined); return r; };

export const keepBox = (user: string, { cards, shots }: Box) => inTurn(async () => {
  if (!cards.length && !shots.length) { await caches.delete(PLACE); return; }
  const place = await caches.open(PLACE), have = new Set((await place.keys()).map((r) => new URL(r.url).pathname));
  for (const s of shots) if (!have.has(photoOf(s.id))) await place.put(photoOf(s.id), new Response(await (await fetch(s.url)).blob()));
  for (const p of have) if (p.startsWith("/caja/foto/") && !shots.some((s) => photoOf(s.id) === p)) await place.delete(p);
  await place.put(LIST, new Response(JSON.stringify({ user, at: Date.now(), cards, shots })));
});
export const openBox = (user: string) => inTurn(async (): Promise<Box | null> => {
  const place = await caches.open(PLACE), res = await place.match(LIST);
  if (!res) return null;
  const saved = await res.json() as Box & { user: string; at: number };
  if (saved.user !== user || Date.now() - saved.at > DAY) { await caches.delete(PLACE); return null; }
  const shots: Shot[] = [];
  for (const s of saved.shots) { const photo = await place.match(photoOf(s.id)); if (photo) shots.push({ ...s, url: URL.createObjectURL(await photo.blob()) }); }
  return { cards: saved.cards, shots };
});
export const dropBox = () => inTurn(() => caches.delete(PLACE));
