import type { Card, Finish, Quote } from "./api";
import { priceFor } from "./cards";

/** La oferta más barata y la media de 30 días de un acabado, en euros. */
export const quoteFor = (q: Quote | null | undefined, finish: Finish) => {
  const eur = (v: number | null | undefined) => (v === null || v === undefined ? null : v / 100);
  return finish === "nonfoil" ? { low: eur(q?.low), avg: eur(q?.avg30) } : { low: eur(q?.low_foil), avg: eur(q?.avg30_foil) };
};

/** Con pocas ventas, la tendencia se queda atrás: si hasta la oferta más barata la supera con mucho, no es de fiar. */
export const doubtful = (trend: number | null, low: number | null) => trend !== null && low !== null && low >= 2 && low > trend * 1.5;

/** El acabado pedido o, si la carta no lo tiene, el primero que exista. */
export const finishIn = (c: Card, finish: Finish): Finish => (c.finishes.includes(finish) ? finish : c.finishes[0] ?? "nonfoil");

export const byTrend = (finish: Finish) => (a: Card, b: Card) => {
  const x = priceFor(a, finishIn(a, finish)), y = priceFor(b, finishIn(b, finish));
  return x === null || y === null ? Number(x === null) - Number(y === null) : x - y;
};

export function marketUrl(card: Card, finish: Finish): string {
  if (!card.cardmarket_id) return `https://www.cardmarket.com/es/Magic/Products/Search?searchString=${encodeURIComponent(card.name)}`;
  // El filtro de foil solo sirve cuando la carta existe también en normal.
  return `https://www.cardmarket.com/es/Magic/Products?idProduct=${card.cardmarket_id}${finish === "foil" && card.finishes.includes("nonfoil") ? "&isFoil=Y" : ""}`;
}

/** «12,50», «12.5» o «12,50 €». Devuelve null si no es un precio válido. */
export function parsePrice(text: string): number | null {
  const t = text.replace(/[€\s]/g, "").replace(/\.(?=\d{3}(?:\D|$))/g, "").replace(",", ".");
  const n = /^\d+(?:\.\d{1,2})?$/.test(t) ? Number(t) : NaN;
  return n >= 0.01 && n <= 999999 ? n : null;
}
