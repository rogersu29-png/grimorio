import { useEffect, useMemo, useState } from "react";
import { errorText, fetchTexts } from "../lib/api";
import { num, plural } from "../lib/cards";
import { cn } from "../lib/cn";
import { cardKey, groupRows, isLand, shortName, type Deck, type DeckRow } from "../lib/decks";
import { atLeast, between, colorPips, exactly, HAND, landColors, seenBy, type Setup } from "../lib/simulator";
import { useStore } from "../lib/store";
import { ManaCost } from "./Mana";
import { Notice, Skeleton } from "./ui/display";
import { SelectField } from "./ui/fields";

/** Sin decimales, pero sin decir nunca 0 % o 100 % si no lo es del todo. */
const round = (p: number) => (p <= 0 ? "0" : p >= 1 - 1e-12 ? "100" : p < 0.005 ? "<1" : p >= 0.995 ? ">99" : String(Math.round(p * 100)));
export const pct = (p: number) => `${round(p)}\u00a0%`;
const COLORS: [string, string][] = [["W", "Blanco"], ["U", "Azul"], ["B", "Negro"], ["R", "Rojo"], ["G", "Verde"]];
const TURNS = [1, 2, 3, 4, 5, 6, 7, 8];

function Bars({ label, values, names, on, onPick, describe }: { label: string; values: number[]; names: string[]; on: (i: number) => boolean; onPick?: (i: number) => void; describe: (i: number) => string }) {
  const max = Math.max(...values, 0.01), Tag = onPick ? "button" : "div";
  return (
    <ol aria-label={label} className="bars flex h-40 items-end gap-1">{values.map((v, i) => (
      <li key={i} className="h-full flex-1"><Tag {...(onPick ? { type: "button" as const, onClick: () => onPick(i), "aria-pressed": on(i) } : { role: "img" })} aria-label={describe(i)} className={cn("flex size-full flex-col items-center justify-end gap-1 rounded-md px-0.5 text-xs text-muted-foreground", onPick && "transition-colors hover:bg-muted/50")}>
        <span className={cn(on(i) && "font-medium text-foreground")}>{round(v)}</span><span className={cn("min-h-0.5 w-full rounded-t-sm transition-[height] duration-200", on(i) ? "bg-primary" : "bg-input/60")} style={{ height: `${(v / max) * 72}%` }} /><span className="pb-1">{names[i]}</span></Tag></li>
    ))}</ol>
  );
}

interface Goal { code: string; label: string; hits: number; land: boolean; what: (n: number) => string }

export function DeckOdds({ deck, copies, setup, about, settings }: { deck: Deck; copies: DeckRow[]; setup: Setup; about: string; settings: React.ReactNode }) {
  const { prefs } = useStore(), lang = prefs.language, size = copies.length, hand = Math.min(HAND, size);
  const lands = useMemo(() => copies.filter((r) => isLand(r.card)), [copies]);
  const [texts, setTexts] = useState<Map<string, string> | null>(null), [error, setError] = useState<string | null>(null);
  const ids = useMemo(() => [...new Set(lands.flatMap((r) => r.card.oracle_id ?? []))].sort().join(), [lands]);
  useEffect(() => {
    let live = true;
    setError(null);
    if (!ids) { setTexts(new Map()); return; }
    fetchTexts(ids.split(",")).then((t) => live && setTexts(t)).catch((e) => live && setError(errorText(e)));
    return () => { live = false; };
  }, [ids]);
  const given = useMemo(() => lands.map((r) => landColors(texts?.get(r.card.oracle_id ?? "") ?? "")), [texts, lands]);
  const gives = useMemo(() => new Map(COLORS.map(([c]) => [c, given.filter((l) => l.includes(c)).length])), [given]);
  const pips = useMemo(() => { const t: Record<string, number> = {}; for (const r of deck.cards) if (r.board !== "side") for (const [c, n] of Object.entries(colorPips(r.card.mana_cost))) t[c] = (t[c] ?? 0) + n * r.quantity; return t; }, [deck.cards]);
  // También un color que ningún coste pide, si hay tierras puestas para él: suelen sobrar.
  const used = COLORS.filter(([c]) => pips[c] || given.some((l) => l.length < 5 && l.includes(c))), totalPips = used.reduce((n, [c]) => n + (pips[c] ?? 0), 0);

  const goals = useMemo<Goal[]>(() => {
    const out: Goal[] = [], add = (g: Goal) => { if (g.hits > 0) out.push(g); };
    add({ code: "land", label: "Tierras", hits: lands.length, land: true, what: (n) => plural(n, "tierra", "tierras") });
    for (const [c, name] of COLORS) if (pips[c]) add({ code: `mana-${c}`, label: `Tierras de maná ${name.toLowerCase()}`, hits: gives.get(c)!, land: true, what: (n) => `${plural(n, "tierra", "tierras")} de maná ${name.toLowerCase()}` });
    for (const g of groupRows(deck.cards.filter((r) => r.board === "main"))) if (g.name !== "Tierras") add({ code: `type-${g.name}`, label: g.name, hits: g.rows.reduce((n, r) => n + r.quantity, 0), land: false, what: (n) => `${num(n)} de tus ${g.name.toLowerCase()}` });
    for (const top of [1, 2, 3]) add({ code: `cost-${top}`, label: `Hechizos de coste ${top} o menos`, hits: copies.filter((r) => !isLand(r.card) && (r.card.cmc ?? 0) <= top).length, land: false, what: (n) => `${plural(n, "hechizo", "hechizos")} de coste ${top} o menos` });
    const cards = new Map<string, DeckRow[]>();
    for (const r of copies) cards.set(cardKey(r.card), [...(cards.get(cardKey(r.card)) ?? []), r]);
    for (const [k, l] of [...cards].sort((a, b) => shortName(a[1][0].card, lang).localeCompare(shortName(b[1][0].card, lang), "es"))) { const name = shortName(l[0].card, lang); add({ code: `card-${k}`, label: name, hits: l.length, land: isLand(l[0].card), what: (n) => (l.length === 1 ? name : `${num(n)} ${name}`) }); }
    return out;
  }, [lands, pips, gives, deck.cards, copies, lang]);
  // De entrada, la carta que más se repite; si no se repite ninguna, las tierras.
  const first = useMemo(() => { const best = goals.filter((g) => g.code.startsWith("card-") && !g.land).sort((a, b) => b.hits - a.hits)[0]; return best && best.hits > 1 ? best : goals[0]; }, [goals]);
  const [code, setCode] = useState<string | null>(null), [want, setWant] = useState<number | null>(null), [turn, setTurn] = useState(3);
  const goal = goals.find((g) => g.code === code) ?? first, k = Math.min(want ?? (goal.code === "land" ? 3 : 1), goal.hits), when = TURNS.map((t) => atLeast(size, goal.hits, seenBy(t, setup, size), k));
  const good = between(size, lands.length, hand, 2, 4);

  return (
    <div className="odds flex flex-col gap-4">
      <div className="mt-2 flex items-start justify-between gap-4"><div className="min-w-0"><h1>Probabilidades</h1><p className="mt-1 text-sm text-muted-foreground">{about}</p></div>{settings}</div>
      <div className="grid gap-8 md:grid-cols-2 md:gap-12">
        <section className="odds-lands flex flex-col gap-4">
          <div><h2 className="section">Tierras en la mano inicial</h2><p className="text-sm text-muted-foreground">{lands.length ? <><b className="font-medium text-foreground">{pct(good)}</b> de tener entre 2 y 4. Con un mulligan si no sale, <b className="font-medium text-foreground">{pct(1 - (1 - good) ** 2)}</b>.</> : "Este mazo no lleva tierras."}</p></div>
          {lands.length > 0 && <div><Bars label="Probabilidad de cada número de tierras en la mano inicial" values={Array.from({ length: hand + 1 }, (_, n) => exactly(size, lands.length, hand, n))} names={Array.from({ length: hand + 1 }, (_, n) => String(n))} on={(i) => i >= 2 && i <= 4} describe={(i) => `${plural(i, "tierra", "tierras")}: ${pct(exactly(size, lands.length, hand, i))}`} /><p className="mt-1 text-center text-xs text-muted-foreground">Tierras, en % de las manos. Llevas {num(lands.length)}.</p></div>}
        </section>
        <section className="odds-when flex flex-col gap-4 border-t pt-6 md:border-0 md:pt-0">
          <div><h2 className="section">Cuándo llega una carta</h2><p className="answer text-sm text-muted-foreground" role="status"><b className="font-medium text-foreground">{pct(when[turn - 1])}</b> de haber robado {goal.hits === 1 ? "" : "al menos "}{goal.what(k)} en tu turno {turn}.</p></div>
          <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-4">
            <SelectField label="Carta o tipo" value={goal.code} onValue={(v) => { setCode(v); setWant(null); }} options={goals.map((g) => ({ code: g.code, label: `${g.label} (${num(g.hits)})` }))} />
            <SelectField label="Al menos" value={String(k)} onValue={(v) => setWant(Number(v))} options={Array.from({ length: Math.min(goal.hits, 7) }, (_, i) => ({ code: String(i + 1), label: String(i + 1) }))} />
          </div>
          <div><Bars label="Probabilidad en cada turno" values={when} names={TURNS.map(String)} on={(i) => i === turn - 1} onPick={(i) => setTurn(i + 1)} describe={(i) => `Turno ${i + 1}: ${pct(when[i])}`} /><p className="mt-1 text-center text-xs text-muted-foreground">Tu turno, en % de las partidas. Toca uno para verlo.</p></div>
        </section>
        {used.length > 0 && <section className="odds-colors flex flex-col gap-4 border-t pt-6 md:col-span-2">
          <h2 className="section">Colores</h2>
          {error ? <Notice>{error}</Notice> : !texts ? <Skeleton className="h-24 w-full" /> : <>
            <table className="w-full max-w-xl text-sm"><thead><tr className="text-left text-xs text-muted-foreground"><th className="pb-2 font-normal">Color</th><th className="pb-2 text-right font-normal">Símbolos en los costes</th><th className="pb-2 text-right font-normal">Tierras que lo dan</th></tr></thead>
              <tbody>{used.map(([c, name]) => { const n = gives.get(c)!; return <tr key={c} className="border-t"><th className="py-3 text-left font-medium"><span className="flex items-center gap-2"><ManaCost cost={`{${c}}`} />{name}</span></th><td className="py-3 text-right">{num(pips[c] ?? 0)}{totalPips > 0 && <span className="text-muted-foreground">, {pct((pips[c] ?? 0) / totalPips)}</span>}</td><td className="py-3 text-right">{num(n)}{lands.length > 0 && <span className="text-muted-foreground">, {pct(n / lands.length)}</span>}</td></tr>; })}</tbody></table>
            <p className="text-xs text-muted-foreground">Una tierra que da varios colores cuenta en todos. No cuentan las que buscan otra tierra ni el maná de criaturas y artefactos.</p></>}
        </section>}
      </div>
      <p className="border-t pt-4 text-xs text-muted-foreground">Cálculo exacto con {size === 1 ? "la carta" : `las ${num(size)} cartas`} de tu lista, sin contar mulligans ni efectos que roban o buscan. Las cartas de dos caras con una tierra detrás no cuentan como tierra.</p>
    </div>
  );
}
