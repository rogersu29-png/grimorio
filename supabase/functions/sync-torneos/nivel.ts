// Qué torneos son de nivel y qué mazos se guardan de cada uno. Sin nada de red, para poder probarlo aparte (nivel.test.ts).
export interface Line { Count: number; CardName: string }
export interface Source { Tournament: { Date: string; Name: string; Uri: string; Formats?: string | null }; Decks: { Player: string; Result: string; AnchorUri: string; Mainboard: Line[]; Sideboard: Line[] }[]; Standings?: unknown[] | null }
export type Pair = [string, number];
/** Se sube al cambiar qué se guarda de un torneo: los que se leyeron con un número menor se vuelven a leer solos. */
export const RULES = 2;
export interface Event { file: string; rules: number; name: string; format: string; held: string; url: string; players: number; level: number; decks: { place: number; player: string; url: string; chief: Pair[]; main: Pair[]; side: Pair[] }[] }

export const FORMATS = new Set(["Standard", "Pioneer", "Modern", "Legacy", "Vintage", "Pauper", "Commander", "Duel Commander"]);
const MTGO = /^Tournaments\/mtgo\.com/;
/** Los que por el nombre ya se sabe que no: ligas (no tienen puestos), Challenge de 16 y repescas de MTGO. */
export const worthReading = (file: string) => (MTGO.test(file) ? /\/[a-z-]*(?:challenge-(?:32|64|96|128)|showcase|qualifier|championship|super)[^/]*\.json$/.test(file) : /\.json$/.test(file));
/** Magic Online publica a veces el mismo torneo con dos fechas. El número del final lo identifica, y la fecha buena es la de su carpeta. */
export function unique(files: string[]): string[] {
  const best = new Map<string, string>(), dated = (f: string) => { const p = f.split("/"); return p[p.length - 1].includes(p.slice(2, 5).join("-")); };
  for (const f of files) { const id = MTGO.test(f) ? f.slice(-13) : f, had = best.get(id); if (!had || (dated(f) && !dated(had))) best.set(id, f); }
  return [...best.values()];
}
/** De los años anteriores solo interesan los grandes, y se reconocen por el nombre. */
export const bigByName = (file: string) => /pro-tour|players-tour|world-champ|regional-champ|eternal-weekend|championship|national|grand|cedh|-open-s\d/.test(file) && !/qualifier|rcq|fnm|store-champ|league|trial|weekly/.test(file);

/** 3: mundial, Pro Tour, regionales y torneos enormes. 2: clasificatorios de MTGO y torneos de 64 o más. 1: Challenge de MTGO. 0: no entra. */
export function levelOf(file: string, name: string, players: number): 0 | 1 | 2 | 3 {
  const n = name.toLowerCase();
  // Las repescas de última hora son una eliminatoria corta que se repite cada media hora.
  if (/\blcq\b|last chance/.test(n)) return 0;
  if (MTGO.test(file)) return /showcase|qualifier|championship|super/.test(n) ? 2 : players >= 24 ? 1 : 0;
  if (/world championship \d/.test(n) && !/qualif/.test(n)) return 3;
  if (/\bpro tour\b|players tour finals/.test(n) && !/qualif|ptq/.test(n) && players >= 64) return 3;
  if (/regional championship|eternal weekend|\bnationals?\b/.test(n) && !/qualif|trial|road to/.test(n) && players >= 64) return 3;
  // Los de Commander a cuatro son pequeños aunque repartan miles de euros.
  if (/cedh/.test(n) && players >= 32) return 2;
  return players >= 200 ? 3 : players >= 64 ? 2 : 0;
}
const placeOf = (result: string | null) => { const m = /^(\d+)(?:st|nd|rd|th)\b/i.exec(result ?? ""); return m ? +m[1] : 0; };
const pairs = (l: Line[]): Pair[] => [...l.reduce((m, c) => m.set(c.CardName, (m.get(c.CardName) ?? 0) + c.Count), new Map<string, number>())];

/** Hasta febrero de 2025 la fuente no decía el formato: va en el nombre del archivo, casi siempre al final. */
export const formatOf = (file: string) => { const all = [...file.split("/").pop()!.matchAll(/duel-commander|standard|pioneer|modern|legacy|vintage|pauper|commander/g)], last = all[all.length - 1]?.[0]; return last ? last.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ") : null; };

/** El torneo listo para guardar, o por qué no entra. De los Challenge se guardan los cuatro primeros; de los demás, los ocho. */
export function read(file: string, d: Source): Event | string {
  const t = d.Tournament, players = Math.max(d.Decks?.length ?? 0, d.Standings?.length ?? 0), name = t.Name.replace(/\s+/g, " ").trim();
  const format = t.Formats || formatOf(file), four = !!format?.endsWith("Commander");
  if (!format) return "sin formato";
  if (!FORMATS.has(format)) return `formato ${format}`;
  const level = levelOf(file, name, players);
  if (!level) return `${players} jugadores`;
  const seen = new Set<number>(), decks = d.Decks.map((x) => ({ x, place: placeOf(x.Result) })).filter(({ place }) => place > 0 && place <= (level === 1 ? 4 : 8)).sort((a, b) => a.place - b.place)
    .filter(({ x, place }) => !seen.has(place) && (!four || (x.Sideboard?.length > 0 && x.Sideboard.length <= 2)) && seen.add(place))
    .map(({ x, place }) => {
      const side = pairs(x.Sideboard ?? []);
      // En Commander, el comandante (o los dos) viene como banquillo. Algunas webs pegan un código al nombre del jugador: se quita.
      return { place, player: (x.Player ?? "").replace(/#\S*$/, "").trim(), url: x.AnchorUri, chief: four ? side : [], main: pairs(x.Mainboard ?? []), side: four ? [] : side };
    });
  return decks.length ? { file, rules: RULES, name, format, held: t.Date.slice(0, 10), url: t.Uri, players, level, decks } : "sin puestos";
}
