import type { Card, Finish, Item, MtgSet, PriceRef } from "./api";
import { tokenName } from "./cardTypes";
import { CARD_CONDITIONS, CARD_FINISHES, CARD_LANGUAGES } from "./mtg";

const eurFmt = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", useGrouping: true });
const numFmt = new Intl.NumberFormat("es-ES", { useGrouping: true });
export const eur = (v: number | null | undefined) => (v === null || v === undefined ? "—" : eurFmt.format(v));
const eurWhole = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0, useGrouping: true });
/** Para sitios estrechos: desde 10.000 €, sin céntimos. */
export const eurShort = (v: number) => (v >= 10_000 ? eurWhole : eurFmt).format(v);
export const num = (v: number) => numFmt.format(v);
export const plural = (n: number, one: string, many: string) => `${num(n)} ${n === 1 ? one : many}`;
/** Nunca dice 100 % si falta alguna. */
export const percent = (n: number, total: number) => (total ? `${n >= total ? 100 : Math.min(99, Math.round((n / total) * 100))} %` : "0 %");
export const shortDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" }) : "sin fecha";

export const dateTime = (iso: string) => new Date(iso).toLocaleString("es-ES", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

/** Con más de dos días sin lectura, los precios se señalan como atrasados. */
export const pricesLate = (day: string | null | undefined) => !!day && Date.now() - Date.parse(day) > 3 * 864e5;

const label = (list: { code: string; label: string }[], code: string) => list.find((o) => o.code === code)?.label ?? code;
export const finishLabel = (c: string) => label(CARD_FINISHES, c);
export const langLabel = (c: string) => label(CARD_LANGUAGES, c);
export const conditionLabel = (c: string) => label(CARD_CONDITIONS, c);

export function priceFor(card: Card, finish: Finish): number | null {
  if (finish === "foil") return card.eur_foil;
  if (finish === "etched") return card.eur_etched ?? card.eur_foil;
  return card.eur;
}
/** Desde cuándo Cardmarket no da precio de este acabado. Si hay fecha, el que se enseña es el último conocido. */
export const missingSince = (card: Card, finish: Finish) => (priceFor(card, finish) === null ? null : finish === "nonfoil" ? card.eur_missing : card.foil_missing);
export const itemValue = (i: Item) => (priceFor(i.card, i.finish) ?? 0) * i.quantity;

/** Las cartas repetidas y lo que valen. De cada una se guarda la copia que más vale: las demás son las de sobra. */
export function sparesOf(items: Item[]): { cards: number; copies: number; value: number; spare: number; spareValue: number } {
  const m = new Map<string, Item[]>(), out = { cards: 0, copies: 0, value: 0, spare: 0, spareValue: 0 };
  for (const i of items) m.set(i.card_id, [...(m.get(i.card_id) ?? []), i]);
  for (const lines of m.values()) {
    const n = copiesOf(lines);
    if (n < 2) continue;
    const all = lines.reduce((v, i) => v + itemValue(i), 0), best = Math.max(...lines.map((i) => priceFor(i.card, i.finish) ?? 0));
    out.cards++; out.copies += n; out.value += all; out.spare += n - 1; out.spareValue += all - best;
  }
  return out;
}

export interface Variation { now: number; prev: number; since: string }
const STALE_DAYS = 3;

/** Cambio frente al precio anterior guardado. Sin dos precios comparables o recientes, no hay porcentaje. */
export function variation(card: Card, finish: Finish, ref: PriceRef | undefined): Variation | null {
  if (!ref || Date.now() - Date.parse(ref.day) > (STALE_DAYS + 1) * 864e5) return null;
  const now = priceFor(card, finish);
  const prev = finish === "nonfoil" ? ref.prev_eur : finish === "etched" && card.eur_etched !== null ? ref.prev_eur_etched : ref.prev_eur_foil;
  return now === null || !prev ? null : { now, prev, since: ref.prev_day };
}

/** Cambio de un grupo de copias. Compara las mismas cartas en los dos momentos, así que añadir cartas no cuenta como subida. */
export function totalVariation(items: Item[], refs: Map<string, PriceRef>): Variation | null {
  let now = 0, prev = 0, since = "";
  for (const i of items) {
    const v = variation(i.card, i.finish, refs.get(i.card_id));
    if (!v) continue;
    now += v.now * i.quantity;
    prev += v.prev * i.quantity;
    if (!since || v.since < since) since = v.since;
  }
  return prev > 0 ? { now, prev, since } : null;
}

export function displayName(card: Card, lang: string): string {
  return lang === "es" ? card.name_es ?? tokenName(card) ?? card.name : card.name;
}
/** Todos los nombres por los que se puede buscar. */
export const cardText = (card: Card) => `${card.name} ${card.name_es ?? tokenName(card) ?? ""}`;

export function imageUrl(card: Card, size: "small" | "normal" | "large", lang = "en", face: "front" | "back" = "front"): string | null {
  if (!card.has_image) return null;
  const id = lang === "es" && card.id_es && card.es_image !== false ? card.id_es : card.image_id ?? card.id;
  return `https://cards.scryfall.io/${size}/${face}/${id[0]}/${id[1]}/${id}.jpg`;
}

export const coverUrl = (s: MtgSet) =>
  s.cover_id ? `https://cards.scryfall.io/art_crop/front/${s.cover_id[0]}/${s.cover_id[1]}/${s.cover_id}.jpg` : null;

/** Con qué acabado e idioma se añade una carta al pulsar «+». */
export function defaults(card: Card, lang: string): { finish: Finish; language: string } {
  return {
    finish: card.finishes.includes("nonfoil") ? "nonfoil" : card.finishes[0] ?? "nonfoil",
    language: lang === "es" && card.id_es ? "es" : card.lang
  };
}

export interface SetProgress { owned: number; ownedBase: number; copies: number; value: number; ownedMin: number; ownedMinBase: number }

export function progressBySet(items: Item[]): Map<string, SetProgress> {
  const out = new Map<string, SetProgress>();
  const seen = new Set<string>();
  for (const i of items) {
    const p = out.get(i.card.set_code) ?? { owned: 0, ownedBase: 0, copies: 0, value: 0, ownedMin: 0, ownedMinBase: 0 };
    p.copies += i.quantity;
    p.value += itemValue(i);
    if (!seen.has(i.card_id) && !i.card.retired) {
      seen.add(i.card_id);
      p.owned += 1;
      p.ownedMin += i.card.eur_min ?? 0;
      if (i.card.is_base) {
        p.ownedBase += 1;
        p.ownedMinBase += i.card.eur_min ?? 0;
      }
    }
    out.set(i.card.set_code, p);
  }
  return out;
}

export const copiesOf = (items: Item[] | undefined) => (items ?? []).reduce((n, i) => n + i.quantity, 0);

export type SetGroup = "main" | "commander" | "special" | "tokens";
export const SET_GROUPS: { id: SetGroup | "all"; label: string }[] = [
  { id: "main", label: "Principales" },
  { id: "commander", label: "Commander" },
  { id: "special", label: "Especiales" },
  { id: "tokens", label: "Fichas" },
  { id: "all", label: "Todas" }
];
const MAIN = new Set(["core", "expansion", "masters", "draft_innovation", "eternal", "starter", "funny"]);
const COMMANDER = new Set(["commander", "duel_deck", "planechase", "archenemy", "premium_deck", "arsenal"]);
const TOKENS = new Set(["token", "memorabilia", "minigame", "vanguard"]);
export function groupOf(s: MtgSet): SetGroup {
  if (MAIN.has(s.set_type)) return "main";
  if (COMMANDER.has(s.set_type)) return "commander";
  return TOKENS.has(s.set_type) ? "tokens" : "special";
}

/** Vacío significa «cualquiera». «C» son las incoloras. */
export function matchesPicks(card: Card, colors: string[], rarities: string[]): boolean {
  const color = colors.length === 0 || (card.colors.length === 0 ? colors.includes("C") : card.colors.some((c) => colors.includes(c)));
  return color && (rarities.length === 0 || rarities.includes(card.rarity));
}

const RARITY_COLOR: Record<string, string> = { mythic: "var(--mythic)", rare: "var(--rare)", uncommon: "var(--uncommon)" };
export const rarityColor = (r: string) => RARITY_COLOR[r] ?? "var(--common)";
export const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
