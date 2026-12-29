import { useEffect, useRef, useState } from "react";
import { Ellipsis, Undo2, X } from "lucide-react";
import type { Card } from "../lib/api";
import { num, plural } from "../lib/cards";
import { cn } from "../lib/cn";
import { cardKey, isLand, shortName, type DeckRow } from "../lib/decks";
import { draw, drawsFirstTurn, mill, mix, move, nextAmong, nextTurn, toggleTap, toLibrary, turnOver, type Game, type Setup, type Zone } from "../lib/simulator";
import { useStore } from "../lib/store";
import { CardImage } from "./CardList";
import { CardPanel } from "./CardPanel";
import { pct } from "./DeckOdds";
import { ManaCost } from "./Mana";
import { Button } from "./ui/button";
import { Panel } from "./ui/panel";

const NAMES: Record<Zone, string> = { hand: "Mano", table: "Mesa", grave: "Cementerio", exile: "Exilio", command: "Zona de mando" };
const zoneOf = (g: Game, id: number) => (Object.keys(NAMES) as Zone[]).find((z) => g[z].includes(id));
/** Los instantáneos y conjuros se resuelven y van al cementerio; lo demás se queda en la mesa. */
const isSpell = (c: Card) => /\b(Instant|Sorcery)\b/.test((c.type_line ?? "").split(" // ")[0]);

interface Act { label: string; run: (g: Game) => Game }
/** Lo que se puede hacer con una carta según dónde esté. La primera es la habitual. */
function actsFor(g: Game, id: number, card: Card): Act[] {
  const z = zoneOf(g, id), to = (label: string, zone: Zone): Act => ({ label, run: (x) => move(x, id, zone) }), out: Act[] = [];
  if (z === "hand" || z === "command") out.push(isSpell(card) ? to("Jugar", "grave") : to("Jugar", "table"));
  if (z === "table") out.push({ label: g.tapped.includes(id) ? "Enderezar" : "Girar", run: (x) => toggleTap(x, id) });
  if (z !== "hand") out.push(to("A la mano", "hand"));
  if (z !== "grave") out.push(to("Al cementerio", "grave"));
  if (z !== "exile") out.push(to("Al exilio", "exile"));
  if (z !== "table" && (z !== "hand" && z !== "command" || isSpell(card))) out.push(to("A la mesa", "table"));
  if (id >= g.size && z !== "command") out.push(to("A la zona de mando", "command"));
  if (z === "table" && card.has_back) out.push({ label: "Dar la vuelta", run: (x) => turnOver(x, id) });
  out.push({ label: "Arriba de la biblioteca", run: (x) => toLibrary(x, id, "top") }, { label: "Al fondo de la biblioteca", run: (x) => toLibrary(x, id, "bottom") }, { label: "A la biblioteca y barajar", run: (x) => toLibrary(x, id, "mixed") });
  return out;
}

interface Props { game: Game; all: DeckRow[]; setup: Setup; put: (g: Game) => void }
export function PlayTable({ game, all, setup, put }: Props) {
  const { prefs } = useStore(), lang = prefs.language, list = prefs.playView === "list";
  const [picked, setPicked] = useState<number | null>(null), [panel, setPanel] = useState<Zone | "library" | null>(null), [detail, setDetail] = useState<Card | null>(null);
  // Lo que enseña «Más acciones» no cambia mientras el panel se cierra, aunque la carta ya se haya movido.
  const [more, setMore] = useState<{ id: number; at: Zone; acts: Act[] } | null>(null);
  const cardOf = (id: number) => all[id].card, name = (id: number) => shortName(cardOf(id), lang);
  const at = picked === null ? undefined : zoneOf(game, picked), sel = picked !== null && (at === "hand" || at === "table") ? picked : null, acts = sel === null ? [] : actsFor(game, sel, cardOf(sel));
  // Con la mano llena, la recién robada queda a la vista.
  const hand = useRef<HTMLUListElement>(null);
  useEffect(() => { if (game.fresh.length) hand.current?.scrollTo({ left: hand.current.scrollWidth }); }, [game]);
  const act = (a: Act) => { setPicked(null); put(a.run(game)); };
  // Un toque elige la carta; el segundo hace lo habitual: jugarla o girarla.
  const tap = (id: number) => (sel === id ? act(acts[0]) : setPicked(id));
  const lands = game.table.filter((id) => isLand(cardOf(id))), rest = game.table.filter((id) => !isLand(cardOf(id)));
  const next = nextAmong(game), nextLand = next.length ? next.filter((id) => isLand(cardOf(id))).length / next.length : 0, empty = !game.library.length;
  const got = game.fresh.length ? `Has robado ${name(game.fresh[0])}.` : game.turn === 1 && !game.back && !drawsFirstTurn(setup) ? "Empiezas tú: en tu primer turno no robas." : "";
  const chance = empty ? "No quedan cartas. En una partida, robar ahora te haría perder." : game.raised > 0 ? `La próxima es ${name(next[0])}: la dejaste arriba.` : next.length === 1 && game.sunk > 0 ? `La próxima es ${name(next[0])}, de las que dejaste al fondo.` : null;
  const zone = (z: Zone | "library", label: string, n: number) => <button type="button" onClick={() => setPanel(z)} className="flex min-w-0 flex-1 flex-col items-center py-2 -outline-offset-2 transition-colors hover:bg-foreground/5 active:bg-foreground/10"><b className="text-lg leading-6 font-semibold">{num(n)}</b><span className="max-w-full truncate text-xs text-muted-foreground">{label}</span></button>;
  const bar = (
    <><Button variant="outline" size="icon" aria-label="Deshacer" disabled={!game.back} onClick={() => { setPicked(null); put(game.back!); }}><Undo2 size={20} strokeWidth={1.75} /></Button>
      <Button variant="outline" className="flex-1 md:flex-none" disabled={empty} onClick={() => { setPicked(null); put(draw(game)); }}>Robar</Button>
      <Button className="flex-[2] md:flex-none" onClick={() => { setPicked(null); put(nextTurn(game)); }}>Siguiente turno</Button></>
  );
  const quick = acts.find((a) => a.label === "Al cementerio");

  return (
    <div className="table-play flex flex-col gap-3 md:grid md:grid-cols-[minmax(0,1fr)_15rem] md:gap-8">
      <div className="flex min-w-0 flex-col gap-3">
        <h1 className="sr-only">Mesa de pruebas</h1>
        <div className="zones glass flex divide-x divide-border overflow-hidden rounded-xl">
          <span className="flex min-w-0 flex-1 flex-col items-center py-2"><b className="text-lg leading-6 font-semibold">{num(game.turn)}</b><span className="text-xs text-muted-foreground">Turno</span></span>
          {zone("library", "Biblioteca", game.library.length)}{zone("grave", "Cementerio", game.grave.length)}{zone("exile", "Exilio", game.exile.length)}{game.chiefs > 0 && zone("command", "Mando", game.command.length)}
        </div>
        <section aria-label="Mesa" className={cn("board flex flex-col gap-4 rounded-xl border bg-card/60", list ? "min-h-24 px-3 py-1" : "min-h-64 justify-around px-2 py-4 md:min-h-80")}>
          {!game.table.length ? <p className="m-auto px-6 text-center text-sm text-muted-foreground">Toca una carta de tu mano y luego «Jugar».</p>
            : list ? <Rows ids={[...rest, ...lands]} game={game} cardOf={cardOf} name={name} sel={sel} onTap={tap} />
              : <>{rest.length > 0 && <Spread ids={rest} width={rest.length <= 4 ? 4.75 : rest.length <= 10 ? 3.75 : 3} wide={7} {...{ game, cardOf, name, sel, lang }} onTap={tap} />}{lands.length > 0 && <Spread ids={lands} width={lands.length <= 12 ? 3 : 2.5} wide={5} {...{ game, cardOf, name, sel, lang }} onTap={tap} />}</>}
        </section>
        <section aria-label="Mano" className="flex min-w-0 flex-col gap-1">
          <p className="hand-text text-sm text-muted-foreground" role="status">{game.hand.length ? `Tu mano, ${plural(game.hand.length, "carta", "cartas")}.` : "Tu mano está vacía."} {got}</p>
          {list ? <Rows ids={game.hand} game={game} cardOf={cardOf} name={name} sel={sel} onTap={tap} hand />
            : <ul ref={hand} className="hand flex overflow-x-auto px-1 pt-3 pb-2 [scrollbar-width:none]">{game.hand.map((id) => (
              <li key={id} className="min-w-7 shrink basis-[5.75rem] first:ml-auto last:mr-auto last:shrink-0 md:basis-[7.5rem]"><button type="button" aria-pressed={sel === id} aria-label={`${name(id)}${game.fresh.includes(id) ? ", recién robada" : ""}`} onClick={() => tap(id)}
                className={cn("relative block w-21 rounded-[4.75%/3.4%] transition-transform md:w-28", sel === id && "z-10 -translate-y-2 ring-2 ring-primary", game.fresh.includes(id) && sel !== id && "ring-2 ring-primary/70")}><CardImage card={cardOf(id)} lang={lang} /></button></li>
            ))}</ul>}
        </section>
        <p className="chance text-sm text-muted-foreground md:hidden">{chance ?? <><b className="font-medium text-foreground">{pct(nextLand)}</b> de que la próxima sea tierra.</>}</p>
        <div className="actions sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 -mx-4 border-t bg-background/90 p-4 backdrop-blur-xl md:bottom-0 md:mx-0 md:border-0 md:bg-background md:px-0 md:py-3 md:backdrop-blur-none">
          <div className={cn("gap-2", sel === null ? "flex" : "hidden md:flex")}>{bar}</div>
          {sel !== null && <div className="card-actions flex gap-2 md:hidden"><Button variant="outline" size="icon" aria-label="Soltar la carta" onClick={() => setPicked(null)}><X size={20} strokeWidth={1.75} /></Button>
            {quick && <Button variant="outline" className="flex-1 px-2" onClick={() => act(quick)}>{quick.label}</Button>}<Button variant="outline" size="icon" aria-label="Más acciones" onClick={() => setMore({ id: sel, at: at!, acts })}><Ellipsis size={20} strokeWidth={1.75} /></Button><Button className="flex-1" onClick={() => act(acts[0])}>{acts[0].label}</Button></div>}
        </div>
      </div>
      <aside className="sticky top-6 hidden flex-col gap-6 self-start md:flex">
        <section className="flex flex-col gap-1"><h2>La próxima carta</h2>{chance ? <p className="text-sm text-muted-foreground">{chance}</p> : <><p className="text-3xl leading-10 font-semibold">{pct(nextLand)}</p><p className="text-sm text-muted-foreground">de que sea tierra.</p></>}</section>
        <section className="side flex flex-col gap-3 border-t pt-6">{sel === null ? <p className="text-sm text-muted-foreground">Toca una carta para ver qué hacer con ella. Con dos toques se juega o se gira.</p> : <><h2>{name(sel)}</h2><Moves acts={acts} onAct={act} onDetail={() => setDetail(cardOf(sel))} /></>}</section>
      </aside>
      {more && <Panel title={name(more.id)} description={NAMES[more.at]} onClose={() => setMore(null)}><Moves acts={more.acts} onAct={(a) => { act(a); window.history.back(); }} onDetail={() => { window.history.back(); setTimeout(() => setDetail(cardOf(more.id)), 400); }} /></Panel>}
      {panel === "library" && <Library game={game} all={all} put={put} onClose={() => setPanel(null)} />}
      {panel && panel !== "library" && <Pile key={panel} zone={panel} game={game} all={all} put={put} onClose={() => setPanel(null)} onDetail={(c) => { window.history.back(); setTimeout(() => setDetail(c), 400); }} />}
      {detail && <CardPanel card={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

const Moves = ({ acts, onAct, onDetail }: { acts: Act[]; onAct: (a: Act) => void; onDetail: () => void }) => (
  <div className="moves flex w-full flex-col gap-2">{acts.map((a, i) => <Button key={a.label} variant={i ? "outline" : "default"} onClick={() => onAct(a)}>{a.label}</Button>)}<Button variant="ghost" className="text-foreground" onClick={onDetail}>Ver la ficha</Button></div>
);

interface Shown { ids: number[]; game: Game; cardOf: (id: number) => Card; name: (id: number) => string; sel: number | null; onTap: (id: number) => void }
/** Cartas en la mesa. Las giradas se tumban y dejan su hueco a los lados. */
const Spread = ({ ids, game, cardOf, name, sel, onTap, width, wide, lang }: Shown & { width: number; wide: number; lang: string }) => (
  <ul className="spread flex flex-wrap items-center justify-center gap-2 md:gap-3" style={{ "--w": `${width}rem`, "--wide": `${wide}rem` } as React.CSSProperties}>{ids.map((id) => { const down = game.tapped.includes(id), back = game.turned.includes(id); return (
    <li key={id} className={cn("w-(--w) transition-[margin] duration-200 md:w-(--wide)", down && "mx-[calc(var(--w)*.2)] md:mx-[calc(var(--wide)*.2)]")}><button type="button" aria-pressed={sel === id} aria-label={`${name(id)}${down ? ", girada" : ""}${back ? ", por detrás" : ""}`} onClick={() => onTap(id)}
      className={cn("block w-full rounded-[4.75%/3.4%] transition-transform duration-200", down && "rotate-90", sel === id && "ring-2 ring-primary ring-offset-2 ring-offset-background")}><CardImage card={cardOf(id)} lang={lang} face={back ? "back" : "front"} className={cn(down && "opacity-70")} /></button></li>
  ); })}</ul>
);
const Rows = ({ ids, game, cardOf, name, sel, onTap, hand }: Shown & { hand?: boolean }) => (
  <ul className={hand ? "hand" : "spread"}>{ids.map((id) => { const down = game.tapped.includes(id), note = down ? "Girada" : game.turned.includes(id) ? "Por detrás" : game.fresh.includes(id) ? "Recién robada" : ""; return (
    <li key={id} className="border-b last:border-0"><button type="button" aria-pressed={sel === id} aria-label={`${name(id)}${note && `, ${note.toLowerCase()}`}`} onClick={() => onTap(id)} className={cn("flex min-h-11 w-full items-center gap-3 rounded-md px-1 py-1.5 text-left transition-colors hover:bg-muted/60 active:bg-muted", sel === id && "bg-muted")}>
      <span className={cn("min-w-0 flex-1", down && "text-muted-foreground")}><span className="block truncate text-sm font-medium">{name(id)}</span>{note && <span className="block text-xs text-primary">{note}</span>}</span><ManaCost cost={cardOf(id).mana_cost?.split(" // ")[0]} /></button></li>
  ); })}</ul>
);

/** Cementerio, exilio o zona de mando. Las últimas en llegar, primero. */
function Pile({ zone, game, all, put, onClose, onDetail }: { zone: Zone; game: Game; all: DeckRow[]; put: (g: Game) => void; onClose: () => void; onDetail: (c: Card) => void }) {
  const { prefs } = useStore(), [picked, setPicked] = useState<number | null>(null), ids = [...game[zone]].reverse(), sel = picked !== null && game[zone].includes(picked) ? picked : null;
  return (
    <Panel title={NAMES[zone]} description={ids.length ? `${plural(ids.length, "carta", "cartas")}. Toca una para moverla.` : undefined} onClose={onClose}>
      {!ids.length ? <p className="py-6 text-center text-sm text-muted-foreground">No hay ninguna carta.</p> : <div className="flex flex-col gap-4">
        <ul className="pile grid grid-cols-4 gap-2 md:grid-cols-3">{ids.map((id) => <li key={id}><button type="button" aria-pressed={sel === id} aria-label={shortName(all[id].card, prefs.language)} onClick={() => setPicked(sel === id ? null : id)} className={cn("block w-full rounded-[4.75%/3.4%]", sel === id && "ring-2 ring-primary ring-offset-2 ring-offset-background")}><CardImage card={all[id].card} lang={prefs.language} /></button></li>)}</ul>
        {sel !== null && <><p className="font-medium">{shortName(all[sel].card, prefs.language)}</p><Moves acts={actsFor(game, sel, all[sel].card)} onAct={(a) => { setPicked(null); put(a.run(game)); }} onDetail={() => onDetail(all[sel].card)} /></>}</div>}
    </Panel>
  );
}

const TAKE: [string, Zone][] = [["A la mano", "hand"], ["A la mesa", "table"], ["Al cementerio", "grave"], ["Al exilio", "exile"]];
/** Lo que queda en la biblioteca, sin decir en qué orden. Se puede buscar una carta, y después se baraja. */
function Library({ game, all, put, onClose }: { game: Game; all: DeckRow[]; put: (g: Game) => void; onClose: () => void }) {
  const { prefs } = useStore(), [open, setOpen] = useState<string | null>(null), next = nextAmong(game);
  const rows = new Map<string, { card: Card; ids: number[]; top: number; placed: string[] }>();
  game.library.forEach((id, i) => {
    const c = all[id].card, r = rows.get(cardKey(c)) ?? { card: c, ids: [], top: 0, placed: [] };
    r.ids.push(id);
    if (next.includes(id)) r.top++;
    if (i < game.raised) r.placed.push("arriba"); else if (i >= game.library.length - game.sunk) r.placed.push("al fondo");
    rows.set(cardKey(c), r);
  });
  const sorted = [...rows.values()].sort((a, b) => b.ids.length - a.ids.length || shortName(a.card, prefs.language).localeCompare(shortName(b.card, prefs.language), "es"));
  const placed = [game.raised && `${num(game.raised)} arriba`, game.sunk && `${num(game.sunk)} al fondo`].filter(Boolean).join(" y ");
  return (
    <Panel title="Biblioteca" description={game.library.length ? `${plural(game.library.length, "carta", "cartas")}.${placed ? ` Has dejado ${placed}.` : ""} A la derecha, la probabilidad de que sea la próxima.` : "No quedan cartas."} onClose={onClose}
      footer={game.library.length > 0 && <><Button variant="outline" className="flex-1 px-2" onClick={() => put(mix(game))}>Barajar</Button><Button variant="outline" className="flex-1 px-2" onClick={() => put(mill(game))}>Una al cementerio</Button></>}>
      <ul className="remaining">{sorted.map(({ card, ids, top, placed: where }) => { const k = cardKey(card), on = open === k; return (
        <li key={k} className="border-b text-sm last:border-0"><button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : k)} className="flex min-h-11 w-full items-center gap-3 rounded-md py-2 text-left transition-colors hover:bg-muted/60 active:bg-muted"><b className="w-6 shrink-0 text-right font-semibold">{ids.length}</b>
          <span className="min-w-0 flex-1"><span className="block truncate">{shortName(card, prefs.language)}</span>{where.length > 0 && <span className="block text-xs text-muted-foreground">{where.length === ids.length ? where.length === 1 ? where[0] === "arriba" ? "Arriba" : "Al fondo" : [...new Set(where)].join(" y ").replace(/^a/, "A") : `${where.length} ${[...new Set(where)].join(" y ")}`}</span>}</span><span className="shrink-0 text-muted-foreground">{pct(top / next.length)}</span></button>
          {on && <div className="grid grid-cols-2 gap-2 pt-1 pb-3">{TAKE.map(([label, zone]) => <Button key={zone} variant="outline" onClick={() => { put(move(game, ids[0], zone)); setOpen(null); }}>{label}</Button>)}<p className="col-span-2 text-xs text-muted-foreground">Después de buscar una carta, la biblioteca se baraja.</p></div>}</li>
      ); })}</ul>
    </Panel>
  );
}
