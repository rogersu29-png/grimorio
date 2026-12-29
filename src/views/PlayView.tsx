import { useCallback, useMemo, useState } from "react";
import { ArrowDownToLine, ChevronLeft, RotateCcw, SearchX, SlidersHorizontal, SquareStack } from "lucide-react";
import { toast } from "sonner";
import type { Card } from "../lib/api";
import { num, plural } from "../lib/cards";
import { cn } from "../lib/cn";
import { isLand, review, shortName, useDecks, type Deck, type DeckRow } from "../lib/decks";
import { between, canMulligan, deal, HAND, keep, mulligan, toBottom, type Game, type Setup } from "../lib/simulator";
import { useStore } from "../lib/store";
import { CardImage } from "../components/CardList";
import { CardPanel } from "../components/CardPanel";
import { DeckOdds, pct } from "../components/DeckOdds";
import { ManaCost } from "../components/Mana";
import { PlayTable } from "../components/PlayTable";
import { Button } from "../components/ui/button";
import { Empty, Notice, RowsSkeleton } from "../components/ui/display";
import { Segmented } from "../components/ui/fields";
import { Panel } from "../components/ui/panel";

/** «fromDeck»: se ha llegado desde la ficha del mazo y ahí se vuelve. */
export function PlayView({ id, fromDeck }: { id: string; fromDeck: boolean }) {
  const { decks, error, reload } = useDecks(), deck = decks?.find((d) => d.id === id);
  if (deck) return <Play deck={deck} fromDeck={fromDeck} />;
  if (error) return <Notice>{error}<Button variant="outline" onClick={() => void reload()}>Reintentar</Button></Notice>;
  if (!decks) return <RowsSkeleton />;
  return <Empty icon={<SearchX size={32} strokeWidth={1.5} />} title="No encuentro ese mazo" text="Puede que lo hayas borrado."><Button asChild><a href="#/mazos">Ver mazos</a></Button></Empty>;
}

/** La prueba sigue ahí al ir a otra pantalla. Se pierde al cerrar la app o si cambia el mazo. */
const games = new Map<string, { list: string; game: Game }>();

const listOf = (deck: Deck) => deck.cards.filter((r) => r.board !== "side").map((r) => `${r.board}:${r.card.id}:${r.quantity}`).sort().join();
/** En qué turno se dejó la prueba de un mazo. 0: no hay ninguna a medias. */
export const turnOf = (deck: Deck) => { const g = games.get(deck.id); return g && g.list === listOf(deck) ? g.game.turn : 0; };

function Play({ deck, fromDeck }: { deck: Deck; fromDeck: boolean }) {
  const { prefs, setPrefs } = useStore(), commander = deck.format === "commander";
  const setup = useMemo<Setup>(() => ({ players: commander ? prefs.playersCommander : prefs.players, first: prefs.playFirst }), [commander, prefs.playersCommander, prefs.players, prefs.playFirst]);
  // Una entrada por copia: el número de cada carta de la prueba es su sitio en esta lista.
  const copies = useMemo(() => deck.cards.filter((r) => r.board === "main").flatMap((r) => Array.from({ length: r.quantity }, () => r)), [deck.cards]);
  const chiefs = useMemo(() => deck.cards.filter((r) => r.board === "commander"), [deck.cards]), all = useMemo(() => [...copies, ...chiefs], [copies, chiefs]);
  const list = listOf(deck);
  const [, repaint] = useState(0), [tab, setTab] = useState<"play" | "odds">("play"), [config, setConfig] = useState(false);
  const put = useCallback((game: Game) => { games.set(deck.id, { list, game }); repaint((n) => n + 1); }, [deck.id, list]);
  if (games.get(deck.id)?.list !== list) games.set(deck.id, { list, game: deal(copies.length, chiefs.length) });
  const game = games.get(deck.id)!.game, check = review(deck, prefs.language), again = () => put(deal(copies.length, chiefs.length)), playing = tab === "play" && game.turn > 0;
  const change = (p: Partial<Setup>) => {
    setPrefs({ ...(p.players && (commander ? { playersCommander: p.players } : { players: p.players })), ...(p.first !== undefined && { playFirst: p.first }) });
    if (game.turn > 0 || game.mulligans > 0) again();
  };

  const back = <a href={fromDeck ? `#/mazos/${deck.id}` : "#/simulacion"} className="-ml-2 inline-flex h-11 min-w-0 max-w-full items-center gap-1 self-start rounded-md px-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground active:bg-muted"><ChevronLeft size={20} strokeWidth={1.75} className="shrink-0" /><span className="truncate">{fromDeck ? deck.name : `Simulación: ${deck.name}`}</span></a>;
  if (!copies.length) return <div className="flex flex-col gap-4">{back}<Empty icon={<SquareStack size={32} strokeWidth={1.5} />} title="Este mazo está vacío" text="Añade cartas y podrás probar manos."><Button asChild><a href={`#/mazos/${deck.id}`}>Ir al mazo</a></Button></Empty></div>;

  const game_ = `${plural(copies.length, "carta", "cartas")}${chiefs.length ? ` y ${chiefs.length === 1 ? "tu comandante" : "tus comandantes"}` : ""}, ${setup.players === 2 ? "dos jugadores" : "tres jugadores o más"}, ${setup.first ? "empiezas tú" : "empieza otro"}.`;
  const settings = <Button variant="ghost" className="-mr-3 px-3 text-foreground" onClick={() => setConfig(true)}><SlidersHorizontal size={18} strokeWidth={1.75} />Partida</Button>;
  return (
    <div className={cn("play flex flex-col gap-4", playing ? "max-w-6xl" : "max-w-4xl")}>
      {playing ? <div className="flex items-center justify-between gap-2">{back}<span className="-mr-2 flex shrink-0">
        <Button variant="ghost" size="icon" className="text-foreground" aria-label="Partida" onClick={() => setConfig(true)}><SlidersHorizontal size={18} strokeWidth={1.75} /></Button>
        <Button variant="ghost" className="px-2 text-foreground" onClick={() => { again(); toast("Otra mano", { position: "top-center", action: { label: "Volver a la anterior", onClick: () => put(game) } }); }}><RotateCcw size={18} strokeWidth={1.75} />De nuevo</Button></span></div> : back}
      <Segmented label="Apartado" className="play-tabs -mt-2 md:max-w-sm" value={tab} onValue={setTab} options={[{ id: "play", label: "Probar" }, { id: "odds", label: "Probabilidades" }]} />
      {check.goal > 0 && check.size < check.goal && <p className="incomplete rounded-md border bg-card p-3 text-sm">A este mazo le {check.goal - check.size === 1 ? "falta 1 carta" : `faltan ${num(check.goal - check.size)} cartas`} para llegar a {check.goal}. Todo sale con las que tiene ahora.</p>}
      {tab === "odds" ? <DeckOdds deck={deck} copies={copies} setup={setup} about={game_} settings={settings} />
        : game.turn === 0 ? <Opening game={game} copies={copies} setup={setup} about={game_} settings={settings} put={put} again={again} /> : <PlayTable game={game} all={all} setup={setup} put={put} />}
      {config && <Panel title="Partida" description="Es una mesa de pruebas: no hay rival ni se aplican las reglas de cada carta." onClose={() => setConfig(false)}>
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

/** La mano inicial, en imágenes o en lista. */
function Cards({ ids, copies, marked, onPick, badge }: { ids: number[]; copies: DeckRow[]; marked?: number[]; onPick: (id: number) => void; badge?: string }) {
  const { prefs } = useStore(), lang = prefs.language;
  const label = (id: number) => `${shortName(copies[id].card, lang)}${marked?.includes(id) ? ", va al fondo" : ""}`;
  if (prefs.playView === "list") return (
    <ul className="hand">{ids.map((id) => { const c = copies[id].card, on = marked?.includes(id); return (
      <li key={id} className="border-b last:border-0"><button type="button" aria-pressed={marked && on} aria-label={label(id)} onClick={() => onPick(id)} className={cn("flex min-h-12 w-full items-center gap-3 rounded-md px-1 py-2 text-left transition-colors hover:bg-muted/60 active:bg-muted", on && "text-muted-foreground")}>
        <span className="min-w-0 flex-1"><span className={cn("block truncate font-medium", on && "line-through")}>{shortName(c, lang)}</span>{on && <span className="block text-xs text-primary">{badge}</span>}</span><ManaCost cost={c.mana_cost?.split(" // ")[0]} />{on && <ArrowDownToLine size={18} strokeWidth={1.75} className="text-primary" />}</button></li>
    ); })}</ul>
  );
  return (
    <ul className="hand grid grid-cols-4 gap-2 md:grid-cols-7 md:gap-3">{ids.map((id) => { const on = marked?.includes(id); return (
      <li key={id} className="relative"><button type="button" aria-pressed={marked && on} aria-label={label(id)} onClick={() => onPick(id)}
        className={cn("block w-full rounded-[4.75%/3.4%] transition-shadow active:scale-[.98]", on && "ring-2 ring-primary ring-offset-2 ring-offset-background")}><CardImage card={copies[id].card} lang={lang} className={cn("transition-opacity", on && "opacity-35")} /></button>
        {on && <span className="pointer-events-none absolute inset-0 m-auto grid size-9 place-items-center rounded-full bg-primary text-primary-foreground" aria-hidden="true"><ArrowDownToLine size={18} strokeWidth={2} /></span>}</li>
    ); })}</ul>
  );
}

const ORDINAL = ["", "Primer", "Segundo", "Tercer", "Cuarto", "Quinto", "Sexto", "Séptimo"];
function Opening({ game, copies, setup, about, settings, put, again }: { game: Game; copies: DeckRow[]; setup: Setup; about: string; settings: React.ReactNode; put: (g: Game) => void; again: () => void }) {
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
        <Button variant="outline" onClick={() => { setSink([]); again(); }}><RotateCcw size={18} strokeWidth={1.75} />Empezar de nuevo</Button>
      </div>
      {detail && <CardPanel card={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}
