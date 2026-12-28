import { parseManaSymbols } from "../../lib/mtg";

interface ManaPipsProps {
  manaCost: string | null | undefined;
}

export function ManaPips({ manaCost }: ManaPipsProps) {
  const symbols = parseManaSymbols(manaCost);
  if (symbols.length === 0) return null;
  return (
    <span className="mana-pips" aria-label={`Coste de maná: ${manaCost}`}>
      {symbols.map((sym, idx) => {
        const cls = ["W", "U", "B", "R", "G"].includes(sym) ? sym : "";
        return (
          <span key={`${sym}-${idx}`} className={`mana-pip ${cls}`}>
            {sym}
          </span>
        );
      })}
    </span>
  );
}
