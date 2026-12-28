export interface CatalogOption {
  code: string;
  label: string;
}

export interface VariantDefinition {
  code: string;
  displayName: string;
  category: "finish" | "treatment" | "promo" | "physical";
  description: string;
  sortOrder: number;
}

export const CARD_CONDITIONS: CatalogOption[] = [
  { code: "NM", label: "Casi nueva (NM)" },
  { code: "EX", label: "Excelente (EX)" },
  { code: "GD", label: "Buena (GD)" },
  { code: "LP", label: "Poco jugada (LP)" },
  { code: "PL", label: "Jugada (PL)" },
  { code: "PO", label: "Pobre (PO)" }
];

export const CARD_FINISHES: CatalogOption[] = [
  { code: "nonfoil", label: "Normal" },
  { code: "foil", label: "Foil" },
  { code: "etched", label: "Foil grabado (Etched)" },
  { code: "other", label: "Otra variante" }
];

export const CARD_COLORS: CatalogOption[] = [
  { code: "W", label: "Blanco" },
  { code: "U", label: "Azul" },
  { code: "B", label: "Negro" },
  { code: "R", label: "Rojo" },
  { code: "G", label: "Verde" },
  { code: "C", label: "Incoloro" },
  { code: "M", label: "Multicolor" }
];

export const CARD_LANGUAGES: CatalogOption[] = [
  { code: "es", label: "Español" },
  { code: "en", label: "Inglés" },
  { code: "de", label: "Alemán" },
  { code: "fr", label: "Francés" },
  { code: "it", label: "Italiano" },
  { code: "pt", label: "Portugués" },
  { code: "ja", label: "Japonés" },
  { code: "ko", label: "Coreano" },
  { code: "zhs", label: "Chino simplificado" },
  { code: "zht", label: "Chino tradicional" },
  { code: "ru", label: "Ruso" },
  { code: "ph", label: "Pirexiano" }
];

export const CARD_RARITIES: CatalogOption[] = [
  { code: "common", label: "Común" },
  { code: "uncommon", label: "Infrecuente" },
  { code: "rare", label: "Rara" },
  { code: "mythic", label: "Mítica" },
  { code: "special", label: "Especial" },
  { code: "bonus", label: "Extra" }
];

export const CURRENCIES: CatalogOption[] = [
  { code: "EUR", label: "Euro (€)" },
  { code: "USD", label: "Dólar ($)" }
];

export const ALBUM_TYPES: CatalogOption[] = [
  { code: "custom", label: "Personalizado" },
  { code: "expansion", label: "Por expansión" },
  { code: "wishlist", label: "Lista de deseos" }
];

export const COVER_THEMES: CatalogOption[] = [
  { code: "obsidian-brass", label: "Obsidiana y oro" },
  { code: "emerald-archive", label: "Archivo esmeralda" },
  { code: "slate-tome", label: "Pizarra y marfil" }
];

export const DEFAULT_CARD_VARIANTS: VariantDefinition[] = [
  { code: "standard", displayName: "Estándar", category: "finish", description: "Impresión regular sin tratamiento adicional.", sortOrder: 1 },
  { code: "foil", displayName: "Foil tradicional", category: "finish", description: "Acabado metalizado estándar.", sortOrder: 2 },
  { code: "etched", displayName: "Foil grabado (Etched)", category: "finish", description: "Textura metálica grabada en el marco.", sortOrder: 3 },
  { code: "textured_foil", displayName: "Textured Foil", category: "finish", description: "Acabado foil con relieve táctil.", sortOrder: 4 },
  { code: "surge_foil", displayName: "Surge Foil", category: "finish", description: "Brillo ondulado especial.", sortOrder: 5 },
  { code: "galaxy_foil", displayName: "Galaxy Foil", category: "finish", description: "Acabado foil con efecto estelar.", sortOrder: 6 },
  { code: "showcase", displayName: "Showcase", category: "treatment", description: "Marco alternativo temático de la expansión.", sortOrder: 10 },
  { code: "borderless", displayName: "Sin borde (Borderless)", category: "treatment", description: "Arte extendido hasta los bordes.", sortOrder: 11 },
  { code: "extended_art", displayName: "Arte extendido", category: "treatment", description: "Ilustración ensanchada lateralmente.", sortOrder: 12 },
  { code: "retro_frame", displayName: "Marco retro", category: "treatment", description: "Diseño clásico previo a 8.ª Edición.", sortOrder: 13 },
  { code: "prerelease_stamped", displayName: "Sello de presentación", category: "promo", description: "Carta promocional con fecha/sello estampado.", sortOrder: 20 },
  { code: "promo_pack", displayName: "Promo Pack", category: "promo", description: "Carta con sello de planeswalker de sobre promocional.", sortOrder: 21 },
  { code: "serialized", displayName: "Seriada", category: "physical", description: "Ejemplar numerado de tirada limitada.", sortOrder: 30 }
];

export const SET_TYPE_LABELS: Record<string, string> = {
  core: "Básica",
  expansion: "Expansión",
  masters: "Masters",
  commander: "Commander",
  draft_innovation: "Draft especial",
  planechase: "Planechase",
  archenemy: "Archenemy",
  box: "Caja especial",
  from_the_vault: "From the Vault",
  promo: "Promocional",
  starter: "Iniciación",
  funny: "Especial/Humor",
  treasure_chest: "Treasure Chest",
  alchemy: "Alchemy",
  duel_deck: "Duel Deck"
};

export const FORMAT_LABELS: Record<string, string> = {
  standard: "Estándar",
  pioneer: "Pioneer",
  modern: "Modern",
  legacy: "Legacy",
  vintage: "Vintage",
  commander: "Commander",
  pauper: "Pauper",
  brawl: "Brawl",
  historic: "Historic"
};

export const LEGALITY_LABELS: Record<string, string> = {
  legal: "Legal",
  not_legal: "No legal",
  banned: "Prohibida",
  restricted: "Restringida"
};

export const RARITY_LABEL_MAP: Record<string, string> = Object.fromEntries(
  CARD_RARITIES.map((item) => [item.code, item.label])
);

export const CONDITION_LABEL_MAP: Record<string, string> = Object.fromEntries(
  CARD_CONDITIONS.map((item) => [item.code, item.label])
);

export const FINISH_LABEL_MAP: Record<string, string> = Object.fromEntries(
  CARD_FINISHES.map((item) => [item.code, item.label])
);

export const LANGUAGE_LABEL_MAP: Record<string, string> = Object.fromEntries(
  CARD_LANGUAGES.map((item) => [item.code, item.label])
);

export const COLOR_LABEL_MAP: Record<string, string> = Object.fromEntries(
  CARD_COLORS.map((item) => [item.code, item.label])
);

export const VARIANT_LABEL_MAP: Record<string, string> = Object.fromEntries(
  DEFAULT_CARD_VARIANTS.map((item) => [item.code, item.displayName])
);

export function parseStringArrayJson(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

export function parseManaSymbols(manaCost: string | null | undefined): string[] {
  if (!manaCost) return [];
  const matches = manaCost.match(/\{([^}]+)\}/g);
  if (!matches) return [];
  return matches.map((token) => token.slice(1, -1));
}

export function formatCents(cents: number | null | undefined, currency = "EUR"): string {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) return "—";
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(cents / 100);
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "numeric" });
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}
