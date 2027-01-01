// En qué idioma está una carta, por la línea del tipo: «Criatura» o «Creature». Sirve para las antiguas, que no llevan el idioma impreso abajo y de las que no hay imágenes en español.
const PAIRS: [es: string, en: string][] = [
  ["CRIATURA", "CREATURE"], ["CONJURO", "SORCERY"], ["INSTANTANEO", "INSTANT"], ["ENCANTAMIENTO", "ENCHANTMENT"], ["ENCANTAR", "ENCHANT"], ["INTERRUPCION", "INTERRUPT"],
  ["INVOCAR", "SUMMON"], ["ARTEFACTO", "ARTIFACT"], ["TIERRA", "LAND"], ["LEGENDARIA", "LEGENDARY"]
];
/** La ele minúscula suele ser una i mayúscula mal leída. */
const letters = (s: string) => s.normalize("NFD").replace(/[l1|]/g, "I").replace(/0/g, "O").toUpperCase().replace(/[^A-Z]/g, "");
/** Cuántas letras hay que cambiar, como poco, para encontrar la palabra dentro del texto. */
function away(word: string, text: string): number {
  let row = Array.from({ length: word.length + 1 }, (_, i) => i), best = word.length;
  for (const c of text) {
    const now = [0];
    for (let i = 1; i <= word.length; i++) now[i] = Math.min(row[i - 1] + (word[i - 1] === c ? 0 : 1), row[i] + 1, now[i - 1] + 1);
    row = now;
    best = Math.min(best, row[word.length]);
  }
  return best;
}
/** null: no se lee ninguna palabra que lo diga. */
export function tongue(lines: string[]): "es" | "en" | null {
  let es = 0, en = 0;
  for (const line of lines.map(letters)) for (const [a, b] of PAIRS) {
    const x = away(a, line) / a.length, y = away(b, line) / b.length;
    // «Instantáneo» lleva dentro «Instant».
    if (x <= 0.2 && a.length > b.length + 2) { es += 1 - x; continue; }
    // Una letra de cada cinco puede estar mal leída, pero entre los dos idiomas tiene que haber diferencia.
    if (Math.min(x, y) > 0.2 || Math.abs(x - y) < 0.1) continue;
    if (x < y) es += 1 - x; else en += 1 - y;
  }
  return es === en ? null : es > en ? "es" : "en";
}
