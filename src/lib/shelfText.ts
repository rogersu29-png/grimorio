// Cómo se llaman en la app los mazos del catálogo, sus tipos y los torneos. Solo texto: se prueba sin navegador (pruebas/catalogo.test.ts).

const first = (s: string) => s.split(" // ")[0];
/** Un mazo de torneo no trae nombre: se le llama por su comandante o por las dos cartas que más lo distinguen. */
export const signature = (d: { lead: { name: string; es: string | null } | null; mate: { name: string; es: string | null } | null }, lang: string) => {
  const say = (c: { name: string; es: string | null }) => first((lang === "es" && c.es) || c.name);
  if (!d.lead) return "Mazo sin nombre";
  const [a, b] = [say(d.lead), d.mate && say(d.mate)];
  return b ? `${a} ${/^h?[ií](?![aeoáéó])/i.test(b) ? "e" : "y"} ${b}` : a;
};

/** Los tipos de MTGJSON, en español y en grupos. */
const TYPES: Record<string, [ShopGroup, string]> = {
  "Commander Deck": ["commander", "Commander"], "Brawl Deck": ["commander", "Brawl"],
  "Challenger Deck": ["compete", "Challenger"], "Pioneer Challenger Deck": ["compete", "Challenger de Pioneer"], "Event Deck": ["compete", "Mazo de evento"], "Modern Event Deck": ["compete", "Mazo de evento de Modern"],
  "World Championship Deck": ["compete", "Campeonato mundial"], "Pro Tour Deck": ["compete", "Pro Tour"], "Challenge Deck": ["compete", "Mazo de desafío"],
  "Theme Deck": ["start", "Mazo temático"], "Intro Pack": ["start", "Paquete de introducción"], "Planeswalker Deck": ["start", "Mazo de Planeswalker"], "Starter Deck": ["start", "Mazo de inicio"], "Starter Kit": ["start", "Kit de inicio"],
  "Welcome Deck": ["start", "Mazo de bienvenida"], "Sample Deck": ["start", "Mazo de muestra"], "Game Night Deck": ["start", "Game Night"], "Clash Pack": ["start", "Clash Pack"], "Spellslinger Starter Kit": ["start", "Kit de inicio"],
  "Enhanced Deck": ["start", "Mazo mejorado"], "Advanced Deck": ["start", "Mazo avanzado"], "Demo Deck": ["start", "Mazo de demostración"],
  "Duel Deck": ["duel", "Duel Deck"], "Guild Kit": ["duel", "Kit de gremio"], "Premium Deck": ["duel", "Edición premium"], "Duel Of The Planeswalkers Deck": ["duel", "Duels of the Planeswalkers"], "Planechase Deck": ["duel", "Planechase"], "Archenemy Deck": ["duel", "Archenemy"], "Dandan Deck": ["duel", "Dandân"],
  "Jumpstart": ["half", "Jumpstart"], "Halfdeck": ["half", "Medio mazo"], "Booster Battle Pack Packet": ["half", "Medio mazo"],
  "Arena Starter Deck": ["digital", "Arena"], "Arena Starter Kit": ["digital", "Arena"], "Arena Promotional Deck": ["digital", "Arena"], "Historic Brawl Precon Deck": ["digital", "Arena, Brawl"], "MTGO Theme Deck": ["digital", "Magic Online"], "MTGO Commander Deck": ["digital", "Magic Online"], "MTGO Duel Deck": ["digital", "Magic Online"], "Shandalar Enemy Deck": ["digital", "Shandalar, 1997"]
};
export type ShopGroup = "commander" | "start" | "compete" | "duel" | "half" | "digital" | "other";
export const SHOP_GROUPS: { id: ShopGroup | "all"; label: string }[] = [
  { id: "all", label: "Todos" }, { id: "commander", label: "Commander" }, { id: "start", label: "Para empezar" }, { id: "compete", label: "De competición" }, { id: "duel", label: "Duelos y series" }, { id: "half", label: "Jumpstart" }, { id: "digital", label: "Solo digitales" }, { id: "other", label: "Otros" }
];
export const groupOfType = (type: string): ShopGroup => TYPES[type]?.[0] ?? (/commander/i.test(type) ? "commander" : /arena|mtgo/i.test(type) ? "digital" : "other");
export const typeLabel = (type: string) => TYPES[type]?.[1] ?? type;

/** El nombre de un torneo sin la hora, la ronda ni el patrocinador, que solo interesan a quien va. */
export function eventName(name: string): string {
  const out = name
    .replace(/\s*\([^)]*(?:online registration|final regional|invitation\))[^)]*\)?/gi, "")
    .replace(/\s*\[[^\]]*time[^\]]*\]/gi, "")
    .replace(/\s*[-–]?\s*presented by [^-–]+/gi, " ")
    .replace(/\s*[-–]\s*(?:mon|tues|wednes|thurs|fri|satur|sun)day\b(?:\s*[-–]\s*\d{1,2}:\d\d\s*[ap]m)?/gi, "")
    .replace(/\b(?:sat|sun|fri|sa)\.?\s+\d{1,2}(?::\d\d)?\s*(?:[ap]m)?\s*[-–]?\s*/gi, "")
    .replace(/\s*[-–]\s*season \d+(?:\s*[-–]\s*round \d+)?/gi, "")
    .replace(/\s*[-–]\s*(?:january|february|march|april|may|june|july|august|september|october|november|december) \d+(?:[-–]\d+)?,? \d{4}/gi, "")
    // El mismo nombre en chino y en inglés: basta uno.
    .replace(/^[\u3000-\u9fff\uff00-\uffef：\d]+\s*\/?\s*(?=[A-Z])/, "")
    .replace(/\s+-(?=\S)/g, " - ").replace(/\s{2,}/g, " ").replace(/^[\s–|-]+|[\s–|-]+$/g, "");
  // Los que vienen a gritos, en minúsculas. Las siglas (de hasta tres letras) se quedan.
  const calm = out === out.toUpperCase() ? out.replace(/\p{L}+/gu, (w) => (w.length > 3 || /[^A-Z]/.test(w) ? w[0] + w.slice(1).toLowerCase() : w)) : out;
  return calm.length > 3 ? calm : name;
}
