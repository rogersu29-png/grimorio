import type { Card } from "./api";
import { normalize } from "./cards";

/** Con menos letras, lo que va por dentro de una palabra no cuenta. */
export const FEW_LETTERS = 3;
/** Con una o dos letras, o tres sin signos, el servidor da solo las cartas más jugadas que empiezan así. */
export const isShort = (text: string) => { const t = normalize(text); return t.length < FEW_LETTERS || /^[a-z0-9]{3}$/.test(t); };
/** Si ninguna carta empieza por esas tres letras, el servidor manda todas las que las llevan dentro. */
export const isPartial = (text: string, cards: Card[]) => isShort(text) && (normalize(text).length < FEW_LETTERS || cards.some((c) => { const f = fit(c, normalize(text)); return f >= 0 && f < 3; }));

const seen = new WeakMap<Card, string[]>();
const namesOf = (c: Card) => {
  let n = seen.get(c);
  if (!n) seen.set(c, (n = [c.name, c.name_es ?? ""].filter(Boolean).flatMap((x) => [normalize(x), ...x.split(" // ").slice(1).map(normalize)])));
  return n;
};
/** Cómo encaja una carta con lo escrito: 0 se llama así, 1 empieza así, 2 lo hace alguna de sus palabras, 3 lo lleva dentro (desde tres letras), -1 no encaja. */
export function fit(c: Card, word: string): number {
  let best = -1;
  if (!word) return best;
  for (const n of namesOf(c)) {
    const at = n.indexOf(word);
    if (at < 0) continue;
    const f = at === 0 ? (n.length === word.length || n.startsWith(`${word} // `) ? 0 : 1) : n.includes(` ${word}`) ? 2 : word.length >= FEW_LETTERS ? 3 : -1;
    if (f >= 0 && (best < 0 || f < best)) best = f;
    if (best === 0) break;
  }
  return best;
}
/** Busca entre las cartas que ya están en el dispositivo: al momento y sin conexión. Primero las que mejor encajan. */
export function findHere<T extends Card>(cards: Iterable<T>, text: string): T[] {
  const word = normalize(text), groups: T[][] = [[], [], [], []];
  if (word) for (const c of cards) { const f = fit(c, word); if (f >= 0) groups[f].push(c); }
  return groups.flat();
}
