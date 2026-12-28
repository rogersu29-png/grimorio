import type { Card, Finish, Item, MtgSet } from "./api";
import { CARD_CONDITIONS, CARD_FINISHES, CARD_LANGUAGES } from "./mtg";

const eurFmt = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
const numFmt = new Intl.NumberFormat("es-ES", { useGrouping: true });
export const eur = (v: number | null | undefined) => (v === null || v === undefined ? "—" : eurFmt.format(v));
export const num = (v: number) => numFmt.format(v);
export const shortDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" }) : "sin fecha";

export const label = (list: { code: string; label: string }[], code: string) => list.find((o) => o.code === code)?.label ?? code;
export const finishLabel = (c: string) => label(CARD_FINISHES, c);
export const langLabel = (c: string) => label(CARD_LANGUAGES, c);
export const conditionLabel = (c: string) => label(CARD_CONDITIONS, c);

export function priceFor(card: Card, finish: Finish): number | null {
  if (finish === "foil") return card.eur_foil;
  if (finish === "etched") return card.eur_etched ?? card.eur_foil;
  return card.eur;
}
export const itemValue = (i: Item) => (priceFor(i.card, i.finish) ?? 0) * i.quantity;

export function displayName(card: Card, lang: string): string {
  return lang === "es" && card.name_es ? card.name_es : card.name;
}

export function imageUrl(card: Card, size: "small" | "normal" | "large", lang = "en", face: "front" | "back" = "front"): string | null {
  if (!card.has_image) return null;
  const id = lang === "es" && card.id_es ? card.id_es : card.id;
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

/** Grados de avance de una expansión. «Sellada» es completa. */
export function rankOf(pct: number): string {
  if (pct >= 100) return "Sellada";
  if (pct >= 75) return "Casi sellada";
  if (pct >= 25) return "En estudio";
  return pct > 0 ? "Iniciada" : "Sin abrir";
}

export type SetGroup = "main" | "commander" | "special" | "tokens";
export const SET_GROUPS: { id: SetGroup | "all"; label: string }[] = [
  { id: "main", label: "Principales" },
  { id: "commander", label: "Commander" },
  { id: "special", label: "Especiales y promos" },
  { id: "tokens", label: "Fichas y arte" },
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

export const RARITY_ORDER = ["common", "uncommon", "rare", "mythic", "special", "bonus"];
export const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
