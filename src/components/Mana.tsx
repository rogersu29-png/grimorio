import { useState } from "react";
import { cn } from "../lib/cn";
import { displayName } from "../lib/cards";
import type { Card } from "../lib/api";
import { useStore } from "../lib/store";

// Todos los símbolos de Magic de la app salen de aquí. Son los oficiales, servidos por Scryfall como las imágenes de las cartas.
const FILES: Record<string, string> = { "½": "HALF", "∞": "INFINITY" };
const symbolUrl = (code: string) => `https://svgs.scryfall.io/card-symbols/${encodeURIComponent(FILES[code] ?? code.replaceAll("/", ""))}.svg`;

const NAMES: Record<string, string> = {
  W: "maná blanco", U: "maná azul", B: "maná negro", R: "maná rojo", G: "maná verde", C: "maná incoloro", S: "maná nevado", P: "huella", H: "un maná de color o 2 vidas", D: "tierra por jugar",
  T: "girar", Q: "enderezar", E: "energía", X: "X de maná", Y: "Y de maná", Z: "Z de maná", CHAOS: "caos", PW: "planeswalker", TK: "ticket", A: "bellota", HW: "medio maná blanco", HR: "medio maná rojo", L: "maná de una fuente legendaria"
};
export function symbolName(code: string): string {
  const parts = code.split("/");
  if (parts.length > 1) return parts.map((p) => (p === "P" ? "2 vidas" : symbolName(p))).join(" o ");
  return NAMES[code] ?? (/^[\d½∞]+$/.test(code) ? `${code} de maná genérico` : code);
}

// Vienen en negro y sin fondo: en las paletas oscuras se aclaran.
const INK = new Set(["P", "PW", "CHAOS", "TK", "L", "D", "H"]);

/** Un símbolo del tamaño del texto que lo rodea. Sin conexión y sin guardar, muestra su código. */
export function Symbol({ code: raw, className }: { code: string; className?: string }) {
  const code = raw.toUpperCase(), name = symbolName(code);
  const [failed, setFailed] = useState(false);
  if (failed) return <span role="img" aria-label={name} title={name} className={cn("mana inline-grid h-[1.15em] min-w-[1.15em] place-items-center rounded-full bg-zinc-300 px-[.2em] align-[-.2em] text-[.8em] leading-none font-semibold text-zinc-900", className)}>{code}</span>;
  return <img src={symbolUrl(code)} alt={name} title={name} className={cn("mana inline-block size-[1.15em] align-[-.2em]", INK.has(code) ? "[filter:var(--symbol)]" : "[filter:var(--mana-light)]", className)} onError={() => setFailed(true)} />;
}

/** Coste de maná. Las cartas de dos mitades llevan los dos costes separados. */
export function ManaCost({ cost, className }: { cost: string | null | undefined; className?: string }) {
  const halves = (cost ?? "").split(" // ").map((h) => h.match(/\{[^}]+\}/g) ?? []).filter((h) => h.length);
  if (!halves.length) return null;
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-1 text-base", className)}>
      {halves.map((h, k) => [k > 0 && <span key={`${k}/`} className="text-sm text-muted-foreground" aria-hidden="true">/</span>, ...h.map((s, i) => <Symbol key={`${k} ${i}`} code={s.slice(1, -1)} className="align-middle" />)])}
    </span>
  );
}

/** Texto de reglas con cada símbolo en su sitio. */
export const RulesText = ({ text }: { text: string }) => <>{text.split(/(\{[^}\s]+\})/).map((p, i) => (/^\{.+\}$/.test(p) ? <Symbol key={i} code={p.slice(1, -1)} className="mx-px" /> : p))}</>;

/** «4 - Belladonna Took»: el número impreso y el nombre. */
export function NumberedName({ card }: { card: Card }) {
  const { prefs } = useStore();
  return <><span className="number font-normal text-muted-foreground">{card.collector_number} - </span>{displayName(card, prefs.language)}</>;
}
