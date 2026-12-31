import { useState } from "react";
import { SquareStack } from "lucide-react";
import { num } from "../lib/cards";
import { cn } from "../lib/cn";
import { ManaCost } from "./Mana";
import { Progress } from "./ui/display";

const LEATHER: Record<string, string> = { W: "#5e4524", U: "#20365a", B: "#26222d", R: "#541f21", G: "#20402d" };
const LIGHT: Record<string, string> = { W: "#efe2b4", U: "#3f97ea", B: "#9563d8", R: "#e9502f", G: "#35b069" };
/** El cuero es del primer color del mazo; marrón con tres o más y gris si es incoloro. */
const leather = (colors: string[]) => (!colors.length ? "#363d49" : colors.length > 2 ? "#462c1b" : LEATHER[colors[0]]);

/** Una caja de mazo de cuero con la ilustración en el frente. Está dibujada aquí entera, sin marcas de nadie (scripts/caja.mjs). El nombre va fuera, debajo. */
export function DeckBox({ art, artist, colors, stamp, className }: { art: string | null | undefined; artist?: string | null; colors: string[]; /** Lo que va grabado en la tapa: el símbolo de la expansión. */ stamp?: React.ReactNode; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <span className={cn("deck-box", className)} style={{ "--dye": leather(colors) } as React.CSSProperties}>
      {art && failed !== art ? <img src={art} alt="" loading="lazy" decoding="async" title={artist ? `Ilustración de ${artist}` : undefined} onError={() => setFailed(art)} />
        : <span className="deck-box-blank" aria-hidden="true"><SquareStack size={24} strokeWidth={1.5} /></span>}
      {stamp && <span className="deck-box-stamp">{stamp}</span>}
    </span>
  );
}

/** Un mazo en una rejilla: su caja, con la luz de sus colores detrás, el maná arriba y debajo lo que se cuente de él. */
export function DeckTile({ href, className, place, colors, children, ...box }: { href: string; className?: string; /** El puesto, en los de torneo. */ place?: React.ReactNode; children: React.ReactNode } & Omit<React.ComponentProps<typeof DeckBox>, "className">) {
  const [a, b = a] = colors.length > 2 || !colors.length ? [colors.length ? "#e3b64a" : "#aeb8c8"] : colors.map((c) => LIGHT[c]);
  return (
    <a href={href} className={cn("deck-tile group flex min-w-0 flex-col rounded-2xl px-3 pt-3 pb-3 outline-offset-2", className)} style={{ "--a": a, "--b": b } as React.CSSProperties}>
      <span className="flex min-h-5 items-center justify-between gap-2">{place ?? <span />}{colors.length > 0 && <ManaCost cost={colors.map((c) => `{${c}}`).join("")} className="deck-mana flex-nowrap gap-0.5 text-[.9375rem]" />}</span>
      <DeckBox colors={colors} {...box} className="mx-auto mt-1 w-full max-w-56" />
      {children}
    </a>
  );
}

/** Cuánto se tiene de un mazo y cuánto falta, al pie de su tarjeta. */
export function Have({ own, need, label, left }: { own: number; need: number; label: string; /** Lo que cuesta el resto, ya escrito. */ left?: string }) {
  const all = own >= need;
  return (
    <span className="have mt-3 flex flex-col gap-1.5 border-t border-(--line) pt-2 text-xs leading-4">
      <span className={cn("flex flex-wrap justify-between gap-x-2", all && "text-(--title-soft)")}>{all ? "Lo tienes entero" : <><span>{num(own)} de {num(need)}</span>{left && <span>faltan {left}</span>}</>}</span>
      <Progress pct={(own / Math.max(1, need)) * 100} label={label} />
    </span>
  );
}
