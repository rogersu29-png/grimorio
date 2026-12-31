import { useState } from "react";
import { SquareStack } from "lucide-react";
import { cn } from "../lib/cn";
import { ManaCost } from "./Mana";

const DYE: Record<string, string> = { W: "var(--box-w)", U: "var(--box-u)", B: "var(--box-b)", R: "var(--box-r)", G: "var(--box-g)" };
/** El material de la caja es del color del mazo: liso con uno, a medias con dos, dorado con tres o más y gris si es incoloro. */
const dye = (colors: string[]) => (colors.length === 0 ? "var(--box-c)" : colors.length === 1 ? DYE[colors[0]] : colors.length === 2 ? `linear-gradient(100deg, ${DYE[colors[0]]} 30%, ${DYE[colors[1]]} 70%)` : "var(--box-m)");

/** Una caja de mazo con la ilustración en el frente. Está dibujada aquí entera, sin marcas de nadie. El nombre va fuera, debajo. */
export function DeckBox({ art, artist, colors, stamp, className }: { art: string | null | undefined; artist?: string | null; colors: string[]; /** Lo que va grabado en la tapa: el símbolo de la expansión o el puesto. */ stamp?: React.ReactNode; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <span className={cn("deck-box block", className)} style={{ "--dye": dye(colors) } as React.CSSProperties}>
      <span className="deck-box-floor" aria-hidden="true" />
      <span className="deck-box-top" aria-hidden="true" />
      <span className="deck-box-side" aria-hidden="true" />
      <span className="deck-box-front">
        {art && failed !== art ? <img src={art} alt="" loading="lazy" decoding="async" className="absolute inset-x-0 bottom-0 h-[82%] w-full object-cover object-[50%_30%]" title={artist ? `Ilustración de ${artist}` : undefined} onError={() => setFailed(art)} />
          : <span className="grid size-full place-items-center pt-[20%] text-white/60"><SquareStack size={28} strokeWidth={1.5} aria-hidden="true" /></span>}
        {colors.length > 0 && <span className="deck-box-mana"><ManaCost cost={colors.map((c) => `{${c}}`).join("")} className="flex-nowrap gap-0.5 text-[length:inherit]" /></span>}
      </span>
      <span className="deck-box-lid"><i aria-hidden="true" />{stamp && <span className="deck-box-stamp">{stamp}</span>}</span>
    </span>
  );
}
