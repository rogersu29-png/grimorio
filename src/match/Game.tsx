import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as Press } from "react";
import { flushSync } from "react-dom";
import { Flag, Hand, History, LogOut, Settings2, Undo2, X } from "lucide-react";
import { readCard, type CardDef } from "../lib/match/cards.ts";
import { aimed, aims, canAim, canAttack, canBlock, creatures, def, find, HAND, isCreature, payment, play, powerOf, refuse, start, toughnessOf, view, type Action, type Aim, type Event, type Match, type Permanent, type Side, type Tool } from "../lib/match/engine.ts";
import { HOUSE, type HouseId } from "../lib/match/house.ts";
import { think } from "../lib/match/rival.ts";
import { CardArt } from "./art.tsx";
import { bolt, cardEl, glide, impact, lunge, middle, pileEl, pop, seatEl, snapshot, vanish, wait, type Point } from "./motion.ts";
import { Hands } from "./Hands.tsx";
import { Pics, usePic, type Pic } from "./pics.ts";
import { cardText, explain, KINDS, say, shortKeys, tell, type Lesson } from "./words.ts";
import beginnerFace from "./img/rival-principiante.webp";
import expertFace from "./img/rival-experto.webp";
import extremeFace from "./img/rival-extremo.webp";
import slate from "./img/mesa-pizarra.webp";
import wood from "./img/mesa-madera.webp";
import felt from "./img/mesa-pano.webp";
import parchment from "./img/mesa-pergamino.webp";

// ---------- ajustes ----------
const MATS = [{ id: "bordado", name: "Bordado", img: "" }, { id: "pizarra", name: "Pizarra", img: slate }, { id: "madera", name: "Madera", img: wood }, { id: "pano", name: "Paño", img: felt }, { id: "pergamino", name: "Pergamino", img: parchment }] as const;
/** Un mazo de la persona, ya leído: qué sabe hacer la app con cada carta y cómo se ve. */
export interface OwnDeck { id: string; name: string; art: string | null; cards: CardDef[]; pics: Record<string, Pic>; /** Por qué no se puede jugar todavía. */ stop: string | null; note: string | null }
export interface Options { /** Un mazo de la casa o el número de uno propio. */ deck: string; first: "me" | "foe" | "random"; /** Partida guiada: consejos y explicación de cada combate. */ guide: boolean; /** Robar sin tocar la biblioteca. */ autoDraw: boolean; mat: (typeof MATS)[number]["id"] }
const KEY = "grimorio_partida", BASE: Options = { deck: "bosque", first: "random", guide: true, autoDraw: false, mat: "bordado" };
const load = (): Options => { try { const o = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Options>; return { ...BASE, ...o }; } catch { return BASE; } };
const keep = (o: Options) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* Sin sitio: solo se pierde el recuerdo. */ } };
/** Para las pruebas: con semilla=N en la dirección sale siempre la misma partida. */
const fixed = Number(new URLSearchParams(location.hash.slice(1)).get("semilla") ?? new URLSearchParams(location.search).get("semilla")) || 0;
const die = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n;

const NONE: Record<string, Pic> = {};
export function Game({ own, wanted, exit, news }: { own?: OwnDeck[]; /** Mazo elegido al abrir. */ wanted?: string; exit?: () => void; /** Aviso sobre los mazos propios. */ news?: string }) {
  const [saved, setOptions] = useState(() => ({ ...load(), ...(wanted && { deck: wanted }) })), [round, setRound] = useState<{ n: number; match: Match } | null>(null);
  // Si el mazo recordado ya no está, se vuelve a uno de la casa.
  const mine = own?.find((d) => d.id === saved.deck && !d.stop), options: Options = mine || saved.deck in HOUSE ? saved : { ...saved, deck: BASE.deck };
  const change = useCallback((p: Partial<Options>) => setOptions((o) => { const next = { ...o, ...p }; keep(next); return next; }), []);
  const begin = () => {
    const foe = (Object.keys(HOUSE) as HouseId[]).filter((k) => k !== options.deck), house = (k: HouseId) => HOUSE[k].cards.map((c) => ({ ...readCard(c), key: c.art }));
    const first: Side = options.first === "me" ? 0 : options.first === "foe" ? 1 : die(2) ? 1 : 0;
    setRound((r) => ({ n: (r?.n ?? 0) + 1, match: start(mine ? mine.cards : house(options.deck as HouseId), house(foe[die(foe.length)]), first, fixed || die(2 ** 31)) }));
  };
  return <Pics.Provider value={mine?.pics ?? NONE}><div className="m-root" data-mat={options.mat} style={{ "--mat": options.mat === "bordado" ? "none" : `url("${MATS.find((x) => x.id === options.mat)!.img}")` } as CSSProperties}>
    <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute" }}><defs><linearGradient id="m-brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f3dc98" /><stop offset=".5" stopColor="#c79c3b" /><stop offset="1" stopColor="#7d5a17" /></linearGradient></defs></svg>
    {round ? <Table key={round.n} initial={round.match} options={options} change={change} again={begin} leave={() => setRound(null)} /> : <Lobby options={options} change={change} begin={begin} own={own} news={news} exit={exit} />}
  </div></Pics.Provider>;
}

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
      const star = d.cards.find((c) => c.art === (d.id === "bosque" ? "coloso" : "draco"))!;
      return <button key={d.id} type="button" className="m-deck" aria-pressed={options.deck === d.id} onClick={() => change({ deck: d.id })}><span className="m-deck-art"><CardArt art={star.art} color={d.id === "bosque" ? "G" : "R"} /></span><span><b>{d.name}</b><small>{d.about}</small></span></button>;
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
function Choice<T extends string>({ label, value, onValue, options }: { label: string; value: T; onValue: (v: T) => void; options: [T, string][] }) {
  return <div className="m-choice" role="group" aria-label={label}>{options.map(([id, t]) => <button key={id} type="button" aria-pressed={value === id} onClick={() => onValue(id)}>{t}</button>)}</div>;
}
const Mats = ({ value, onValue }: { value: Options["mat"]; onValue: (v: Options["mat"]) => void }) => <div className="m-mats" role="group" aria-label="Fondo de la mesa">{MATS.map((x) => <button key={x.id} type="button" aria-pressed={value === x.id} aria-label={x.name} title={x.name} onClick={() => onValue(x.id)} style={x.img ? { backgroundImage: `url("${x.img}")` } : undefined} />)}</div>;
const Switch = ({ on, set, title, text }: { on: boolean; set: (v: boolean) => void; title: string; text: string }) => <button type="button" role="switch" aria-checked={on} className="m-switch" onClick={() => set(!on)}><span><b>{title}</b><small>{text}</small></span><i aria-hidden="true" /></button>;

// ---------- piezas ----------
const colorOf = (d: CardDef) => d.cost.pips[0]?.[0] ?? d.mana[0] ?? "C";
const Corners = () => <>{[0, 90, 180, 270].map((r) => <svg key={r} className={`m-corner r${r}`} viewBox="0 0 54 54" aria-hidden="true"><path d="M2 2h50q-3 9-13 10-9 1-11 8 1 7-6 9-8 2-9 11-1 9-11 12z" fill="url(#m-brass)" stroke="#4a3309" /><path d="M7 7h33q-4 4-11 5-6 2-7 8-5 1-8 6-4 7-7 14z" fill="none" stroke="#5f430f" strokeWidth="1.2" /></svg>)}</>;
const star = (x: number, y: number, k: number) => `M${x} ${y - k}Q${x + k * 0.14} ${y - k * 0.14} ${x + k} ${y}Q${x + k * 0.14} ${y + k * 0.14} ${x} ${y + k}Q${x - k * 0.14} ${y + k * 0.14} ${x - k} ${y}Q${x - k * 0.14} ${y - k * 0.14} ${x} ${y - k}z`;
const SKIES: [number, number][][][] = [[[[60, 250], [130, 190], [110, 110], [196, 70]], [[716, 60], [770, 128], [846, 110], [872, 214], [800, 276]]], [[[54, 60], [120, 120], [96, 210], [150, 268], [206, 250]], [[702, 270], [756, 200], [842, 238], [866, 130], [786, 70]]]];
const Sky = ({ n }: { n: 0 | 1 }) => <svg className="m-sky" viewBox="0 0 1088 330" preserveAspectRatio="xMidYMid slice" aria-hidden="true">{SKIES[n].map((l, i) => <g key={i}><path d={`M${l.map((p) => p.join(" ")).join("L")}`} fill="none" stroke="#d9b45a" opacity=".3" />{l.map(([x, y], j) => <path key={j} d={star(x, y, [7, 5, 9, 5, 7][j])} fill="#d9b45a" opacity=".55" />)}</g>)}</svg>;
const Spark = ({ flip = false }) => <svg className="m-spark" viewBox="0 0 150 54" aria-hidden="true" style={flip ? { transform: "scaleX(-1)" } : undefined}><path d="M0 27h92M0 21h70M0 33h70" stroke="#d9b45a" opacity=".7" /><path d={star(112, 27, 17) + star(138, 27, 6)} fill="#d9b45a" /></svg>;

const Cost = ({ d }: { d: CardDef }) => d.kind === "land" ? null : <span className="m-cost">{d.cost.generic > 0 && <i className="C">{d.cost.generic}</i>}{d.cost.pips.map((p, i) => <i key={i} className={p[0]} />)}</span>;
/** Una carta pequeña, en la mano o en la mesa. */
function Face({ d, m, p }: { d: CardDef; m?: Match; p?: Permanent }) {
  const hurt = !!p && p.damage > 0, up = !!p && p.bonus[0] + p.extra[0] + p.bonus[1] + p.extra[1] > 0, pic = usePic(d.key), [bad, setBad] = useState(false);
  const size = d.kind === "creature" && <span className={`m-pt${hurt ? " hurt" : up ? " up" : ""}`}>{p && m ? (d.variable && !p.base ? "?/?" : `${powerOf(m, p)}/${toughnessOf(m, p) - p.damage}`) : d.variable ? "*/*" : `${d.power}/${d.toughness}`}</span>;
  if (pic?.url && !bad) return <span className={`m-face pic ${colorOf(d)} ${d.kind}`}><img src={pic.url} alt="" draggable={false} decoding="async" onError={() => setBad(true)} />{p && size}{p && d.support !== "auto" && <i className="m-help" title="Tiene algo que haces tú" />}</span>;
  return <span className={`m-face ${colorOf(d)} ${d.kind}`}>
    <span className="m-name"><span>{d.name}</span>{!p && <Cost d={d} />}</span>
    <CardArt art={d.key} color={colorOf(d)} />
    {d.kind === "creature" ? <><span className="m-keys">{shortKeys(d)}</span>{size}</> : d.kind !== "land" && <span className="m-keys">{KINDS[d.kind]}</span>}
  </span>;
}
const Banner = ({ life, side }: { life: number; side: Side }) => <span className={`m-banner s${side}`} aria-label={`${side === 0 ? "Tus vidas" : "Vidas del rival"}: ${life}`}>
  <svg viewBox="0 0 74 84" aria-hidden="true"><rect x="1" y="3" width="72" height="5" rx="2.5" fill="#d9b45a" /><path className="b1" d="M7 8h60v70L52 68 37 80 22 68 7 78z" /><path className="b2" d="M7 8h14v61L7 78zM53 8h14v70l-14-9z" /><path d="M12 12h50v56l-10-6-15 11-15-11-10 6z" fill="none" stroke="#d9b45a" strokeWidth="1.2" /></svg>
  <b key={life}>{life}</b><small>vidas</small></span>;

const PHASES = ["Robar", "Principal", "Combate", "Segunda principal", "Final"], SHORT = ["Robar", "Principal", "Combate", "Segunda", "Final"];
const phaseOf = (m: Match) => (m.step === "draw" ? 0 : m.step === "block" || m.step === "tricks" ? 2 : m.step === "discard" ? 4 : m.fought ? 3 : 1);

// ---------- la mesa ----------
function Table({ initial, options, change, again, leave }: { initial: Match; options: Options; change: (p: Partial<Options>) => void; again: () => void; leave: () => void }) {
  const [m, setM] = useState(initial), now = useRef(initial), [busy, setBusy] = useState(false), working = useRef(false), alive = useRef(true);
  const [lives, setLives] = useState<[number, number]>([20, 20]), [show, setShow] = useState<number | null>(null), [banner, setBanner] = useState("");
  const [chosen, setChosen] = useState<number[]>([]), [pairs, setPairs] = useState<[number, number][]>([]), [picked, setPicked] = useState<number | null>(null);
  const [aiming, setAiming] = useState<number | null>(null), [focus, setFocus] = useState<number | null>(null), [sheet, setSheet] = useState(false), [drag, setDrag] = useState<number | null>(null);
  const [note, setNote] = useState<Lesson | null>(null), [hint, setHint] = useState(""), [panel, setPanel] = useState<"log" | "settings" | "grave0" | "grave1" | "library" | "hand" | null>(null), [undo, setUndo] = useState<Match | null>(null), [tools, setTools] = useState(false), [held2, setHeld2] = useState<number | null>(null);
  const dice = useRef({ seed: fixed || die(2 ** 31) }), arrow = useRef<SVGPathElement>(null), guide = useRef(options.guide);
  guide.current = options.guide;
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { if (!hint) return; const t = setTimeout(() => setHint(""), 2600); return () => clearTimeout(t); }, [hint]);

  const mine = m.waiting === 0 && !busy, me = m.players[0], foe = m.players[1];
  const canPlay = useMemo(() => new Set(m.waiting !== 0 ? [] : me.hand.filter((id) => { const d = def(m, id); return d.kind === "land" ? !refuse(m, 0, { t: "land", id }) : (m.step === "main" || (m.step === "tricks" && d.kind === "instant")) && !!payment(m, 0, id) && (!aimed(d) || aims(m, 0, d).length > 0); })), [m, me.hand]);
  const attackers = useMemo(() => new Set(m.step === "main" && m.active === 0 && !m.fought ? m.table.filter((p) => canAttack(m, p)).map((p) => p.id) : []), [m]);
  const blockers = useMemo(() => new Set(m.step === "block" && m.waiting === 0 ? creatures(m, 0).filter((b) => m.fights.some((f) => canBlock(m, b, find(m, f.attacker)!))).map((p) => p.id) : []), [m]);
  const targets = useMemo(() => { const id = aiming ?? drag; if (id === null || !m.defs[id] || !aimed(def(m, id))) return null; return aims(m, 0, def(m, id)); }, [m, aiming, drag]);
  const isTarget = (a: Aim) => !!targets?.some((t) => ("player" in t ? "player" in a && a.player === t.player : "creature" in a && a.creature === t.creature));

  // Una jugada: se enseña lo que pasa sobre la mesa de antes y luego cada carta va a su sitio nuevo.
  const act = useCallback(async (s: Side, a: Action) => {
    const prev = now.current, why = refuse(prev, s, a);
    if (why) { if (s === 0) setHint(why); return false; }
    if (working.current) return false;
    const next = play(prev, s, a), events = next.log.slice(prev.log.length);
    working.current = true;
    flushSync(() => { setBusy(true); setAiming(null); setChosen([]); setPicked(null); setSheet(false); if (a.t !== "land" && a.t !== "cast") setUndo(null); if (a.t !== "block") setPairs([]); });
    await perform(prev, events, s, { setShow, bump: (side, n) => setLives((l) => (side === 0 ? [l[0] + n, l[1]] : [l[0], l[1] + n])), setFocus }).catch((e: unknown) => console.error("Movimiento", e)); // Un movimiento que falle no puede parar la partida.
    if (!alive.current) return true;
    const rects = snapshot();
    now.current = next;
    flushSync(() => { setM(next); setLives([next.players[0].life, next.players[1].life]); setShow(null); setPairs([]); setDrag(null); });
    // Se puede deshacer lo propio mientras no se haya visto nada nuevo ni haya contestado el rival.
    if (s === 0) setUndo((a.t === "land" || a.t === "cast") && !events.some((e) => e.t === "draw" || e.t === "hit" || e.t === "die") && next.step === prev.step ? prev : null);
    await glide(rects, (id, e) => (e.dataset.zone === "hand" ? pileEl("library0") : next.table.find((p) => p.id === id)?.side === 1 ? pileEl("hand1") : undefined)?.getBoundingClientRect());
    const turn = events.find((e) => e.t === "turn");
    if (turn?.t === "turn") { setBanner(turn.side === 0 ? "Tu turno" : "Turno del rival"); await wait(850); setBanner(""); }
    if (guide.current && prev.step === "tricks" && next.step !== "tricks") { const l = explain(prev, events, prev.active); if (l) setNote(l); }
    working.current = false;
    if (alive.current) setBusy(false);
    return true;
  }, []);

  // El rival y los pasos en los que no hay nada que decidir van solos.
  useEffect(() => {
    if (busy || note || panel || (tools && m.waiting === 0) || m.step === "over" || m.step === "resolve") return;
    let a: [Side, Action] | null = null, ms = 450;
    if (m.waiting === 1) { a = [1, think(view(m, 1), 1, dice.current)]; ms = m.step === "keep" ? 50 : m.step === "main" ? 650 : 420; }
    else if (m.step === "draw" && options.autoDraw) a = [0, { t: "draw" }];
    else if (m.step === "block" && !blockers.size) { a = [0, { t: "block", pairs: [] }]; ms = 800; }
    else if (m.step === "tricks" && ![...canPlay].some((id) => aimed(def(m, id))?.kind !== "pump" || creatures(m, 0).length)) { a = [0, { t: "pass" }]; ms = 550; }
    if (!a) return;
    const [s, action] = a, t = setTimeout(() => void act(s, action), ms);
    return () => clearTimeout(t);
  }, [m, busy, note, panel, tools, options.autoDraw, blockers, canPlay, act]);

  const cast = (id: number, aim?: Aim) => { const d = def(m, id); if (d.kind === "land") return void act(0, { t: "land", id }); const probe = refuse(m, 0, { t: "cast", id, aim }); if (aimed(d) && !aim && probe === "Elige un objetivo.") { setSheet(false); setAiming(id); return; } void act(0, { t: "cast", id, aim }); };
  const byHand = m.waiting === 0 && m.step !== "over" && (tools || m.step === "resolve"), use = (op: Tool) => void act(0, { t: "tool", op });
  const tapCard = (id: number) => {
    const p = find(m, id);
    setFocus(id);
    if (byHand) return setHeld2(id);
    if (!p) return;
    if (aiming !== null) { if (canAim(m, 0, def(m, aiming), { creature: id })) cast(aiming, { creature: id }); else setAiming(null); return; }
    if (mine && attackers.has(id)) return setChosen((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
    if (mine && m.step === "block") {
      if (blockers.has(id)) { if (pairs.some(([b]) => b === id)) { setPairs((l) => l.filter(([b]) => b !== id)); setPicked(null); } else setPicked(picked === id ? null : id); return; }
      if (picked !== null && m.fights.some((f) => f.attacker === id)) { const b = find(m, picked)!; if (canBlock(m, b, p)) { setPairs((l) => [...l, [picked, id]]); setPicked(null); } else setHint("Esa criatura vuela: solo la bloquean las que vuelan o tienen alcance."); return; }
    }
    setSheet(true);
  };
  const tapSeat = (s: Side) => { if (aiming !== null) { if (canAim(m, 0, def(m, aiming), { player: s })) cast(aiming, { player: s }); else setAiming(null); } };
  const marking = mine && ((m.step === "keep" && me.mulligans > 0) || m.step === "discard"), needed = m.step === "keep" ? me.mulligans : me.hand.length - HAND;

  // ---------- arrastrar ----------
  const held = useRef<{ id: number; x: number; y: number; e: HTMLElement; moved: boolean; aims: boolean; timer: number } | null>(null);
  const under = (x: number, y: number): Aim | null => { const e = document.elementsFromPoint(x, y).map((n) => n.closest<HTMLElement>("[data-seat],[data-perm]")).find(Boolean); return !e ? null : e.dataset.seat ? { player: Number(e.dataset.seat) as Side } : { creature: Number(e.dataset.card) }; };
  const line = (from: Point | null, to?: Point) => { const a = arrow.current; if (!a) return; if (!from || !to) { a.setAttribute("d", ""); return; } const mx = (from.x + to.x) / 2, my = Math.min(from.y, to.y) - 40; a.setAttribute("d", `M${from.x} ${from.y}Q${mx} ${my} ${to.x} ${to.y}`); };
  const down = (id: number) => (e: Press<HTMLElement>) => {
    if (e.button !== 0) return;
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    held.current = { id, x: e.clientX, y: e.clientY, e: el, moved: false, aims: !!aimed(def(m, id)), timer: window.setTimeout(() => { if (held.current && !held.current.moved) { setFocus(id); setSheet(true); held.current = null; } }, 480) };
  };
  const moving = (e: Press<HTMLElement>) => {
    const h = held.current;
    if (!h) return;
    const dx = e.clientX - h.x, dy = e.clientY - h.y;
    if (!h.moved) { if (Math.hypot(dx, dy) < 9 || !mine || marking || byHand || m.step === "keep") return; h.moved = true; clearTimeout(h.timer); setAiming(null); setFocus(h.id); setDrag(h.id); }
    if (h.aims && canPlay.has(h.id)) { h.e.style.transform = "translateY(-26px)"; line(middle(h.e), { x: e.clientX, y: e.clientY }); }
    else h.e.style.transform = `translate(${dx}px,${dy}px) scale(1.06)`;
  };
  const up = (e: Press<HTMLElement>) => {
    const h = held.current;
    held.current = null;
    if (!h) return;
    clearTimeout(h.timer); line(null);
    if (!h.moved) {
      if (byHand) setHeld2(h.id);
      else if (marking) setChosen((l) => (l.includes(h.id) ? l.filter((x) => x !== h.id) : l.length < needed ? [...l, h.id] : [...l.slice(1), h.id]));
      else { setFocus(h.id); setSheet(true); }
      return;
    }
    const high = e.clientY < (pileEl("hand0")?.getBoundingClientRect().top ?? 0) + 10, d = def(m, h.id), done = () => { h.e.style.transform = ""; setDrag(null); };
    if (h.aims && canPlay.has(h.id)) { const t = under(e.clientX, e.clientY); if (t && canAim(m, 0, d, t)) void act(0, { t: "cast", id: h.id, aim: t }).then(done); else done(); return; }
    if (!high) return done();
    void act(0, d.kind === "land" ? { t: "land", id: h.id } : { t: "cast", id: h.id }).then(done);
  };
  const drop = () => { if (held.current) { clearTimeout(held.current.timer); held.current.e.style.transform = ""; held.current = null; } line(null); setDrag(null); };
  // Con el dedo o el ratón sueltos, la flecha sigue al puntero mientras se elige objetivo.
  useEffect(() => {
    if (aiming === null) return;
    const f = (e: globalThis.PointerEvent) => { const c = cardEl(aiming); if (c) line(middle(c), { x: e.clientX, y: e.clientY }); };
    addEventListener("pointermove", f);
    return () => { removeEventListener("pointermove", f); line(null); };
  }, [aiming]);

  // ---------- botones ----------
  const main: { text: string; do?: () => void } = !mine || m.step === "over" ? { text: m.step === "over" ? "Terminada" : m.waiting === 1 ? "Juega tu rival" : "Un momento" }
    : aiming !== null ? { text: "Cancelar", do: () => setAiming(null) }
    : m.step === "draw" ? { text: "Robar", do: () => void act(0, { t: "draw" }) }
    : m.step === "block" ? { text: pairs.length ? "Confirmar bloqueo" : "No bloquear", do: () => void act(0, { t: "block", pairs }) }
    : m.step === "tricks" ? { text: "Seguir", do: () => void act(0, { t: "pass" }) }
    : m.step === "discard" ? { text: `Descartar ${chosen.length} de ${needed}`, do: chosen.length === needed ? () => void act(0, { t: "discard", ids: chosen }) : undefined }
    : m.step === "main" ? (chosen.length ? { text: `Atacar con ${chosen.length}`, do: () => void act(0, { t: "attack", ids: chosen }) } : { text: "Terminar turno", do: () => void act(0, { t: "end" }) }) : { text: m.step === "keep" ? "Elige tu mano" : m.step === "resolve" ? "Resuelve la carta" : "Un momento" };
  const side2 = mine && m.step === "main" && attackers.size > 0 && aiming === null ? (chosen.length ? { text: "Quitar ataque", do: () => setChosen([]) } : { text: attackers.size === 1 ? "Atacar" : "Atacar todas", do: () => setChosen([...attackers]) }) : null;
  const phrase = say(m, { selected: chosen.length, aiming: aiming !== null || (drag !== null && !!targets), playable: canPlay.size > 0, attackers: attackers.size > 0, blockers: blockers.size > 0, picked: picked !== null });
  const big = focus !== null && m.defs[focus] ? focus : null, links = m.waiting === 0 && m.step === "block" ? pairs : m.fights.flatMap((f) => f.blockers.map((b) => [b, f.attacker] as [number, number]));
  const fighting = new Set([...m.fights.map((f) => f.attacker), ...chosen.filter((c) => attackers.has(c))]);

  const slot = (p: Permanent, n: number) => { const d = def(m, p.id), ready = mine && (attackers.has(p.id) || blockers.has(p.id)) && !fighting.has(p.id); return (
    <button key={p.id} type="button" data-card={p.id} data-perm data-zone="table" className={["m-slot", d.kind === "creature" ? "big" : "low", p.tapped && "tapped", p.sick && isCreature(m, p) && !d.keywords.includes("haste") && "sick", fighting.has(p.id) && "fighting", ready && "ready", picked === p.id && "picked", byHand && held2 === p.id && "picked", isTarget({ creature: p.id }) && "target", pairs.some(([b]) => b === p.id) && "paired"].filter(Boolean).join(" ")}
      style={{ "--n": n } as CSSProperties} onClick={() => tapCard(p.id)} onPointerEnter={(e) => e.pointerType === "mouse" && setFocus(p.id)} onContextMenu={(e) => { e.preventDefault(); setFocus(p.id); setSheet(true); }}
      aria-label={`${d.name}${d.kind === "creature" ? `, ${powerOf(m, p)}/${toughnessOf(m, p) - p.damage}` : ""}${p.tapped ? ", girada" : ""}${fighting.has(p.id) ? ", ataca" : ""}`}><Face d={d} m={m} p={p} /></button>); };
  const half = (s: Side) => { const own = m.table.filter((p) => p.side === s), big_ = own.filter((p) => isCreature(m, p)), low = own.filter((p) => !isCreature(m, p)).sort((a, b) => def(m, a.id).name.localeCompare(def(m, b.id).name) || a.id - b.id), pl = m.players[s], rows = [<div key="c" className="m-row creatures">{big_.map((p) => slot(p, big_.length))}</div>, <div key="l" className="m-row lands">{low.map((p) => slot(p, low.length))}</div>]; return (
    <section className={`m-half s${s}`} aria-label={s === 0 ? "Tu mesa" : "Mesa del rival"}>
      {options.mat === "bordado" && <Sky n={s === 0 ? 1 : 0} />}
      {s === 1 && <div className="m-foehand" data-pile="hand1" role="img" aria-label={`Mano del rival: ${foe.hand.length}`}>{foe.hand.slice(0, 10).map((_, i) => <i key={i} />)}</div>}
      <div className="m-rows">{s === 1 ? rows.reverse() : rows}</div>
      <div className="m-piles">
        <button type="button" data-pile={`library${s}`} className={`m-pile back${s === 0 && mine && m.step === "draw" ? " ready" : ""}`} aria-label={`${s === 0 ? "Tu biblioteca" : "Biblioteca del rival"}: ${pl.library.length} cartas`} onClick={() => s === 0 && m.step === "draw" && void act(0, { t: "draw" })}><b>{pl.library.length}</b></button>
        <button type="button" data-pile={`grave${s}`} className="m-pile" aria-label={`${s === 0 ? "Tu cementerio" : "Cementerio del rival"}: ${pl.grave.length} cartas`} onClick={() => setPanel(s === 0 ? "grave0" : "grave1")}>{pl.grave.length ? <Face d={def(m, pl.grave.at(-1)!)} /> : null}<b>{pl.grave.length}</b></button>
      </div>
    </section>); };

  return <main className={`m-table${busy ? " busy" : ""}${byHand ? " hands" : ""}${aiming !== null || targets ? " aiming" : ""}`}>
    <div className="m-mesa" onClick={(e) => { if (e.target === e.currentTarget || (e.target as Element).matches(".m-half,.m-rows,.m-row")) setAiming(null); }}>
      <Corners />{half(1)}
      <div className="m-spine" role="status"><Spark /><span><b>{phrase.text}</b>{options.guide && phrase.tip && mine && <small>{phrase.tip}</small>}</span><Spark flip /></div>
      {half(0)}
    </div>
    <button type="button" data-seat={1} className={`m-rival m-skin${isTarget({ player: 1 }) ? " target" : ""}`} onClick={() => tapSeat(1)} aria-label={`Rival principiante, ${lives[1]} vidas, ${foe.hand.length} cartas en la mano`}>
      <Corners /><img src={beginnerFace} alt="" /><span className="m-who"><b>Principiante</b><small>{foe.hand.length} en la mano</small></span><Banner life={lives[1]} side={1} />
    </button>
    {byHand && <Hands m={m} chosen={held2} clear={() => setHeld2(null)} tool={use} done={() => { setTools(false); setHeld2(null); void act(0, { t: "resolved" }); }} close={() => { setTools(false); setHeld2(null); }} open={setPanel} />}
    <Detail m={m} id={big} sheet={sheet} close={() => setSheet(false)} playable={big !== null && mine && me.hand.includes(big) && canPlay.has(big)} go={() => big !== null && cast(big)} why={big !== null && mine && me.hand.includes(big) && !canPlay.has(big) ? refuse(m, 0, def(m, big).kind === "land" ? { t: "land", id: big } : { t: "cast", id: big }) : null} />
    <section data-seat={0} className={`m-me m-skin${isTarget({ player: 0 }) ? " target" : ""}`} aria-label="Tú" onClick={() => tapSeat(0)}>
      <Corners />
      <ol aria-label="Fases del turno" className={m.active === 1 ? "theirs" : ""}>{PHASES.map((x, i) => <li key={x} aria-current={i === phaseOf(m) ? "step" : undefined} className={i < phaseOf(m) ? "past" : ""}><span className="long">{x}</span><span className="short">{SHORT[i]}</span></li>)}</ol>
      <Banner life={lives[0]} side={0} />
    </section>
    <div className={`m-hand${m.step === "keep" || m.step === "discard" ? " all" : ""}`} data-pile="hand0" style={{ "--n": me.hand.length } as CSSProperties} aria-label="Tu mano">{me.hand.map((id, i) => { const d = def(m, id), t = i - (me.hand.length - 1) / 2; return (
      <button key={id} type="button" data-card={id} data-zone="hand" className={["m-inhand", mine && canPlay.has(id) && "ready", (aiming === id || drag === id) && "held", focus === id && sheet && "up", ((chosen.includes(id) && marking) || (byHand && held2 === id)) && "marked"].filter(Boolean).join(" ")} style={{ "--t": t } as CSSProperties}
        onPointerDown={down(id)} onPointerMove={moving} onPointerUp={up} onPointerCancel={drop} onPointerEnter={(e) => e.pointerType === "mouse" && !held.current && setFocus(id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setFocus(id); if (canPlay.has(id)) cast(id); } }}
        aria-label={`${d.name}, ${KINDS[d.kind]}${canPlay.has(id) ? ", la puedes jugar" : ""}`}><Face d={d} /></button>); })}</div>
    <div className="m-actions">
      <button type="button" className="m-brass" disabled={!main.do} onClick={main.do}>{main.text}</button>
      <div>{side2 && <button type="button" className="m-leather wide" onClick={side2.do}>{side2.text}</button>}
        <button type="button" className="m-leather" aria-label="Deshacer" title="Deshacer" disabled={!undo || busy} onClick={() => { if (undo) { now.current = undo; setM(undo); setLives([undo.players[0].life, undo.players[1].life]); setUndo(null); setChosen([]); } }}><Undo2 size={20} strokeWidth={1.75} /></button>
        <span className="m-top"><button type="button" className="m-leather" aria-label="Ajustar a mano" title="Ajustar a mano" aria-pressed={tools} disabled={m.waiting !== 0 || m.step === "keep" || m.step === "over" || m.step === "resolve"} onClick={() => { setTools(!tools); setHeld2(null); setAiming(null); }}><Hand size={20} strokeWidth={1.75} /></button><button type="button" className="m-leather" aria-label="Historial" title="Historial" onClick={() => setPanel("log")}><History size={20} strokeWidth={1.75} /></button>
        <button type="button" className="m-leather" aria-label="Ajustes de la partida" title="Ajustes" onClick={() => setPanel("settings")}><Settings2 size={20} strokeWidth={1.75} /></button></span></div>
    </div>

    <Links pairs={links} busy={busy} m={m} />
    <svg className="m-over" aria-hidden="true"><defs><marker id="m-tip" markerWidth="5" markerHeight="5" refX="3" refY="2.5" orient="auto"><path d="M0 0 5 2.5 0 5z" fill="#ffd97a" /></marker></defs><path ref={arrow} className="m-arrow" markerEnd="url(#m-tip)" /></svg>
    <div data-fx className="m-fx" aria-hidden="true" />
    {show !== null && <div className="m-show" data-show><Face d={def(m, show)} />{def(m, show).support === "auto" && <p>{cardText(def(m, show))[0]}</p>}</div>}
    {banner && <div className="m-turn" role="status">{banner}</div>}
    {hint && <div className="m-hint" role="alert">{hint}</div>}
    {m.step === "keep" && m.waiting === 0 && <div className="m-opening m-skin" role="dialog" aria-label="Tu mano inicial"><Corners /><h2>{me.mulligans ? `Elige ${needed} para poner debajo` : "Tu mano inicial"}</h2><p>{m.first === 0 ? "Empiezas tú y no robas en el primer turno." : "Empieza tu rival."} Tienes {me.hand.filter((c) => def(m, c).kind === "land").length} tierras.{options.guide && " Entre dos y cuatro suele ser una buena mano."}</p><div><button type="button" className="m-brass" disabled={chosen.length !== me.mulligans} onClick={() => void act(0, { t: "keep", sink: chosen })}>Me la quedo</button><button type="button" className="m-leather" disabled={me.mulligans > 5} onClick={() => void act(0, { t: "mulligan" })}>Cambiarla</button></div></div>}
    {note && <div className="m-veil" onClick={(e) => e.target === e.currentTarget && setNote(null)}><section className="m-lesson m-skin" role="dialog" aria-label={note.title}><Corners /><div className="m-lesson-cards">{note.cards.map((id) => <Face key={id} d={def(m, id)} />)}</div><div><h2>{note.title}</h2>{note.lines.map((l, i) => <p key={i}>{l}</p>)}<div className="m-buttons"><button type="button" className="m-brass" autoFocus onClick={() => setNote(null)}>Entendido</button><button type="button" className="m-plain" onClick={() => { change({ guide: false }); setNote(null); }}>No explicar más</button></div></div></section></div>}
    {panel && <div className="m-veil" onClick={(e) => e.target === e.currentTarget && setPanel(null)}><section className="m-panel m-skin" role="dialog" aria-label={panel === "log" ? "Historial" : panel === "settings" ? "Ajustes" : "Cementerio"}>
      <header><h2>{panel === "log" ? "Historial" : panel === "settings" ? "Ajustes de la partida" : panel === "library" ? "Tu mazo" : panel === "hand" ? "Tu mano" : panel === "grave0" ? "Tu cementerio" : "Cementerio del rival"}</h2><button type="button" className="m-leather" aria-label="Cerrar" onClick={() => setPanel(null)}><X size={20} strokeWidth={1.75} /></button></header>
      {panel === "log" && <ol className="m-log">{m.log.map((e, i) => ({ i, e, t: tell(m, e) })).filter((x) => x.t).reverse().map((x) => <li key={x.i} className={x.e.t === "turn" ? "turn" : ""}>{x.t}</li>)}</ol>}
      {panel === "settings" && <div className="m-settings"><Switch on={options.guide} set={(guide_) => change({ guide: guide_ })} title="Partida guiada" text="Consejos y explicación de cada combate." /><Switch on={options.autoDraw} set={(autoDraw) => change({ autoDraw })} title="Robar solo" text="La carta de cada turno llega sin tocar la biblioteca." /><div><h3>Fondo de la mesa</h3><Mats value={options.mat} onValue={(mat) => change({ mat })} /></div><button type="button" className="m-leather wide" disabled={m.step === "over"} onClick={() => { setPanel(null); void act(0, { t: "concede" }); }}><Flag size={18} strokeWidth={1.75} />Rendirse</button></div>}
      {panel === "library" && <p>Está por orden alfabético, no por el orden en que saldrán. Después de buscar, baraja.</p>}
      {(panel === "grave0" || panel === "grave1" || panel === "library" || panel === "hand") && (() => { const g = panel === "hand" ? m.players[0].hand : panel === "library" ? [...m.players[0].library].sort((a, b) => def(m, b).name.localeCompare(def(m, a).name)) : m.players[panel === "grave0" ? 0 : 1].grave; return g.length ? <div className="m-grid">{[...g].reverse().map((id) => <button key={id} type="button" className="m-pick" onClick={() => { setPanel(null); if (byHand) return setHeld2(id); setFocus(id); setSheet(true); }}><Face d={def(m, id)} /></button>)}</div> : panel === "hand" || panel === "library" ? <p>No queda ninguna carta.</p> : <p>Aquí van las cartas que mueren, los hechizos usados y lo que se descarta. Todavía no hay ninguna.</p>; })()}
    </section></div>}
    {m.step === "over" && !busy && !note && <div className="m-veil"><section className="m-end m-skin" role="dialog" aria-label="Fin de la partida"><Corners /><img src={beginnerFace} alt="" /><div><h2>{m.winner === null ? "Empate" : m.winner === 0 ? "Has ganado" : "Ha ganado tu rival"}</h2><p>{(() => { const e = m.log.at(-1); return e?.t !== "end" ? "" : e.why === "concede" ? "Te has rendido." : e.why === "library" ? (m.winner === 0 ? "A tu rival no le quedaban cartas que robar." : "No te quedaban cartas que robar.") : `Quedáis ${m.players[0].life} a ${m.players[1].life} en el turno ${m.turn}.`; })()}</p><div className="m-buttons"><button type="button" className="m-brass" onClick={again}>Otra partida</button><button type="button" className="m-leather" onClick={leave}>Cambiar de mazo</button></div></div></section></div>}
  </main>;
}

/** La carta en grande: fija en el PC, se abre desde abajo en el móvil. */
function Detail({ m, id, sheet, close, playable, go, why }: { m: Match; id: number | null; sheet: boolean; close: () => void; playable: boolean; go: () => void; why: string | null }) {
  const d = id === null ? null : def(m, id), p = id === null ? undefined : find(m, id), pic = usePic(d?.key ?? "");
  const help = d && (d.support === "auto" ? null : d.support === "partial" ? "La app la mueve, ataca y bloquea. Lo demás del texto lo haces tú con los botones de «Ajustar a mano»." : "Esta la resuelves tú: al jugarla salen los botones.");
  return <aside className={`m-detail${sheet && d ? " open" : ""}`} aria-label="Carta en grande" onClick={(e) => e.target === e.currentTarget && close()}><div className={`m-bigcard ${d ? colorOf(d) : ""}`}>
    {d ? <>
      <div className="m-bigname"><b>{d.name}</b><Cost d={d} /></div>
      {pic?.url ? <div className="m-real"><img src={pic.url} alt="" /></div> : <CardArt art={d.key} color={colorOf(d)} />}
      <div className="m-kind"><span>{pic?.type || KINDS[d.kind]}</span>{d.kind === "creature" && <b>{p ? `${powerOf(m, p)}/${toughnessOf(m, p)}` : `${d.power}/${d.toughness}`}</b>}</div>
      <div className="m-text">{pic ? pic.text.split("\n").filter((t) => t && t !== "//").map((t, i) => <p key={i}>{t}</p>) : cardText(d).map((t) => <p key={t}>{t}</p>)}{help && <p className="m-why">{help}</p>}{p && p.damage > 0 && <p>Tiene {p.damage} de daño este turno.</p>}{p?.sick && isCreature(m, p) && p.side === 0 && !d.keywords.includes("haste") && <p>Acaba de llegar: podrá atacar en tu próximo turno.</p>}</div>
      {playable ? <button type="button" className="m-brass" onClick={go}>{aimed(d) ? "Elegir objetivo" : "Jugar"}</button> : why ? <p className="m-why">{why}</p> : null}
      <button type="button" className="m-leather m-close" onClick={close}>Cerrar</button>
    </> : <p className="m-empty">Toca una carta para verla en grande.</p>}
  </div></aside>;
}

/** Líneas entre cada bloqueadora y la que bloquea. */
function Links({ pairs, busy, m }: { pairs: [number, number][]; busy: boolean; m: Match }) {
  const [lines, setLines] = useState<[Point, Point][]>([]), key = pairs.map((p) => p.join("-")).join();
  useLayoutEffect(() => {
    if (busy || !key) { setLines([]); return; }
    const go = () => setLines(pairs.flatMap(([b, a]) => { const x = cardEl(b), y = cardEl(a); return x && y ? [[middle(x), middle(y)] as [Point, Point]] : []; }));
    go();
    const t = setTimeout(go, 260);
    addEventListener("resize", go);
    return () => { clearTimeout(t); removeEventListener("resize", go); };
    // Se recalcula con cada mesa nueva: las cartas cambian de sitio.
  }, [key, busy, m]);
  return <svg className="m-over" aria-hidden="true">{lines.map(([a, b], i) => <g key={i}><path d={`M${a.x} ${a.y}L${b.x} ${b.y}`} className="m-link" /><circle cx={(a.x + b.x) / 2} cy={(a.y + b.y) / 2} r="5" fill="#ffd97a" /></g>)}</svg>;
}

// ---------- lo que se ve antes de que la mesa cambie ----------
async function perform(m: Match, events: Event[], s: Side, ui: { setShow: (id: number | null) => void; bump: (side: Side, n: number) => void; setFocus: (id: number) => void }) {
  const at = (a: Aim) => ("player" in a ? seatEl(a.player) : cardEl(a.creature));
  const land = (e: Extract<Event, { t: "hit" }>) => { const t = at(e.to); impact(t, e.amount); pop(t, `−${e.amount}`, "hurt"); if ("player" in e.to) ui.bump(e.to.player, -e.amount); };
  const strikes = events.filter((e) => e.t === "hit").length, pace = strikes > 6 ? 0.6 : 1;
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (e.t === "play") {
      const d = def(m, e.id);
      if (s === 1) ui.setFocus(e.id);
      if (d.kind !== "instant" && d.kind !== "sorcery") continue;
      // El hechizo se enseña en el centro para que dé tiempo a leerlo.
      const own = cardEl(e.id);
      if (own) own.style.opacity = "0";
      flushSync(() => ui.setShow(e.id));
      await wait(s === 1 ? 1100 : 420);
      const from = document.querySelector("[data-show]"), to = e.target && at(e.target), effect = aimed(d);
      if (from && to && effect) {
        await bolt(middle(from), middle(to), effect.kind === "pump" ? "#b8f28a" : "#ffb35c");
        if (effect.kind === "pump") { pop(to, `+${effect.power}/+${effect.toughness}`, "good"); await wait(420); }
        if (effect.kind === "destroy") impact(to, 5);
      }
    } else if (e.t === "hit") {
      const f = m.fights.find((x) => x.attacker === e.from || x.blockers.includes(e.from));
      if (!f) { land(e); const n = events[i + 1]; if (n?.t === "life" && n.amount < 0) i++; await wait(420); continue; }
      const group = [e];
      for (let j = i + 1; j < events.length; j++) {
        const n = events[j];
        if (n.t === "life" && n.amount < 0) { i = j; continue; }
        if (n.t !== "hit" || !(n.from === f.attacker || f.blockers.includes(n.from))) break;
        group.push(n); i = j;
      }
      const lead = group.find((h) => h.from === f.attacker) ?? group[0];
      await lunge(cardEl(lead.from), at(lead.to), () => group.forEach(land), pace);
      await wait(90 * pace);
    } else if (e.t === "life") { pop(seatEl(e.side), e.amount > 0 ? `+${e.amount}` : `−${-e.amount}`, e.amount > 0 ? "good" : "hurt"); ui.bump(e.side, e.amount); await wait(380); }
    else if (e.t === "die") {
      const all = [e.id];
      while (events[i + 1]?.t === "die") all.push((events[++i] as { id: number }).id);
      await wait(160);
      await Promise.all(all.map((id) => vanish(cardEl(id))));
    }
  }
}
