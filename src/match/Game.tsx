// La partida: lo que se elige antes de empezar y la mesa.
import { useCallback, useState, type CSSProperties } from "react";
import { LogOut } from "lucide-react";
import { readCard, type CardDef } from "../lib/match/cards.ts";
import { start, type Match, type Side } from "../lib/match/engine.ts";
import { HOUSE, type HouseId } from "../lib/match/house.ts";
import { CardArt } from "./art.tsx";
import { Corners } from "./pieces.tsx";
import { Pics, type Pic } from "./pics.ts";
import { Table } from "./Table.tsx";
import { BASE, Choice, die, fixed, keep, load, Mats, MATS, Switch, type Options } from "./options.tsx";
import beginnerFace from "./img/rival-principiante.webp";
import expertFace from "./img/rival-experto.webp";
import extremeFace from "./img/rival-extremo.webp";

/** Un mazo de la persona, ya leído: qué sabe hacer la app con cada carta y cómo se ve. */
export interface OwnDeck { id: string; name: string; art: string | null; cards: CardDef[]; pics: Record<string, Pic>; /** Por qué no se puede jugar todavía. */ stop: string | null; note: string | null }

const NONE: Record<string, Pic> = {};
export function Game({ own, wanted, exit, news }: { own?: OwnDeck[]; /** Mazo elegido al abrir. */ wanted?: string; exit?: () => void; /** Aviso sobre los mazos propios. */ news?: string }) {
  const [saved, setOptions] = useState(() => ({ ...load(), ...(wanted && { deck: wanted }) })), [round, setRound] = useState<{ n: number; match: Match } | null>(null);
  // Si el mazo recordado ya no está, se vuelve a uno de la casa.
  const mine = own?.find((d) => d.id === saved.deck && !d.stop), options: Options = mine || saved.deck in HOUSE ? saved : { ...saved, deck: BASE.deck };
  const change = useCallback((p: Partial<Options>) => setOptions((o) => { const next = { ...o, ...p }; keep(next); return next; }), []);
  const begin = () => {
    const foe = (Object.keys(HOUSE) as HouseId[]).filter((k) => k !== options.deck), house = (k: HouseId) => HOUSE[k].cards.map((c) => ({ ...readCard(c), key: c.art }));
    const first: Side = options.first === "me" ? 0 : options.first === "foe" ? 1 : die(2) ? 1 : 0;
    setRound((r) => ({ n: (r?.n ?? 0) + 1, match: start(mine ? mine.cards : house(options.deck as HouseId), house(foe[(fixed || die(1000)) % foe.length]), first, fixed || die(2 ** 31)) }));
  };
  return <Pics.Provider value={mine?.pics ?? NONE}><div className="m-root" data-mat={options.mat} style={{ "--mat": options.mat === "bordado" ? "none" : `url("${MATS.find((x) => x.id === options.mat)!.img}")` } as CSSProperties}>
    <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute" }}><defs><linearGradient id="m-brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f3dc98" /><stop offset=".5" stopColor="#c79c3b" /><stop offset="1" stopColor="#7d5a17" /></linearGradient></defs></svg>
    {round ? <Table key={round.n} initial={round.match} options={options} change={change} again={begin} leave={() => setRound(null)} /> : <Lobby options={options} change={change} begin={begin} own={own} news={news} exit={exit} />}
  </div></Pics.Provider>;
}

/** La carta que da cara a cada mazo de la casa. */
const COVER: Record<HouseId, [art: string, color: string]> = { bosque: ["coloso", "G"], forja: ["draco", "R"], marea: ["leviatan", "U"] };
/** Cuántas cartas lleva la app sola y cuántas no, en palabras. */
function Cover({ cards }: { cards: CardDef[] }) {
  const n = (k: CardDef["support"]) => cards.filter((c) => c.support === k).length, [a, p, h] = [n("auto"), n("partial"), n("manual")], w = (x: number) => ({ width: `${(100 * x) / cards.length}%` });
  return <span className="m-cover"><i><i className="a" style={w(a)} /><i className="p" style={w(p)} /><i className="h" style={w(h)} /></i><small>{a} las juega la app{p > 0 && `, ${p} con tu ayuda`}{h > 0 && `, ${h} las resuelves tú`}</small></span>;
}
function Lobby({ options, change, begin, own, news, exit }: { options: Options; change: (p: Partial<Options>) => void; begin: () => void; own?: OwnDeck[]; news?: string; exit?: () => void }) {
  return <main className="m-lobby"><div className="m-page m-skin">
    <Corners />
    <div className="m-title"><h1>Partida</h1>{exit && <button type="button" className="m-leather" onClick={exit}><LogOut size={18} strokeWidth={1.75} />Salir</button>}</div>
    {own && <section><h2>Tus mazos</h2>{own.length > 0 ? <div className="m-decks">{own.map((d) => <button key={d.id} type="button" className="m-deck" disabled={!!d.stop} aria-pressed={options.deck === d.id} onClick={() => change({ deck: d.id })}><span className="m-deck-art">{d.art ? <img src={d.art} alt="" /> : <CardArt art="impulso" color="G" />}</span><span><b>{d.name}</b>{d.stop ? <small>{d.stop}</small> : <Cover cards={d.cards} />}{d.note && !d.stop && <small>{d.note}</small>}</span></button>)}</div> : <p>{news ?? "Todavía no tienes mazos guardados. Puedes probar con los de Grimorio."}</p>}</section>}
    <section><h2>{own ? "Mazos de Grimorio" : "Tu mazo"}</h2><div className="m-decks">{Object.values(HOUSE).map((d) => {
      const [art, color] = COVER[d.id as HouseId];
      return <button key={d.id} type="button" className="m-deck" aria-pressed={options.deck === d.id} onClick={() => change({ deck: d.id })}><span className="m-deck-art"><CardArt art={art} color={color} /></span><span><b>{d.name}</b><small>{d.about}</small></span></button>;
    })}</div></section>
    <section><h2>Rival</h2><div className="m-foes">
      {[{ n: "Principiante", t: "Juega lo que puede y ataca si lo ve seguro.", i: beginnerFace, on: true }, { n: "Experto", t: "Llegará después.", i: expertFace, on: false }, { n: "Extremo", t: "Llegará después.", i: extremeFace, on: false }].map((f) => <button key={f.n} type="button" className="m-foe-card" aria-pressed={f.on} disabled={!f.on}><img src={f.i} alt="" /><span><b>{f.n}</b><small>{f.t}</small></span></button>)}
    </div></section>
    <section className="m-two">
      <div><h2>Empieza</h2><Choice label="Quién empieza" value={options.first} onValue={(first) => change({ first })} options={[["me", "Yo"], ["foe", "Rival"], ["random", "Al azar"]]} /></div>
      <div><h2>Fondo de la mesa</h2><Mats value={options.mat} onValue={(mat) => change({ mat })} /></div>
    </section>
    <Switch on={options.guide} set={(guide) => change({ guide })} title="Partida guiada" text="Te dice qué puedes hacer y explica cada combate. La quitas cuando quieras." />
    <button type="button" className="m-brass m-start" onClick={begin}>Empezar partida</button>
  </div></main>;
}
