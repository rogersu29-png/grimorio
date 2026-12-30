import { useState } from "react";
import { Check, ClipboardCopy, FolderPlus, Pin, RefreshCw, Shuffle, X } from "lucide-react";
import { toast } from "sonner";
import type { Card } from "../../lib/api";
import { num, plural } from "../../lib/cards";
import { cn } from "../../lib/cn";
import { artUrl } from "../../lib/decks";
import { useCards, type Forge } from "../../lib/forge/client";
import type { Tweak } from "../../lib/forge/order";
import type { Improved, Lead, Made, Piece, Placed, Swap } from "../../lib/forge/types";
import { useStore } from "../../lib/store";
import { CardPanel } from "../CardPanel";
import { Metrics } from "../Metrics";
import { ManaCost } from "../Mana";
import { Button } from "../ui/button";
import { Skeleton } from "../ui/display";
import { Chip, manaOf } from "./Form";
import { Combos, Mine, PieceGroups, PiecePanel, PieceRow, Start, TableLevel, Uses, cardsText, money, useName } from "./Parts";

export const ResultSkeleton = () => <div className="flex flex-col gap-6" role="status" aria-label="Haciendo las cuentas"><Skeleton className="h-28 rounded-xl" /><Skeleton className="h-24 rounded-xl" /><Skeleton className="h-64 rounded-xl" /></div>;
const Warnings = ({ list }: { list: string[] }) => <>{list.map((w) => <p key={w} className="warning rounded-md border bg-card p-4 text-sm">{w}</p>)}</>;
async function copy(text: string) { try { await navigator.clipboard.writeText(text); toast("Lista copiada"); } catch { toast.error("El navegador no ha dejado copiar."); } }
/** La lista en texto, con el formato que entienden las demás apps. */
export const listText = (l: Placed[]) => [["Commander", "comandante"], ["Deck", ""]].map(([title, use]) => [title, ...l.filter((c) => (c.use === "comandante") === !!use).map((c) => `${c.copies} ${c.n}`)].join("\n")).join("\n\n");

/** El mazo mejorado sin los cambios que no se han marcado. */
export function chosenCards(z: Improved, off: Set<number>): Placed[] {
  const out = new Map(z.cards.map((c) => [c.i, { ...c }]));
  z.swaps.forEach((s, k) => {
    if (!off.has(k)) return;
    if (s.in) out.get(s.in.i)!.copies--;
    if (s.out) { const had = out.get(s.out.i); if (had) had.copies++; else out.set(s.out.i, { ...s.out, copies: 1, mine: false, use: "otra", why: [], worth: 0 }); }
  });
  return [...out.values()].filter((c) => c.copies > 0);
}

function Head({ chiefs, cards, children }: { chiefs: Piece[]; cards: Map<string, Card>; children?: React.ReactNode }) {
  const name = useName(), card = chiefs[0] && cards.get(chiefs[0].n), art = card && artUrl(card);
  return (
    <header className="flex items-center gap-4"><span className="h-20 w-28 shrink-0 overflow-hidden rounded-lg bg-muted md:h-28 md:w-40">{art && <img src={art} alt="" className="size-full object-cover" title={card.artist ? `Ilustración de ${card.artist}` : undefined} />}</span>
      <div className="flex min-w-0 flex-col gap-2"><h2 className="font-display text-2xl leading-7 font-semibold text-balance break-words min-[360px]:text-3xl min-[360px]:leading-8 [font-variant-numeric:lining-nums]">{chiefs.map(name).join(" y ")}</h2><p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground"><ManaCost cost={manaOf([..."WUBRG"].filter((c) => chiefs.some((x) => x.colors.includes(c))).join(""))} />{children}</p></div></header>
  );
}

/** Los paneles de una carta: qué hace y, desde ahí, su ficha. */
function usePieces(forge: Forge, cards: Map<string, Card>, list: Piece[]) {
  const [open, setOpen] = useState<{ piece: Piece; why: string[]; swap?: () => void } | null>(null), [detail, setDetail] = useState<Card | null>(null);
  // Se cierra primero el panel y, cuando ha bajado, se hace lo demás: así «atrás» no se lía.
  const after = (f: () => void) => { window.history.back(); setTimeout(f, 400); };
  const panels = <>
    {open && <PiecePanel piece={open.piece} card={cards.get(open.piece.n)} forge={forge} why={open.why} onClose={() => setOpen(null)} onDetail={() => { const c = cards.get(open.piece.n); if (c) after(() => setDetail(c)); }} onSwap={open.swap && (() => after(open.swap!))} />}
    {detail && <CardPanel card={detail} list={[...new Map(list.flatMap((p) => { const c = cards.get(p.n); return c ? [[c.id, { card: c }] as const] : []; })).values()]} onClose={() => setDetail(null)} />}
  </>;
  return { panels, show: (piece: Piece, why: string[] = [], swap?: () => void) => setOpen({ piece, why, swap }) };
}

/** Comandantes propuestos. */
export function Leads({ list, onPick }: { list: Lead[]; onPick: (l: Lead) => void }) {
  const name = useName(), cards = useCards(list.map((l) => l.n)), mine = list.every((l) => l.mine);
  return (
    <section className="leads flex flex-col gap-4"><div><h2 className="section">¿Con cuál quieres jugar?</h2><p className="mt-1 text-sm text-muted-foreground">{list.length ? "Elige uno y hago el mazo entero." : "No hay ningún comandante que junte todo eso. Quita un color o un tema."}</p></div>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{list.map((l) => { const c = cards.get(l.n), art = c && artUrl(c); return (
        <li key={l.i}><button type="button" className="lead glass flex h-full w-full overflow-hidden sm:flex-col rounded-xl text-left transition-colors hover:border-input active:bg-muted" onClick={() => onPick(l)}>
          <span className="block w-28 shrink-0 bg-muted sm:h-28 sm:w-full">{art && <img src={art} alt="" loading="lazy" decoding="async" className="size-full object-cover object-[50%_30%]" title={c.artist ? `Ilustración de ${c.artist}` : undefined} />}</span>
          <span className="flex min-h-28 min-w-0 flex-1 flex-col gap-1.5 p-4 sm:w-full"><strong className="font-semibold">{name(l)}</strong>
            <span className="text-sm text-muted-foreground">{l.why.length ? l.why.join(". ") : l.themes.map((t) => t.name).join(", ")}</span><span className="mt-auto flex items-center justify-between gap-2 pt-1 text-sm">{!mine && (l.mine ? <Mine /> : money(l.price))}<ManaCost cost={manaOf(l.colors)} className="shrink-0 flex-nowrap" /></span></span></button></li>); })}</ul></section>
  );
}

export function MadeResult({ made: z, forge, busy, noCombos, saved, onSave, onTheme, onAgain, onTweak }: { made: Made; forge: Forge; busy: boolean; noCombos: boolean; saved: string | null; onSave: () => void; onTheme: (key: string) => void; onAgain: () => void; onTweak: (f: (t: Tweak) => Tweak) => void }) {
  const cards = useCards([...z.cards, ...z.near.flatMap((c) => c.missing)].map((c) => c.n)), { panels, show } = usePieces(forge, cards, z.cards), name = useName(), [all, setAll] = useState(false);
  const mine = z.cards.reduce((n, c) => n + (c.mine || c.basic ? c.copies : 0), 0), lands = z.cards.reduce((n, c) => n + (c.basic ? c.copies : 0), 0);
  // Al cambiar una, las demás se quedan.
  const swap = (p: Piece) => onTweak((t) => ({ ...t, no: [...t.no, p.i], keep: z.cards.filter((c) => c.use !== "comandante" && !c.basic && c.i !== p.i).map((c) => c.i) }));
  return (
    <div className={cn("made flex flex-col gap-8 transition-opacity", busy && "opacity-60")} aria-busy={busy}>
      <Head chiefs={z.chiefs} cards={cards}>Commander</Head>
      <div className="flex flex-col gap-4">
        <Metrics items={[{ label: "Por comprar", value: money(z.missing), note: z.missing ? cardsText(z.cards.filter((c) => !c.mine && !c.basic).length) : "Nada" }, { label: "Ya tienes", value: num(mine), note: lands ? `${num(lands)} básicas` : "Cartas" }, { label: "Mazo entero", value: money(z.total), note: "A precio de hoy" }]} />
        <div className="flex flex-wrap gap-2">{saved ? <Button asChild className="w-full sm:w-auto"><a href={`#/mazos/${saved}`}><Check size={18} strokeWidth={1.75} />Abrir el mazo guardado</a></Button> : <Button className="save w-full sm:w-auto" disabled={busy} onClick={onSave}><FolderPlus size={18} strokeWidth={1.75} />Guardar en mis mazos</Button>}
          <Button variant="outline" className="grow sm:grow-0" disabled={busy} onClick={onAgain}><Shuffle size={18} strokeWidth={1.75} />Otra versión</Button><Button variant="outline" size="icon" aria-label="Copiar la lista" onClick={() => void copy(listText(z.cards))}><ClipboardCopy size={18} strokeWidth={1.75} /></Button></div>
        <div className="flex flex-col gap-2"><p className="text-sm text-muted-foreground">De qué va.{z.more.length > 0 && " Toca otro tema para rehacerlo."}</p><div className="flex flex-wrap gap-2">{z.themes.map((t) => <Chip key={t.key} on>{t.name}</Chip>)}{z.more.map((t) => <Chip key={t.key} onClick={() => onTheme(t.key)}>{t.name}</Chip>)}</div></div>
        <Warnings list={z.warnings} />
      </div>
      <TableLevel level={z.level} />
      <div className="grid gap-8 md:grid-cols-2 md:gap-12"><Uses shape={z.shape} goals={z.goals} /><Start shape={z.shape} /></div>
      <PieceGroups list={z.cards} cards={cards} mark={(c) => (c.basic || !z.missing ? null : c.mine ? <Mine /> : money(c.price))} onOpen={(c) => show(c, c.use === "comandante" ? [] : c.why, c.use === "comandante" || c.basic ? undefined : () => swap(c))} />
      {z.shopping.length > 1 && <section className="shopping flex flex-col gap-2"><div className="flex items-center justify-between gap-4"><h2>Qué comprar primero</h2><Button variant="ghost" className="-mr-2 px-2" onClick={() => void copy(z.shopping.map((c) => `1 ${c.n}`).join("\n"))}><ClipboardCopy size={18} strokeWidth={1.75} />Copiar</Button></div><p className="text-sm text-muted-foreground">Por lo que mejora el mazo por cada euro. Debajo del precio, lo que llevas gastado.</p>
        <ol>{z.shopping.slice(0, all ? undefined : 10).map((c) => <li key={c.i} className="border-b last:border-0"><PieceRow piece={c} card={cards.get(c.n)} note={c.meanwhile ? `Mientras, usa ${name(c.meanwhile)}, que ya la tienes` : undefined} side={<>{money(c.price)}<span className="block text-xs text-muted-foreground">{money(c.sum)}</span></>} onOpen={() => show(c)} /></li>)}</ol>{!all && z.shopping.length > 10 && <Button variant="outline" className="self-start" onClick={() => setAll(true)}>Ver las {num(z.shopping.length)}</Button>}</section>}
      <Combos list={z.combos} near={z.near} none={noCombos} onOpen={(p) => show(p)} onAdd={(p) => onTweak((t) => ({ ...t, add: [...t.add, p.i], no: t.no.filter((i) => i !== p.i) }))} />
      {panels}
    </div>
  );
}

/** Qué quitar y qué poner en un mazo que ya existe. */
export function SwapsResult({ improved: z, forge, busy, noCombos, tweak, onTweak, children, off, onOff }: {
  improved: Improved; forge: Forge; busy: boolean; noCombos: boolean; tweak: Tweak; onTweak: (f: (t: Tweak) => Tweak) => void; /** Los botones de lo que se puede hacer con el resultado. */ children: React.ReactNode;
  /** Cambios sin marcar. Solo cuando se eligen uno a uno. */ off?: Set<number>; onOff?: (k: number) => void;
}) {
  const all = [...z.cards, ...z.swaps.flatMap((s) => [s.out, s.in].flatMap((x) => x ?? [])), ...z.near.flatMap((c) => c.missing)], cards = useCards(all.map((c) => c.n)), { panels, show } = usePieces(forge, cards, all), name = useName(), marked = z.swaps.filter((_, k) => !off?.has(k)), n = z.swaps.length, fixes = marked.filter((s) => s.fix).length, spent = marked.reduce((s, x) => s + (x.mine ? 0 : Math.max(0, x.price)), 0);
  const [whole, setWhole] = useState(false), [seen] = useState(() => new Map<number, Piece>());
  for (const c of all) seen.set(c.i, c);
  const undo = (list: "add" | "keep" | "no", text: string) => tweak[list].map((i) => <Chip key={`${list}${i}`} on label={`${text} ${seen.has(i) ? name(seen.get(i)!) : "esa carta"}. Deshacer`} onClick={() => onTweak((t) => ({ ...t, [list]: t[list].filter((x) => x !== i) }))}>{text} {seen.has(i) ? name(seen.get(i)!) : "esa carta"}<X size={16} strokeWidth={1.75} aria-hidden="true" /></Chip>);
  const side = (s: Swap, x: Piece | null, out: boolean, skip = false) => <div className="flex items-start gap-3"><span className={cn("w-9 shrink-0 pt-3 text-xs", out ? "text-muted-foreground" : "font-medium text-(--up)")}>{out ? "Sale" : "Entra"}</span><div className="min-w-0 flex-1">{x ? <PieceRow piece={x} card={cards.get(x.n)} note={out ? s.whyOut : s.whyIn} faded={out || skip} side={out || x.basic ? null : s.mine ? <Mine /> : money(s.price)} onOpen={() => show(x, [out ? s.whyOut : s.whyIn].filter(Boolean))} /> : <p className="py-3 text-sm text-muted-foreground">{out ? "Nada: faltaba una carta" : "Nada: sobraba"}</p>}</div></div>;
  return (
    <div className={cn("improved flex flex-col gap-8 transition-opacity", busy && "opacity-60")} aria-busy={busy}>
      <Head chiefs={z.chiefs} cards={cards}>{marked.length ? plural(marked.length, "cambio", "cambios") : "Sin cambios"}</Head>
      <div className="flex flex-col gap-4">
        <Metrics items={[{ label: "Cambios", value: num(marked.length), note: fixes ? `${num(fixes)} por las normas` : z.done && n ? "Los que se notan" : "Del mejor al peor" }, { label: "Cuestan", value: money(spent), note: spent ? "En cartas nuevas" : "Nada" }, { label: "Primera mano", value: `${Math.round(z.shape.start.buena * 100)} %`, note: `Antes, ${Math.round(z.before.start.buena * 100)} %` }]} />
        <div className="flex flex-wrap gap-2">{children}<Button variant="outline" size="icon" aria-label="Copiar la lista nueva" onClick={() => void copy(listText(chosenCards(z, off ?? new Set())))}><ClipboardCopy size={18} strokeWidth={1.75} /></Button></div>
        {z.themes.length > 0 && <div className="flex flex-col gap-2"><p className="text-sm text-muted-foreground">De qué va</p><div className="flex flex-wrap gap-2">{z.themes.map((t) => <Chip key={t.key} on>{t.name}</Chip>)}</div></div>}
        {z.faults.length > 0 && <div className="faults rounded-md border border-destructive/50 bg-card p-4 text-sm"><p className="font-medium">Primero, lo que no cumple</p><ul className="mt-1 flex flex-col gap-1">{z.faults.map((f) => <li key={f}>{f}</li>)}</ul></div>}
        <Warnings list={z.warnings} />
      </div>
      <TableLevel level={z.level} before={z.levelBefore} partial={!!off?.size} />
      <section className="swaps flex flex-col gap-2"><h2>{n ? "Los cambios, por orden" : "No le cambiaría nada"}</h2><p className="text-sm text-muted-foreground">{n ? `Van del que más mejora al que menos. Toca una carta para ver qué hace.${z.done ? " No sigo porque los siguientes ya casi no se notan." : ""}` : "Con lo que me has puesto, no encuentro ningún cambio que se note."}</p>
        {tweak.add.length + tweak.keep.length + tweak.no.length > 0 && <div className="flex flex-wrap gap-2 py-2">{undo("add", "Con")}{undo("keep", "Se queda")}{undo("no", "Sin")}</div>}
        <ol>{z.swaps.map((s, k) => <li key={`${s.out?.i} ${s.in?.i} ${k}`} className="swap flex flex-col gap-1 border-b py-3 last:border-0">
          <div className="lg:grid lg:grid-cols-2 lg:gap-8">{side(s, s.out, true)}{side(s, s.in, false, off?.has(k))}</div>
          <div className="flex flex-wrap items-center gap-2 pl-12">{onOff && <button type="button" role="checkbox" aria-checked={!off?.has(k)} className="inline-flex min-h-9 items-center gap-2 rounded-full border border-input px-3 text-sm transition-colors hover:bg-muted" onClick={() => onOff(k)}><span className={cn("grid size-4 place-items-center rounded-sm border", off?.has(k) ? "border-input" : "border-primary bg-primary text-primary-foreground")} aria-hidden="true">{!off?.has(k) && <Check size={12} strokeWidth={3} />}</span>Hacerlo</button>}
            {s.out && !s.fix && !s.out.basic && <Chip onClick={() => onTweak((t) => ({ ...t, keep: [...t.keep, s.out!.i] }))}><Pin size={16} strokeWidth={1.75} aria-hidden="true" />No la quites</Chip>}{s.in && !s.in.basic && <Chip onClick={() => onTweak((t) => ({ ...t, no: [...t.no, s.in!.i], add: t.add.filter((i) => i !== s.in!.i) }))}><RefreshCw size={16} strokeWidth={1.75} aria-hidden="true" />Otra</Chip>}</div></li>)}</ol></section>
      <div className="grid gap-8 md:grid-cols-2 md:gap-12"><Uses shape={z.shape} goals={z.goals} before={z.before} /><Start shape={z.shape} before={z.before} /></div>
      {z.weak.length > 0 && <p className="text-sm text-muted-foreground">Si quieres seguir, las que menos aportan de las que quedan son {z.weak.map(name).join(", ").replace(/, ([^,]*)$/, " y $1")}.</p>}
      <Combos list={z.combos} near={z.near} none={noCombos} onOpen={(p) => show(p)} onAdd={(p) => onTweak((t) => ({ ...t, add: [...t.add, p.i], no: t.no.filter((i) => i !== p.i) }))} />
      {whole ? <PieceGroups list={z.cards} cards={cards} mark={(c) => (z.swaps.some((s) => s.in?.i === c.i) && !c.basic ? <span className="text-(--up)">Nueva</span> : null)} onOpen={(c) => show(c, c.use === "comandante" ? [] : c.why)} />
        : <Button variant="outline" className="whole self-start" onClick={() => setWhole(true)}>Ver cómo queda entero</Button>}
      {panels}
    </div>
  );
}
