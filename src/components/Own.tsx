import { Eye, EyeOff } from "lucide-react";
import { eur } from "../lib/cards";
import { cn } from "../lib/cn";
import { useStore } from "../lib/store";
import { money } from "./Change";
import { Button } from "./ui/button";

const DOTS = "•••• €";
const Covered = () => <><span aria-hidden="true">{DOTS}</span><span className="sr-only">importe oculto</span></>;

/** Los importes de lo que es del usuario: con el ojo cerrado se tapan. Los precios de mercado se escriben con «eur» y se ven siempre. */
export function useOwn() {
  const hidden = useStore().prefs.hideAmounts;
  return {
    hidden,
    eur: (v: number | null | undefined): React.ReactNode => (hidden ? <Covered /> : eur(v)),
    money: (v: number): React.ReactNode => (hidden ? <Covered /> : money(v)),
    /** Para etiquetas de lectores de pantalla. */
    say: (v: number) => (hidden ? "oculto" : eur(v)),
    /** Tapa los importes que ya van dentro de un texto. */
    cover: (text: string) => (hidden ? text.replace(/[+−-]?\d[\d.]*(?:,\d+)?\s€/g, DOTS) : text)
  };
}

/** El ojo que va junto al total. */
export function EyeButton({ className, size = 18 }: { className?: string; size?: number }) {
  const { prefs, setPrefs } = useStore(), Icon = prefs.hideAmounts ? EyeOff : Eye;
  return (
    <Button variant="ghost" size="icon" className={cn("eye shrink-0 text-muted-foreground hover:text-foreground", className)} aria-label={prefs.hideAmounts ? "Mostrar importes" : "Ocultar importes"} onClick={() => setPrefs({ hideAmounts: !prefs.hideAmounts })}>
      <Icon size={size} strokeWidth={1.75} />
    </Button>
  );
}
