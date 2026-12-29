export interface CatalogOption {
  code: string;
  label: string;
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

const CARD_RARITIES: CatalogOption[] = [
  { code: "common", label: "Común" },
  { code: "uncommon", label: "Infrecuente" },
  { code: "rare", label: "Rara" },
  { code: "mythic", label: "Mítica" },
  { code: "special", label: "Especial" },
  { code: "bonus", label: "Extra" }
];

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
