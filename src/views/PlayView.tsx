import { useCallback, useMemo, useState } from "react";
import { ArrowDownToLine, ChevronLeft, Hand as HandIcon, List, RotateCcw, SearchX, SlidersHorizontal, SquareStack, Undo2 } from "lucide-react";
import type { Card } from "../lib/api";
import { num, plural } from "../lib/cards";
import { cn } from "../lib/cn";
import { cardKey, isLand, review, shortName, useDecks, type Deck, type DeckRow } from "../lib/decks";
import { between, canMulligan, deal, draw, drawsFirstTurn, HAND, keep, mulligan, nextTurn, toBottom, unknownTop, type Game, type Setup } from "../lib/simulator";
import { useStore } from "../lib/store";
import { CardImage } from "../components/CardList";
import { CardPanel } from "../components/CardPanel";
import { DeckOdds, pct } from "../components/DeckOdds";
import { ManaCost } from "../components/Mana";
import { Button } from "../components/ui/button";
import { Empty, Notice, RowsSkeleton } from "../components/ui/display";
import { Segmented } from "../components/ui/fields";
import { Panel } from "../components/ui/panel";

export function PlayView({ id }: { id: string }) {
  const { decks, error, reload } = useDecks(), deck = decks?.find((d) => d.id === id);
  if (deck) return <Play deck={deck} />;
  if (error) return <Notice>{error}<Button variant="outline" onClick={() => void reload()}>Reintentar</Button></Notice>;
  if (!decks) return <RowsSkeleton />;
  return <Empty icon={<SearchX size={32} strokeWidth={1.5} />} title="No encuentro ese mazo" text="Puede que lo hayas borrado."><Button asChild><a href="#/mazos">Ver mazos</a></Button></Empty>;
}

/** La prueba sigue ahí al ir a otra pantalla. Se pierde al cerrar la app o si cambia el mazo. */
const games = new Map<string, { list: string; game: Game }>();

function Play({ deck }: { deck: Deck }) {
  const { prefs, setPrefs } = useStore(), commander = deck.format === "commander";
  const setup = useMemo<Setup>(() => ({ players: commander ? prefs.playersCommander : prefs.players, first: prefs.playFirst }), [commander, prefs.playersCommander, prefs.players, prefs.playFirst]);
  // Una entrada por copia: el número de cada carta de la prueba es su sitio en esta lista.
  const copies = useMemo(() => deck.cards.filter((r) => r.board === "main").flatMap((r) => Array.from({ length: r.quantity }, () => r)), [deck.cards]);
  const list = deck.cards.filter((r) => r.board === "main").map((r) => `${r.card.id}:${r.quantity}`).sort().join();
  const [, repaint] = useState(0), [tab, setTab] = useState<"play" | "odds">("play"), [config, setConfig] = useState(false);
  const put = useCallback((game: Game) => { games.set(deck.id, { list, game }); repaint((n) => n + 1); }, [deck.id, list]);
  if (games.get(deck.id)?.list !== list) games.set(deck.id, { list, game: deal(copies.length) });
  const game = games.get(deck.id)!.game, check = review(deck, prefs.language), chiefs = deck.cards.filter((r) => r.board === "commander");
  const change = (p: Partial<Setup>) => {
    setPrefs({ ...(p.players && (commander ? { playersCommander: p.players } : { players: p.players })), ...(p.first !== undefined && { playFirst: p.first }) });
    if (game.turn > 0 || game.mulligans > 0) put(deal(copies.length));
  };

  const back = <a href={`#/mazos/${deck.id}`} className="-ml-2 inline-flex h-11 max-w-full items-center gap-1 self-start rounded-md px-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground active:bg-muted"><ChevronLeft size={20} strokeWidth={1.75} className="shrink-0" /><span className="truncate">{deck.name}</span></a>;
  if (!copies.length) return <div className="flex flex-col gap-4">{back}<Empty icon={<SquareStack size={32} strokeWidth={1.5} />} title="Este mazo está vacío" text="Añade cartas y podrás probar manos."><Button asChild><a href={`#/mazos/${deck.id}`}>Ir al mazo</a></Button></Empty></div>;

  const game_ = `${plural(copies.length, "carta", "cartas")}${chiefs.length ? ` y ${chiefs.length === 1 ? "tu comandante" : "tus comandantes"}` : ""}, ${setup.players === 2 ? "dos jugadores" : "tres jugadores o más"}, ${setup.first ? "empiezas tú" : "empieza otro"}.`;
  const settings = <Button variant="ghost" className="-mr-3 px-3 text-foreground" onClick={() => setConfig(true)}><SlidersHorizontal size={18} strokeWidth={1.75} />Partida</Button>;
  return (
    <div className="play flex max-w-4xl flex-col gap-4">
      {back}
      <Segmented label="Apartado" className="play-tabs -mt-2 md:max-w-sm" value={tab} onValue={setTab} options={[{ id: "play", label: "Probar" }, { id: "odds", label: "Probabilidades" }]} />
      {check.goal > 0 && check.size < check.goal && <p className="incomplete rounded-md border bg-card p-3 text-sm">A este mazo le {check.goal - check.size === 1 ? "falta 1 carta" : `faltan ${num(check.goal - check.size)} cartas`} para llegar a {check.goal}. Todo sale con las que tiene ahora.</p>}
      {tab === "odds" ? <DeckOdds deck={deck} copies={copies} setup={setup} about={game_} settings={settings} />
        : game.turn === 0 ? <Opening game={game} copies={copies} setup={setup} about={game_} settings={settings} put={put} /> : <Drawing game={game} copies={copies} setup={setup} settings={settings} put={put} />}
      {config && <Panel title="Partida" description="Es una prueba de manos y robos: no hay rival ni se aplican las reglas de cada carta." onClose={() => setConfig(false)}>
        <div className="flex flex-col gap-6">
          <Choice label="Jugadores"><Segmented label="Jugadores" value={String(setup.players) as "2" | "4"} onValue={(v) => change({ players: Number(v) as 2 | 4 })} options={[{ id: "2", label: "Dos" }, { id: "4", label: "Tres o más" }]} /></Choice>
          <Choice label="Quién empieza"><Segmented label="Quién empieza" value={setup.first ? "yo" : "otro"} onValue={(v) => change({ first: v === "yo" })} options={[{ id: "yo", label: "Yo" }, { id: "otro", label: "Otro" }]} /></Choice>
          <Choice label="Ver las cartas como"><Segmented label="Ver las cartas como" value={prefs.playView} onValue={(playView) => setPrefs({ playView })} options={[{ id: "visual", label: "Imágenes" }, { id: "list", label: "Lista" }]} /></Choice>
          <p className="text-sm text-muted-foreground">Con dos jugadores, quien empieza no roba en su primer turno. Con tres o más roban todos y el primer mulligan es gratis. Si cambias los jugadores o quién empieza a media prueba, se reparte otra mano.</p>
        </div>
      </Panel>}
    </div>
  );
}
const Choice = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="flex flex-col gap-2 text-sm text-muted-foreground">{label}{children}</div>;

const Title = ({ title, text, children }: { title: string; text: string; children: React.ReactNode }) => (
  <div className="mt-2 flex items-start justify-between gap-4"><div className="min-w-0"><h1>{title}</h1><p className="mt-1 text-sm text-muted-foreground">{text}</p></div>{children}</div>
);
/** «3 tierras y 4 hechizos». */
function mix(cards: DeckRow[]): string {
  const lands = cards.filter((r) => isLand(r.card)).length, rest = cards.length - lands, a = plural(lands, "tierra", "tierras"), b = plural(rest, "hechizo", "hechizos");
  return !lands ? `Ninguna tierra y ${b}` : !rest ? `${a} y ningún hechizo` : `${a} y ${b}`;
}

/** Las cartas de la mano, en imágenes o en lista. */
function Cards({ ids, copies, marked, onPick, badge, fresh }: { ids: number[]; copies: DeckRow[]; marked?: number[]; onPick: (id: number) => void; badge?: string; fresh?: number[] }) {
  const { prefs } = useStore(), lang = prefs.language;
  const label = (id: number) => `${shortName(copies[id].card, lang)}${marked?.includes(id) ? ", va al fondo" : fresh?.includes(id) ? ", recién robada" : ""}`;
  if (prefs.playView === "list") return (
    <ul className="hand">{ids.map((id) => { const c = copies[id].card, on = marked?.includes(id); return (
      <li key={id} className="border-b last:border-0"><button type="button" aria-pressed={marked && on} aria-label={label(id)} onClick={() => onPick(id)} className={cn("flex min-h-12 w-full items-center gap-3 rounded-md px-1 py-2 text-left transition-colors hover:bg-muted/60 active:bg-muted", on && "text-muted-foreground")}>
        <span className="min-w-0 flex-1"><span className={cn("block truncate font-medium", on && "line-through")}>{shortName(c, lang)}</span>{(on || fresh?.includes(id)) && <span className="block text-xs text-primary">{on ? badge : "Recién robada"}</span>}</span><ManaCost cost={c.mana_cost?.split(" // ")[0]} />{on && <ArrowDownToLine size={18} strokeWidth={1.75} className="text-primary" />}</button></li>
    ); })}</ul>
  );
  return (
    <ul className="hand grid grid-cols-4 gap-2 md:grid-cols-7 md:gap-3">{ids.map((id) => { const on = marked?.includes(id); return (
      <li key={id} className="relative"><button type="button" aria-pressed={marked && on} aria-label={label(id)} onClick={() => onPick(id)}
        className={cn("block w-full rounded-[4.75%/3.4%] transition-shadow active:scale-[.98]", (on || fresh?.includes(id)) && "ring-2 ring-primary ring-offset-2 ring-offset-background")}><CardImage card={copies[id].card} lang={lang} className={cn("transition-opacity", on && "opacity-35")} /></button>
        {on && <span className="pointer-events-none absolute inset-0 m-auto grid size-9 place-items-center rounded-full bg-primary text-primary-foreground" aria-hidden="true"><ArrowDownToLine size={18} strokeWidth={2} /></span>}</li>
    ); })}</ul>
  );
}

const ORDINAL = ["", "Primer", "Segundo", "Tercer", "Cuarto", "Quinto", "Sexto", "Séptimo"];
function Opening({ game, copies, setup, about, settings, put }: { game: Game; copies: DeckRow[]; setup: Setup; about: string; settings: React.ReactNode; put: (g: Game) => void }) {
  const [sink, setSink] = useState<number[]>([]), [detail, setDetail] = useState<Card | null>(null);
  const need = Math.min(toBottom(game.mulligans, setup.players), game.hand.length), chosen = sink.filter((id) => game.hand.includes(id)), left = need - chosen.length;
  const lands = copies.filter((r) => isLand(r.card)).length, ok = between(copies.length, lands, game.hand.length, 2, 4), stay = game.hand.filter((id) => !chosen.includes(id));
  const go = (g: Game) => { setSink([]); put(g); };
  // Si ya están elegidas todas, tocar otra cambia la última.
  const toggle = (id: number) => setSink(chosen.includes(id) ? chosen.filter((x) => x !== id) : left > 0 ? [...chosen, id] : [...chosen.slice(0, -1), id]);
  const title = need > 0 ? `${need === 1 ? "Una" : num(need)} al fondo` : game.mulligans ? "Otra mano" : "Mano inicial";
  const text = need > 0 ? `${ORDINAL[game.mulligans]} mulligan: robas siete y dejas ${need === 1 ? "una" : num(need)}. Toca ${need === 1 ? "la que no quieras" : "las que no quieras"}.` : game.mulligans ? "El primer mulligan es gratis con tres jugadores o más." : about;
  return (
    <div className="opening flex flex-col gap-4">
      <Title title={title} text={text}>{settings}</Title>
      <Cards ids={game.hand} copies={copies} marked={need > 0 ? chosen : undefined} badge="Va al fondo" onPick={(id) => (need > 0 ? toggle(id) : setDetail(copies[id].card))} />
      <p className="summary text-sm" role="status">{need > 0 ? left > 0 ? `Elige ${left === need ? num(need) : `${num(left)} más`}.` : `Te quedas con ${plural(stay.length, "carta", "cartas")}: ${mix(stay.map((id) => copies[id])).replace(/^N/, "n")}.`
        : <>{mix(game.hand.map((id) => copies[id]))}. {lands > 0 && game.hand.length === HAND && <span className="text-muted-foreground">Con {lands === 1 ? "tu única tierra" : `tus ${num(lands)} tierras`}, el {pct(ok)} de las manos trae entre 2 y 4.</span>}</>}</p>
      <div className="mt-2 grid grid-cols-2 gap-2 md:flex">
        <Button className="col-span-2" disabled={left > 0} onClick={() => go(keep(game, chosen, setup))}>{need > 0 ? need === 1 ? "Dejarla al fondo y jugar" : "Dejarlas al fondo y jugar" : "Me la quedo"}</Button>
        <Button variant="outline" disabled={!canMulligan(game, setup)} onClick={() => go(mulligan(game))}>{game.mulligans ? "Otro mulligan" : "Mulligan"}</Button>
        <Button variant="outline" onClick={() => go(deal(copies.length))}><RotateCcw size={18} strokeWidth={1.75} />Empezar de nuevo</Button>
      </div>
      {detail && <CardPanel card={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

const Zone = ({ label, n }: { label: string; n: number }) => <span className="flex min-w-0 flex-1 flex-col items-center py-2"><b className="text-lg leading-6 font-semibold">{num(n)}</b><span className="truncate text-xs text-muted-foreground">{label}</span></span>;
function Drawing({ game, copies, setup, settings, put }: { game: Game; copies: DeckRow[]; setup: Setup; settings: React.ReactNode; put: (g: Game) => void }) {
  const { prefs } = useStore(), [detail, setDetail] = useState<Card | null>(null), [rest, setRest] = useState(false);
  const seen = game.hand.map((id) => copies[id]), lands = seen.filter((r) => isLand(r.card)).length, next = unknownTop(game), known = game.library.length > 0 && game.library.length <= game.sunk, nextLands = next.filter((i) => isLand(copies[i].card)).length;
  const got = game.fresh.map((id) => shortName(copies[id].card, prefs.language)), empty = game.library.length === 0;
  const text = got.length ? `Has robado ${got[0]}.` : game.turn === 1 && !drawsFirstTurn(setup) ? "Empiezas tú: en tu primer turno no robas." : empty ? "No quedaban cartas por robar." : "";
  return (
    <div className="drawing flex flex-col gap-4">
      <Title title={`Turno ${game.turn}`} text={text}>{settings}</Title>
      <div className="zones glass flex divide-x divide-border rounded-xl"><Zone label="Cartas vistas" n={game.hand.length} /><Zone label="Tierras" n={lands} /><Zone label="Hechizos" n={seen.length - lands} /><Zone label="Biblioteca" n={game.library.length} /></div>
      <Cards ids={game.hand} copies={copies} fresh={game.fresh} onPick={(id) => setDetail(copies[id].card)} />
      <p className="summary text-sm text-muted-foreground" role="status">{empty ? "No quedan cartas en la biblioteca. En una partida, robar ahora te haría perder." : known ? "Solo quedan las que dejaste al fondo." : <><b className="font-medium text-foreground">{pct(nextLands / next.length)}</b> de que la próxima sea tierra.</>}</p>
      <div className="-mx-3 -mt-2 flex flex-wrap">{!empty && <Button variant="ghost" className="px-3 text-foreground" onClick={() => setRest(true)}><List size={18} strokeWidth={1.75} />Qué queda</Button>}
        <Button variant="ghost" className="px-3 text-foreground" onClick={() => put(deal(copies.length))}><HandIcon size={18} strokeWidth={1.75} />Probar otra mano</Button></div>
      {/* En el móvil, siempre a mano aunque haya muchas cartas. */}
      <div className="actions sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 -mx-4 flex gap-2 border-t bg-background/90 p-4 backdrop-blur-xl md:static md:mx-0 md:border-0 md:bg-transparent md:p-0">
        <Button variant="outline" size="icon" aria-label="Deshacer" disabled={!game.back} onClick={() => put(game.back!)}><Undo2 size={20} strokeWidth={1.75} /></Button>
        <Button variant="outline" className="flex-1 md:flex-none" disabled={empty} onClick={() => put(draw(game))}>Robar otra</Button>
        <Button className="flex-[2] md:flex-none" disabled={empty} onClick={() => put(nextTurn(game))}>Siguiente turno</Button>
      </div>
      {detail && <CardPanel card={detail} onClose={() => setDetail(null)} />}
      {rest && <Remaining game={game} copies={copies} onClose={() => setRest(false)} />}
    </div>
  );
}

/** Las cartas que siguen en la biblioteca, sin decir en qué orden. */
function Remaining({ game, copies, onClose }: { game: Game; copies: DeckRow[]; onClose: () => void }) {
  const { prefs } = useStore(), next = unknownTop(game), sunk = game.library.slice(game.library.length - game.sunk);
  const rows = new Map<string, { card: Card; n: number; top: number }>();
  for (const id of game.library) { const c = copies[id].card, r = rows.get(cardKey(c)) ?? { card: c, n: 0, top: 0 }; r.n++; if (next.includes(id)) r.top++; rows.set(cardKey(c), r); }
  const sorted = [...rows.values()].sort((a, b) => b.n - a.n || shortName(a.card, prefs.language).localeCompare(shortName(b.card, prefs.language), "es"));
  return (
    <Panel title="Qué queda en la biblioteca" description={`${plural(game.library.length, "carta", "cartas")} en la biblioteca${game.sunk ? `, ${num(game.sunk)} al fondo` : ""}. A la derecha, la probabilidad de que sea la próxima.`} onClose={onClose}>
      <ul className="remaining">{sorted.map(({ card, n, top }) => <li key={card.id} className="flex min-h-11 items-center gap-3 border-b py-2 text-sm last:border-0"><b className="w-6 shrink-0 text-right font-semibold">{n}</b><span className="min-w-0 flex-1"><span className="block truncate">{shortName(card, prefs.language)}</span>{sunk.some((id) => cardKey(copies[id].card) === cardKey(card)) && <span className="block text-xs text-muted-foreground">{n === 1 ? "Al fondo" : "Alguna al fondo"}</span>}</span><span className="shrink-0 text-muted-foreground">{pct(top / next.length)}</span></li>)}</ul>
    </Panel>
  );
}
