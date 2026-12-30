import { useEffect, useState } from "react";
import { ChevronDown, ExternalLink, Plus, RefreshCw } from "lucide-react";
import type { Card } from "../../lib/api";
import { eur, num, plural } from "../../lib/cards";
import { cn } from "../../lib/cn";
import type { Forge } from "../../lib/forge/client";
import { LEVELS, OFFICIAL, RULES } from "../../lib/forge/levels";
import type { ComboView, Level, Piece, Placed, Shape } from "../../lib/forge/types";
import { useStore } from "../../lib/store";
import { CardImage } from "../CardList";
import { Curve } from "../Curve";
import { ManaCost } from "../Mana";
import { Button } from "../ui/button";
import { Skeleton } from "../ui/display";
import { Panel } from "../ui/panel";

export const money = (cents: number) => (cents < 0 ? "Sin precio" : eur(cents / 100));
/** En el idioma elegido, y solo la primera cara. */
export function useName() { const { prefs } = useStore(); return (p: Piece) => (prefs.language === "es" ? p.es : p.n).split(" // ")[0]; }
const USES: [string, string][] = [["rampa", "Acelerar el maná"], ["robo", "Robar cartas"], ["quita", "Quitar amenazas"], ["barrido", "Limpiar la mesa"], ["protege", "Proteger"], ["recupera", "Recuperar del cementerio"], ["remate", "Rematar"]];
const one = (n: number) => String(Math.round(n * 10) / 10).replace(".", ","), pct = (n: number) => `${Math.round(n * 100)} %`;
const FULL = 18;

/** Cuántas cartas cubren cada cosa que un mazo necesita. La zona rayada es lo recomendable. */
export function Uses({ shape, goals, before }: { shape: Shape; goals: Record<string, [number, number]>; before?: Shape }) {
  const at = (n: number) => `${Math.min(100, (n / FULL) * 100)}%`;
  return (
    <section className="uses flex flex-col gap-3"><h2>Qué lleva</h2>
      <ul className="flex flex-col gap-3">{USES.map(([k, name]) => { const [a, b] = goals[k], n = shape.uses[k], was = before?.uses[k] ?? n; return (
        <li key={k} className="flex flex-col gap-1.5 text-sm"><span className="flex justify-between gap-4"><span>{name}</span><span className="shrink-0">{was !== n && <span className="text-muted-foreground">{one(was)} → </span>}<b className="font-semibold">{one(n)}</b> <span className="text-muted-foreground">de {a} a {b}</span></span></span>
          <span className="relative block h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true"><i className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: at(n) }} /><i className="absolute inset-y-0 opacity-70" style={{ left: at(a), width: `${((Math.min(b, FULL) - a) / FULL) * 100}%`, background: "repeating-linear-gradient(135deg,var(--muted-foreground) 0 1px,transparent 1px 4px)" }} /></span></li>); })}</ul>
      <p className="text-xs text-muted-foreground">La zona rayada es lo recomendable para este estilo.</p>
    </section>
  );
}

const PARTS: Record<string, string> = { rapido: "Maná rápido", busca: "Buscar cartas en la biblioteca", responde: "Responder a los demás", roba: "Robar cartas por poco maná", jugada: "Cartas de las más jugadas", tierras: "Tierras que no frenan" };
/** Dónde quedan, en esas barras, un mazo de tienda y uno de torneo. */
const SHOP = 3, TOP = 9.5;
/** El nivel de mesa: cómo juega, del 1 al 10, y qué mesa oficial le toca. Con «before», comparado con lo que había. */
export function TableLevel({ level: l, before, partial }: { level: Level; before?: Level; /** Hay cambios sin marcar. */ partial?: boolean }) {
  const [open, setOpen] = useState(false), name = useName(), names = (list: Piece[]) => list.map(name).join(", ").replace(/, ([^,]*)$/, " y $1");
  const plays = Math.ceil(l.level / 2), was = before && before.level !== l.level ? before.level : null, up = l.rules.filter((r) => r.floor > plays);
  return (
    <section className="table-level flex flex-col gap-4"><h2>Nivel de mesa</h2>
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:gap-10">
        <p className="flex shrink-0 items-center gap-4"><strong className="font-display text-6xl leading-none font-semibold [font-variant-numeric:lining-nums]">{l.level}</strong><span><span className="block font-medium">{LEVELS[l.level - 1]}</span><span className="block text-sm text-muted-foreground">{was ? `Estaba en el ${was}, ${LEVELS[was - 1].toLowerCase()}` : before ? "Igual que antes" : "Del 1 al 10"}</span></span></p>
        <div className="steps grid min-w-0 flex-1 grid-cols-5 gap-2" role="img" aria-label={`Nivel ${l.level} de 10${was ? `; antes, ${was}` : ""}. Mesa oficial ${l.official} de 5`}>{OFFICIAL.map((_, k) => <span key={k} className={cn("flex min-w-0 flex-col gap-1.5 text-center text-xs", k + 1 === l.official ? "font-semibold" : "text-muted-foreground")}>
          <span className="grid grid-cols-2 gap-0.5 overflow-hidden rounded">{[2 * k + 1, 2 * k + 2].map((n) => <i key={n} className={cn("relative h-4", n <= l.level ? "bg-primary" : "bg-muted")}>{n === was && <b className={cn("absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2", n <= l.level ? "bg-primary-foreground" : "bg-foreground")} />}</i>)}</span>{k + 1 === l.official ? `Oficial ${k + 1}` : k + 1}</span>)}</div>
      </div>
      <p className="max-w-prose text-sm">En las mesas oficiales le toca el <b className="font-semibold">{l.official}, {OFFICIAL[l.official - 1]}</b>{up.length > 0 && `. Por cómo juega sería un ${plays}, pero las normas lo suben`}.{partial && " Cuenta todos los cambios, también los que no has marcado."}</p>
      {up.length > 0 && <ul className="forced flex flex-col gap-2 rounded-md border border-primary/50 p-4 text-sm">{up.map((r) => <li key={r.text}>{r.text}: {r.more ? `${r.cards.map(name).join(", ")} y ${r.more} más` : names(r.cards)}.</li>)}</ul>}
      <Button variant="ghost" className="-ml-2 self-start px-2" aria-expanded={open} onClick={() => setOpen(!open)}><ChevronDown size={18} strokeWidth={1.75} className={cn("transition-transform", open && "rotate-180")} />Por qué ese nivel</Button>
      {open && <div className="why flex flex-col gap-4">
        <ul className="grid gap-x-12 gap-y-3 md:grid-cols-2">{l.parts.map((p) => <li key={p.key} className="flex flex-col gap-1.5 text-sm"><span className="flex justify-between gap-4"><span>{PARTS[p.key] ?? p.key}</span><span className="text-muted-foreground">{one(p.score)}</span></span>
          <span className="relative block h-2 rounded-full bg-muted" aria-hidden="true"><i className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${p.score * 10}%` }} /><i className="absolute -inset-y-0.5 w-0.5 bg-muted-foreground" style={{ left: `${SHOP * 10}%` }} /><i className="absolute -inset-y-0.5 w-0.5 bg-foreground" style={{ left: `${TOP * 10}%` }} /></span></li>)}</ul>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1.5"><i className="h-3 w-0.5 bg-muted-foreground" aria-hidden="true" />Mazo de tienda</span><span className="inline-flex items-center gap-1.5"><i className="h-3 w-0.5 bg-foreground" aria-hidden="true" />Mazo de torneo</span></p>
        {l.lifts.length > 0 && <p className="max-w-prose text-sm">Las que más lo suben: {names(l.lifts)}.</p>}
        <p className="max-w-prose text-xs text-muted-foreground">La escala es de Grimorio: mira qué cartas lleva, no quién ganará. Las <a className="underline underline-offset-4 hover:no-underline" href={RULES} target="_blank" rel="noreferrer">normas oficiales<ExternalLink size={14} strokeWidth={1.75} className="ml-1 inline" aria-hidden="true" /></a> son las del 14 de diciembre de 2026, y cada grupo puede acordar otra cosa.</p></div>}
    </section>
  );
}

/** Costes, tierras y cómo arranca. Con «before», comparado con lo que había. */
export function Start({ shape: s, before: b }: { shape: Shape; before?: Shape }) {
  const rows: [string, (x: Shape) => string][] = [["Primera mano jugable", (x) => pct(x.start.buena)], ["Comandante a tiempo", (x) => pct(x.start.puntual)], ["Partidas sin tierras", (x) => pct(x.start.atascada)], ["Tierras", (x) => num(x.lands)], ["Coste medio", (x) => one(x.average)]];
  return (
    <section className="start flex flex-col gap-4"><h2>Cómo arranca</h2>
      {!b && <Curve values={s.curve} labels={["0-1", "2", "3", "4", "5", "6+"]} />}
      <table className="w-full text-sm">{b && <thead><tr className="text-muted-foreground"><th scope="col"><span className="sr-only">Dato</span></th><th scope="col" className="w-20 pb-2 text-right font-normal">Antes</th><th scope="col" className="pb-2 text-right font-normal">Después</th></tr></thead>}
        <tbody>{rows.map(([name, f]) => <tr key={name} className="border-t first:border-0"><th scope="row" className="py-2 text-left font-normal">{name}</th>{b && <td className="w-20 py-2 text-right text-muted-foreground">{f(b)}</td>}<td className="w-20 py-2 text-right font-semibold">{f(s)}</td></tr>)}</tbody></table>
      <p className="text-xs text-muted-foreground">Medido en {num(s.start.manos)} partidas en solitario. No dice cuánto ganarás contra otros.</p>
    </section>
  );
}

/** Una carta en una lista: imagen, nombre, por qué y lo que cuesta. */
export function PieceRow({ piece, note, side, copies = 1, card, onOpen, faded }: { piece: Piece; note?: string; side: React.ReactNode; copies?: number; card?: Card; onOpen: () => void; faded?: boolean }) {
  const name = useName()(piece), { prefs } = useStore();
  return (
    <button type="button" className={cn("piece flex min-h-16 w-full items-center gap-3 rounded-md py-2 text-left transition-colors hover:bg-muted/60 active:bg-muted")} onClick={onOpen}>
      <span className={cn("w-10 shrink-0", faded && "opacity-50")}>{card ? <CardImage card={card} lang={prefs.language} size="small" /> : <span className="block aspect-[63/88] w-full rounded-[4.75%/3.4%] bg-muted" />}</span>
      <span className="min-w-0 flex-1"><span className={cn("block truncate font-medium", faded && "text-muted-foreground")}>{copies > 1 && `${copies} × `}{name}</span>{note && <span className="line-clamp-2 text-xs text-muted-foreground">{note}</span>}</span>
      <span className="shrink-0 text-right text-sm">{side}</span>
    </button>
  );
}
export const Mine = () => <span className="text-(--up)">La tienes</span>;

/** Las cien, por lo que hacen en el mazo. */
export function PieceGroups({ list, cards, onOpen, mark }: { list: Placed[]; cards: Map<string, Card>; onOpen: (p: Placed) => void; /** Lo que se enseña a la derecha. */ mark: (p: Placed) => React.ReactNode }) {
  const of = (use: string) => list.filter((x) => x.use === use).sort((a, b) => a.mv - b.mv || b.worth - a.worth);
  return <>{([["comandante", "Comandante"], ["eje", "El corazón del mazo"], ...USES, ["otra", "Otras que ayudan"], ["tierra", "Tierras"]] as [string, string][]).map(([use, title]) => { const l = of(use); return l.length > 0 && (
    <section key={use} className="group flex flex-col gap-1"><h2 className="flex items-baseline gap-2">{title}<span className="text-sm font-normal text-muted-foreground">{l.reduce((n, x) => n + x.copies, 0)}</span></h2>
      <ul className="lg:grid lg:grid-cols-2 lg:gap-x-8">{l.map((p) => <li key={p.i} className="border-b"><PieceRow piece={p} copies={p.copies} card={cards.get(p.n)} note={use === "comandante" ? undefined : p.why.filter((w) => w !== title).join(". ")} side={mark(p)} onOpen={() => onOpen(p)} /></li>)}</ul></section>); })}</>;
}

/** Los combos que lleva y los que tiene a una carta. */
export function Combos({ list, near, none, onOpen, onAdd }: { list: ComboView[]; near: ComboView[]; /** Se han pedido fuera. */ none: boolean; onOpen: (p: Piece) => void; onAdd: (p: Piece) => void }) {
  const name = useName(), two = list.filter((c) => c.two).length;
  if (!list.length && !near.length) return null;
  const link = (p: Piece) => <button key={p.i} type="button" className="min-h-9 rounded-sm text-left font-medium underline-offset-4 hover:underline" onClick={() => onOpen(p)}>{name(p)}</button>;
  const names = (l: Piece[]) => l.map(name).join(", ").replace(/, ([^,]*)$/, " y $1"), how = (c: ComboView) => <p className="max-w-prose text-sm text-muted-foreground">{c.how}{c.needs && ` Hace falta: ${c.needs[0].toLowerCase()}${c.needs.slice(1)}.`}</p>;
  const plus = <span className="text-muted-foreground" aria-hidden="true">+</span>;
  return (
    <section className="combos flex flex-col gap-3"><h2 className="flex items-baseline gap-2">Combos{list.length > 0 && <span className="text-sm font-normal text-muted-foreground">{list.length}</span>}</h2>
      {two > 0 && <p className="rounded-md border border-primary/50 p-4 text-sm">{two === 1 ? "Lleva un combo de dos cartas" : `Lleva ${two} combos de dos cartas`}. Las <a className="underline underline-offset-4 hover:no-underline" href={RULES} target="_blank" rel="noreferrer">normas de mesa de diciembre<ExternalLink size={14} strokeWidth={1.75} className="ml-1 inline" aria-hidden="true" /></a> no los admiten en los niveles 1 a 3, salvo que el grupo quiera. Para quitarlos, pídelo sin combos.</p>}
      {list.length === 0 && <p className="text-sm text-muted-foreground">No le veo ninguno{none && ", como querías"}.</p>}
      <ul>{list.map((c, k) => <li key={k} className="flex flex-col gap-1 border-b py-3 last:border-0"><span className="flex flex-wrap items-center gap-x-2">{c.cards.flatMap((p, i) => (i ? [<span key={`+${i}`}>{plus}</span>, link(p)] : [link(p)]))}</span><strong className="text-sm font-medium text-primary">{c.text}</strong>{how(c)}
        {c.finish.length > 0 && !c.wins && <p className="text-sm">Con {names(c.finish)} ganas.</p>}{c.also.some((l) => l.length) && <p className="text-xs text-muted-foreground">{c.also.flatMap((l, i) => (l.length ? [`${names(l)} también ${l.length > 1 ? "sirven" : "sirve"} como ${name(c.cards[i])}`] : [])).join(". ")}.</p>}</li>)}</ul>
      {near.length > 0 && <><h3 className="mt-2 font-medium">A una carta de un combo</h3><ul>{near.map((c, k) => { const f = c.missing[0]; return (
        <li key={k} className="flex flex-col gap-1 border-b py-3 last:border-0"><span className="flex flex-wrap items-center gap-x-2">{link(f)}<span className="text-muted-foreground">con</span>{c.cards.filter((p) => p.i !== f.i).flatMap((p, i) => (i ? [<span key={`+${i}`}>{plus}</span>, link(p)] : [link(p)]))}</span><strong className="text-sm font-medium text-primary">{c.text}</strong>{how(c)}
          {c.missing.length > 1 && <p className="text-xs text-muted-foreground">También vale {c.missing.slice(1).map((p) => `${name(p)} (${p.mine ? "la tienes" : money(p.price)})`).join(" o ")}.</p>}
          <Button variant="outline" className="mt-1 self-start" onClick={() => onAdd(f)}><Plus size={18} strokeWidth={1.75} />Meterla, {f.mine ? "la tienes" : money(f.price)}</Button></li>); })}</ul></>}
    </section>
  );
}

/** Qué hace una carta y qué se puede hacer con ella en este mazo. */
export function PiecePanel({ piece, card, forge, why, onClose, onDetail, onSwap, swapText = "Cambiarla por otra" }: { piece: Piece; card?: Card; forge: Forge; why: string[]; onClose: () => void; onDetail: () => void; onSwap?: () => void; swapText?: string }) {
  const name = useName()(piece), { prefs } = useStore(), [text, setText] = useState<string | null>(null);
  useEffect(() => { let live = true; forge.text(piece.i).then((t) => live && setText(t)).catch(() => live && setText("")); return () => { live = false; }; }, [forge, piece.i]);
  return (
    <Panel title={name} onClose={onClose} footer={<Button className="flex-1" onClick={() => window.history.back()}>Listo</Button>}>
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-4">
          {card ? <CardImage card={card} lang={prefs.language} /> : <span className="block aspect-[63/88] w-full rounded-[4.75%/3.4%] bg-muted" />}
          <div className="flex min-w-0 flex-col gap-3 text-sm"><ManaCost cost={piece.cost} />{!piece.basic && <p className="text-lg font-semibold">{money(piece.price)}</p>}
            {text === null ? <span className="flex flex-col gap-2"><Skeleton className="h-4" /><Skeleton className="h-4 w-2/3" /></span> : text ? <p className="does">{text}</p> : <p className="text-muted-foreground">No he podido traer lo que hace. Está en su ficha.</p>}</div>
        </div>
        {why.length > 0 && <div className="flex flex-col gap-1 text-sm"><h3 className="font-medium">Por qué va</h3><ul className="flex flex-col gap-1 text-muted-foreground">{why.map((w) => <li key={w}>{w}.</li>)}</ul></div>}
        <div className="flex flex-wrap gap-2">{onSwap && <Button variant="outline" onClick={onSwap}><RefreshCw size={18} strokeWidth={1.75} />{swapText}</Button>}{card && <Button variant="outline" onClick={onDetail}>Ver la ficha</Button>}</div>
      </div>
    </Panel>
  );
}
export const cardsText = (n: number) => plural(n, "carta", "cartas");
