// La mesa: qué se ve, cómo se maneja y cuándo sigue sola.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as Press, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Flag, Hand, History, RotateCw, Settings2, Skull, Undo2, X, Zap } from "lucide-react";
import type { Ability, Effect } from "../lib/match/cards.ts";
import { aimed, aims, canAim, canAttack, canBlock, creatures, def, find, forecast, HAND, has, isCreature, payment, payUse, play, powerOf, refuse, toughnessOf, view, type Action, type Aim, type Match, type Permanent, type Side, type Tool } from "../lib/match/engine.ts";
import { think } from "../lib/match/rival.ts";
import { CardArt } from "./art.tsx";
import { Hands } from "./Hands.tsx";
import { cardEl, glide, middle, pileEl, seatEl, snapshot, wait, type Point } from "./motion.ts";
import { die, fixed, Mats, Switch, type Options } from "./options.tsx";
import { elOf, perform } from "./perform.ts";
import { usePic } from "./pics.ts";
import { Banner, colorOf, Corners, Cost, Face, Mana, Sky, Spark } from "./pieces.tsx";
import { cardText, effectsText, explain, extraCost, gist, itemText, kindText, matters, say, tell, type Lesson } from "./words.ts";
import beginnerFace from "./img/rival-principiante.webp";

const PHASES = ["Robar", "Principal", "Combate", "Segunda principal", "Final"], SHORT = ["Robar", "Principal", "Combate", "Segunda", "Final"];
function phaseOf(m: Match): number {
  const step = m.back?.step ?? m.step;
  return step === "draw" ? 0 : step === "block" || step === "tricks" ? 2 : step === "discard" || step === "final" ? 4 : m.fought ? 3 : 1;
}
/** Lo que espera un objetivo: una carta de la mano o la habilidad «n» de una de la mesa. */
interface Aiming { id: number; n?: number }
const effectsOf = (m: Match, a: Aiming): Effect[] => (a.n === undefined ? def(m, a.id).effects : def(m, a.id).abilities[a.n].effects);
const SHORTCUTS: [string, string][] = [["Espacio", "el botón dorado"], ["Intro", "pasar el turno; solo para si te atacan"], ["A", "atacar con todas"], ["Z", "deshacer"], ["Ctrl", "control total"], ["Esc", "cancelar"]];
type Panel = "log" | "settings" | "grave0" | "grave1" | "library" | "hand";

export function Table({ initial, options, change, again, leave }: { initial: Match; options: Options; change: (p: Partial<Options>) => void; again: () => void; leave: () => void }) {
  const [m, setM] = useState(initial), now = useRef(initial), [busy, setBusy] = useState(false), working = useRef(false), alive = useRef(true);
  const [lives, setLives] = useState<[number, number]>([initial.players[0].life, initial.players[1].life]), [banner, setBanner] = useState("");
  const [chosen, setChosen] = useState<number[]>([]), [pairs, setPairs] = useState<[number, number][]>([]), [picked, setPicked] = useState<number | null>(null);
  const [aiming, setAiming] = useState<Aiming | null>(null), [focus, setFocus] = useState<number | null>(null), [sheet, setSheet] = useState(false), [drag, setDrag] = useState<number | null>(null), [menu, setMenu] = useState<{ id: number; at: Point } | null>(null);
  const [note, setNote] = useState<Lesson | null>(null), [hint, setHint] = useState(""), [panel, setPanel] = useState<Panel | null>(null), [undo, setUndo] = useState<Match | null>(null), [tools, setTools] = useState(false), [held2, setHeld2] = useState<number | null>(null);
  /** Tierras que la persona quiere gastar primero, hasta qué turno se pasa sin parar y si se para en todo. */
  const [prefer, setPrefer] = useState<number[]>([]), [skip, setSkip] = useState(0), [full, setFull] = useState(false);
  const dice = useRef({ seed: fixed || die(2 ** 31) }), arrow = useRef<SVGPathElement>(null), guide = useRef(options.guide);
  guide.current = options.guide;
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { if (!hint) return; const t = setTimeout(() => setHint(""), 2600); return () => clearTimeout(t); }, [hint]);

  // ---------- qué se puede hacer ahora ----------
  const mine = m.waiting === 0 && !busy, me = m.players[0], foe = m.players[1], top = m.stack.at(-1);
  const able = (g: Match, a: Action) => { const no = refuse(g, 0, a); return !no || no === "Elige un objetivo."; };
  const canPlay = useMemo(() => new Set(m.waiting !== 0 ? [] : m.players[0].hand.filter((id) => able(m, def(m, id).kind === "land" ? { t: "land", id } : { t: "cast", id }))), [m]);
  const canUse = useMemo(() => new Map(m.waiting !== 0 ? [] : m.table.flatMap((p): [number, number[]][] => { const l = p.side === 0 ? def(m, p.id).abilities.flatMap((_, n) => (able(m, { t: "use", id: p.id, n }) ? [n] : [])) : []; return l.length ? [[p.id, l]] : []; })), [m]);
  const attackers = useMemo(() => new Set(m.step === "main" && m.active === 0 && !m.fought ? m.table.filter((p) => canAttack(m, p)).map((p) => p.id) : []), [m]);
  const blockers = useMemo(() => new Set(m.step === "block" && m.waiting === 0 ? creatures(m, 0).filter((b) => m.fights.some((f) => canBlock(m, b, find(m, f.attacker)!))).map((p) => p.id) : []), [m]);
  /** Hay algo con lo que contestar que de verdad cambia las cosas. */
  const answer = useMemo(() => {
    if (m.waiting !== 0) return false;
    const fast = [...canPlay].map((id) => def(m, id));
    if (m.step === "final") return fast.some((d) => !aimed(d.effects));
    return fast.some((d) => matters(m, d.effects)) || [...canUse].some(([id, l]) => l.some((n) => { const e = def(m, id).abilities[n].effects; return (m.step === "tricks" || e[0].kind === "pump") && matters(m, e); }));
  }, [m, canPlay, canUse]);
  const wants: Effect[] | null = aiming ? effectsOf(m, aiming) : drag !== null && m.defs[drag] && canPlay.has(drag) && aimed(def(m, drag).effects) ? def(m, drag).effects : m.step === "target" && m.waiting === 0 ? m.queue[0].effects : null;
  const targets = useMemo(() => (wants ? aims(m, 0, wants) : null), [m, wants]);
  const same = (a: Aim, b: Aim) => ("player" in a ? "player" in b && a.player === b.player : "spell" in a ? "spell" in b && a.spell === b.spell : "creature" in b && a.creature === b.creature);
  const isTarget = (a: Aim) => !!targets?.some((t) => same(t, a));
  /** Las tierras que se van a girar con lo que se está señalando. */
  const paying = useMemo(() => {
    const a: Aiming | null = aiming ?? (drag !== null ? { id: drag } : focus !== null && canPlay.has(focus) ? { id: focus } : null);
    if (!a || m.waiting !== 0 || !m.defs[a.id] || (a.n === undefined && def(m, a.id).kind === "land")) return new Set<number>();
    return new Set((a.n === undefined ? payment(m, 0, a.id, undefined, prefer) : payUse(m, 0, a.id, a.n, undefined, prefer)) ?? []);
  }, [m, aiming, drag, focus, canPlay, prefer]);
  const doom = useMemo(() => ((m.step === "block" && m.waiting === 0) || m.step === "tricks" ? forecast(m, pairs) : null), [m, pairs]), dead = new Set(doom?.dead);
  const force = chosen.reduce((n, id) => { const p = find(m, id); return p && attackers.has(id) ? n + Math.max(0, powerOf(m, p)) * (has(m, p, "double strike") ? 2 : 1) : n; }, 0);

  // Una jugada: se enseña lo que pasa sobre la mesa de antes y luego cada carta va a su sitio nuevo.
  const act = useCallback(async (s: Side, a: Action) => {
    const prev = now.current, why = refuse(prev, s, a);
    if (why) { if (s === 0) setHint(why); return false; }
    if (working.current) return false;
    const next = play(prev, s, a), events = next.log.slice(prev.log.length);
    working.current = true;
    flushSync(() => { setBusy(true); setMenu(null); if (s === 0) { setAiming(null); setChosen([]); setPicked(null); setSheet(false); setPrefer([]); } if (a.t !== "block") setPairs([]); });
    await perform(prev, events, s, { bump: (side, n) => setLives((l) => (side === 0 ? [l[0] + n, l[1]] : [l[0], l[1] + n])), setFocus }).catch((e: unknown) => console.error("Movimiento", e)); // Un movimiento que falle no puede parar la partida.
    if (!alive.current) return true;
    const rects = snapshot();
    now.current = next;
    flushSync(() => { setM(next); setLives([next.players[0].life, next.players[1].life]); setPairs([]); setDrag(null); });
    // Se puede deshacer lo propio mientras no se haya visto nada nuevo ni haya contestado el rival.
    const seen = events.some((e) => e.t === "draw" || e.t === "hit" || e.t === "die" || e.t === "leave");
    setUndo((u) => (seen ? null : s === 0 ? (prev.step === "main" && (a.t === "land" || a.t === "cast" || a.t === "use") ? prev : null) : a.t === "pass" && prev.step === "respond" ? u : null));
    await glide(rects, (id, e) => (e.dataset.zone === "hand" ? pileEl("library0") : next.owner[id] === 1 && !next.tokens.includes(id) ? (pileEl("hand1")?.offsetParent ? pileEl("hand1") : seatEl(1)) : undefined)?.getBoundingClientRect());
    const turn = events.find((e) => e.t === "turn");
    if (turn?.t === "turn") { setBanner(turn.side === 0 ? "Tu turno" : "Turno del rival"); await wait(780); setBanner(""); }
    if (guide.current && prev.step === "tricks" && a.t === "pass" && events.some((e) => e.t === "hit")) { const l = explain(prev, events, prev.active); if (l) setNote(l); }
    working.current = false;
    if (alive.current) setBusy(false);
    return true;
  }, []);

  // El rival y los pasos en los que no hay nada que decidir van solos.
  useEffect(() => {
    if (busy || note || panel || (tools && m.waiting === 0) || m.step === "over" || m.step === "resolve") return;
    let a: [Side, Action] | null = null, ms = 450;
    if (m.waiting === 1) {
      a = [1, think(view(m, 1), 1, dice.current)];
      // Lo propio que salta solo necesita un momento para leerse; que el rival deje pasar una carta, no.
      ms = m.step === "keep" ? 50 : a[1].t === "pass" ? (top && top.kind !== "spell" ? 600 : 140) : m.step === "main" ? 600 : 420;
    } else if (m.step === "draw" && options.autoDraw) { a = [0, { t: "draw" }]; ms = 200; }
    else if (m.step === "block" && !blockers.size && !full) { a = [0, { t: "block", pairs: [] }]; ms = 750; }
    else if ((m.step === "respond" || m.step === "tricks" || m.step === "final") && !full && !(m.step === "final" && options.stopEnd && m.turn > skip) && (m.turn <= skip || !answer)) { a = [0, { t: "pass" }]; ms = m.step === "respond" ? (top?.kind === "spell" ? 1100 : 850) : m.step === "final" ? 60 : 450; }
    if (!a) return;
    const [s, action] = a, t = setTimeout(() => void act(s, action), ms);
    return () => clearTimeout(t);
  }, [m, busy, note, panel, tools, options.autoDraw, options.stopEnd, blockers, answer, full, skip, act]);

  // ---------- jugar ----------
  const cast = (id: number, aim?: Aim) => {
    const d = def(m, id);
    if (d.kind === "land") return act(0, { t: "land", id });
    const pay = prefer.length ? payment(m, 0, id, undefined, prefer) : null, a: Action = { t: "cast", id, ...(aim && { aim }), ...(pay && { pay }) };
    if (!aim && refuse(m, 0, a) === "Elige un objetivo.") { setSheet(false); setAiming({ id }); return Promise.resolve(false); }
    return act(0, a);
  };
  const activate = (id: number, n: number, aim?: Aim) => {
    const pay = prefer.length ? payUse(m, 0, id, n, undefined, prefer) : null, a: Action = { t: "use", id, n, ...(aim && { aim }), ...(pay && { pay }) };
    setMenu(null);
    if (!aim && refuse(m, 0, a) === "Elige un objetivo.") { setSheet(false); setAiming({ id, n }); return; }
    void act(0, a);
  };
  const aimAt = (a: Aim) => {
    if (m.step === "target" && m.waiting === 0) { if (isTarget(a)) void act(0, { t: "target", aim: a }); else setHint("Eso no vale como objetivo."); return true; }
    if (!aiming) return false;
    if (!canAim(m, 0, effectsOf(m, aiming), a)) setAiming(null); else if (aiming.n === undefined) void cast(aiming.id, a); else activate(aiming.id, aiming.n, a);
    return true;
  };
  const byHand = m.waiting === 0 && m.step !== "over" && (tools || m.step === "resolve"), use = (op: Tool) => void act(0, { t: "tool", op });
  const toggle = (id: number) => setChosen((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const setBlock = (b: number, a: number) => {
    const bl = find(m, b), at = find(m, a);
    if (!bl || !at || !m.fights.some((f) => f.attacker === a)) return;
    if (canBlock(m, bl, at)) { setPairs((l) => [...l.filter(([x]) => x !== b), [b, a]]); setPicked(null); } else setHint(has(m, at, "flying") ? "Esa criatura vuela: solo la bloquean las que vuelan o tienen alcance." : "Esa criatura no se puede bloquear.");
  };
  /** Señala una tierra más del montón para pagar con ella. Con todas señaladas, las suelta. */
  const mark = (id: number) => {
    const name = def(m, id).name, pack = m.table.filter((p) => p.side === 0 && !p.tapped && def(m, p.id).name === name && def(m, p.id).mana.length).map((p) => p.id), next = pack.includes(id) && !prefer.includes(id) ? id : pack.find((x) => !prefer.includes(x));
    setPrefer((l) => (next === undefined ? l.filter((x) => !pack.includes(x)) : [...l, next]));
  };
  const tapCard = (id: number) => {
    const p = find(m, id);
    setFocus(id); setMenu(null);
    if (byHand) return setHeld2(id);
    if (aimAt({ creature: id }) || !p) return;
    if (mine && attackers.has(id)) return toggle(id);
    if (mine && m.step === "block") {
      if (blockers.has(id)) { if (pairs.some(([b]) => b === id)) { setPairs((l) => l.filter(([b]) => b !== id)); setPicked(null); } else setPicked(picked === id ? null : id); return; }
      if (picked !== null && m.fights.some((f) => f.attacker === id)) return setBlock(picked, id);
    }
    if (mine && p.side === 0 && !isCreature(m, p) && def(m, id).mana.length && (canPlay.size || canUse.size)) return mark(id);
    setSheet(true);
  };
  const marking = mine && ((m.step === "keep" && me.mulligans > 0) || m.step === "discard"), needed = m.step === "keep" ? me.mulligans : me.hand.length - HAND;

  // ---------- arrastrar ----------
  const under = (x: number, y: number): Aim | null => { const e = document.elementsFromPoint(x, y).map((n) => n.closest<HTMLElement>("[data-item],[data-seat],[data-perm]")).find(Boolean); return !e ? null : e.dataset.item ? { spell: Number(e.dataset.item) } : e.dataset.seat ? { player: Number(e.dataset.seat) as Side } : { creature: Number(e.dataset.card) }; };
  const line = (from: Point | null, to?: Point) => { const a = arrow.current; if (!a) return; if (!from || !to) { a.setAttribute("d", ""); return; } const mx = (from.x + to.x) / 2, my = Math.min(from.y, to.y) - 40; a.setAttribute("d", `M${from.x} ${from.y}Q${mx} ${my} ${to.x} ${to.y}`); };
  const held = useRef<{ id: number; x: number; y: number; e: HTMLElement; moved: boolean; aims: boolean; timer: number } | null>(null), swallow = useRef(false);
  const grab = (id: number, e: Press<HTMLElement>, aims_: boolean) => {
    if (e.button !== 0) return;
    const el = e.currentTarget;
    swallow.current = false;
    held.current = { id, x: e.clientX, y: e.clientY, e: el, moved: false, aims: aims_, timer: window.setTimeout(() => { if (held.current && !held.current.moved) { setFocus(id); setSheet(true); held.current = null; swallow.current = true; } }, 480) };
  };
  const down = (id: number) => (e: Press<HTMLElement>) => { if (e.button === 0) e.currentTarget.setPointerCapture(e.pointerId); grab(id, e, !!aimed(def(m, id).effects)); };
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
    if (h.aims && canPlay.has(h.id)) { const t = under(e.clientX, e.clientY); if (t && canAim(m, 0, d.effects, t)) void cast(h.id, t).then(done); else done(); return; }
    if (!high) return done();
    void cast(h.id).then(done);
  };
  // Criaturas de la mesa: hacia delante para atacar, hasta la que ataca para bloquear.
  const moveSlot = (e: Press<HTMLElement>) => {
    const h = held.current;
    if (!h) return;
    const dx = e.clientX - h.x, dy = e.clientY - h.y, attack = attackers.has(h.id), block = blockers.has(h.id);
    if (!h.moved) { if (Math.hypot(dx, dy) < 9) return; clearTimeout(h.timer); if (!mine || byHand || wants || (!attack && !block)) { held.current = null; return; } h.moved = true; h.e.setPointerCapture(e.pointerId); setFocus(h.id); if (block) setPicked(h.id); }
    if (attack) { h.e.style.transform = `translate(${dx}px,${dy}px) scale(1.05)`; h.e.style.zIndex = "50"; } else line(middle(h.e), { x: e.clientX, y: e.clientY });
  };
  const upSlot = (e: Press<HTMLElement>) => {
    const h = held.current;
    held.current = null;
    if (!h) return;
    clearTimeout(h.timer);
    if (!h.moved) return;
    swallow.current = true;
    line(null); h.e.style.transform = ""; h.e.style.zIndex = "";
    if (attackers.has(h.id)) { const dy = e.clientY - h.y; if (dy < -24) setChosen((l) => (l.includes(h.id) ? l : [...l, h.id])); else if (dy > 24) setChosen((l) => l.filter((x) => x !== h.id)); return; }
    const t = under(e.clientX, e.clientY);
    if (t && "creature" in t && t.creature !== h.id && find(m, t.creature)?.side === 1) setBlock(h.id, t.creature);
    setPicked(null);
  };
  const drop = () => { if (held.current) { clearTimeout(held.current.timer); held.current.e.style.transform = ""; held.current.e.style.zIndex = ""; held.current = null; } line(null); setDrag(null); setPicked(null); };
  // Con el dedo o el ratón sueltos, la flecha sigue al puntero mientras se elige objetivo.
  const aimFrom = aiming?.id ?? (m.step === "target" && m.waiting === 0 ? m.queue[0].id : null);
  useEffect(() => {
    if (aimFrom === null) return;
    const f = (e: globalThis.PointerEvent) => { const c = cardEl(aimFrom); if (c) line(middle(c), { x: e.clientX, y: e.clientY }); };
    addEventListener("pointermove", f);
    return () => { removeEventListener("pointermove", f); line(null); };
  }, [aimFrom]);

  // ---------- botones y teclas ----------
  const window_ = m.step === "respond" || m.step === "final" || (m.step === "tricks" && m.active === 1);
  const passTurn = () => { setSkip(m.active === 0 ? m.turn + 1 : m.turn); if (m.step === "main" && m.active === 0) void act(0, { t: "end" }); else if (m.step === "respond" || m.step === "tricks" || m.step === "final") void act(0, { t: "pass" }); };
  const main: { text: string; do?: () => void } = !mine || m.step === "over" ? { text: m.step === "over" ? "Terminada" : m.waiting === 1 ? "Juega tu rival" : "Un momento" }
    : aiming ? { text: "Cancelar", do: () => setAiming(null) }
    : m.step === "draw" ? { text: "Robar", do: () => void act(0, { t: "draw" }) }
    : m.step === "block" ? { text: pairs.length ? "Confirmar bloqueo" : "No bloquear", do: () => void act(0, { t: "block", pairs }) }
    : m.step === "tricks" ? { text: "Seguir", do: () => void act(0, { t: "pass" }) }
    : m.step === "respond" || m.step === "final" ? { text: "Dejar pasar", do: () => void act(0, { t: "pass" }) }
    : m.step === "target" ? { text: "Elige objetivo" }
    : m.step === "discard" ? { text: `Descartar ${chosen.length} de ${needed}`, do: chosen.length === needed ? () => void act(0, { t: "discard", ids: chosen }) : undefined }
    : m.step === "main" ? (chosen.length ? { text: `Atacar con ${chosen.length}`, do: () => void act(0, { t: "attack", ids: chosen }) } : { text: "Terminar turno", do: () => void act(0, { t: "end" }) }) : { text: m.step === "keep" ? "Elige tu mano" : m.step === "resolve" ? "Resuelve la carta" : "Un momento" };
  const all = mine && m.step === "main" && attackers.size > 0 && !aiming ? () => setChosen(chosen.length ? [] : [...attackers]) : null;
  const side2 = all ? { text: chosen.length ? "Quitar ataque" : attackers.size === 1 ? "Atacar" : "Atacar todas", do: all } : mine && window_ && !aiming ? { text: "Pasar todo", do: passTurn } : null;
  const back = undo && !busy ? () => { now.current = undo; setM(undo); setLives([undo.players[0].life, undo.players[1].life]); setUndo(null); setChosen([]); setAiming(null); } : null;
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    const cancel = () => { setPanel(null); setAiming(null); setMenu(null); setSheet(false); setPicked(null); setPrefer([]); if (m.step === "main") setChosen([]); };
    if (e.key === "Escape") return cancel();
    // Con una ventana abierta mandan sus botones.
    if (document.querySelector(".m-veil,.m-opening") || e.repeat || e.metaKey || e.altKey || (e.ctrlKey && e.key !== "Control")) return;
    const k = e.key === " " ? main.do : e.key === "Enter" ? (chosen.length || pairs.length || aiming ? main.do : mine && ["main", "respond", "tricks", "final"].includes(m.step) ? passTurn : undefined) : e.key.toLowerCase() === "z" ? back : e.key.toLowerCase() === "a" ? all : null;
    if (e.key === " " || e.key === "Enter" || k) { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); k?.(); }
  };
  useEffect(() => {
    // Quien se mueve con el tabulador usa Espacio e Intro en el botón que tiene marcado.
    let tabbing = false, alone = false;
    const kd = (e: KeyboardEvent) => { alone = e.key === "Control"; if (e.key === "Tab") tabbing = true; if (tabbing && (e.key === " " || e.key === "Enter")) return; keys.current(e); };
    const ku = (e: KeyboardEvent) => { if (e.key === "Control" && alone) setFull((f) => !f); alone = false; };
    const pd = () => { tabbing = false; alone = false; };
    addEventListener("keydown", kd); addEventListener("keyup", ku); addEventListener("pointerdown", pd, true);
    return () => { removeEventListener("keydown", kd); removeEventListener("keyup", ku); removeEventListener("pointerdown", pd, true); };
  }, []);

  // ---------- pintar ----------
  const phrase = say(m, { selected: chosen.length, force, aiming: wants, playable: canPlay.size > 0, usable: canUse.size > 0, attackers: attackers.size > 0, blockers: blockers.size > 0, picked: picked !== null, pairs, answer: canPlay.size + canUse.size > 0 });
  const big = focus !== null && m.defs[focus] ? focus : null;
  const fighting = new Set([...m.fights.map((f) => f.attacker), ...chosen.filter((c) => attackers.has(c))]);
  const lines: Line[] = [...(m.waiting === 0 && m.step === "block" ? pairs : m.fights.flatMap((f) => f.blockers.map((b) => [b, f.attacker]))).map(([b, a]): Line => ({ key: `${b}-${a}`, from: () => cardEl(b), to: () => cardEl(a) })), ...m.stack.flatMap((i): Line[] => (i.aim && !("spell" in i.aim) ? [{ key: `s${i.n}`, from: () => document.querySelector(`[data-item="${i.n}"]`), to: () => elOf(i.aim!), aim: true }] : []))];
  const abilities = (id: number): { n: number; a: Ability; on: boolean }[] => def(m, id).abilities.map((a, n) => ({ n, a, on: !!canUse.get(id)?.includes(n) && mine }));

  /** Una carta de la mesa, con su botón de habilidad si se puede usar ahora. */
  const slot = (p: Permanent, cls = "", style?: CSSProperties) => {
    const d = def(m, p.id), ready = mine && (attackers.has(p.id) || blockers.has(p.id)) && !fighting.has(p.id), uses = mine && !wants && !byHand ? canUse.get(p.id) : undefined;
    return <div key={p.id} className={`m-box ${cls}`} style={style}>
      <button type="button" data-card={p.id} data-perm data-zone="table" className={["m-slot", d.kind === "creature" ? "big" : "low", p.tapped && "tapped", p.sick && isCreature(m, p) && !has(m, p, "haste") && "sick", fighting.has(p.id) && "fighting", ready && "ready", picked === p.id && "picked", byHand && held2 === p.id && "picked", isTarget({ creature: p.id }) && "target", pairs.some(([b]) => b === p.id) && "paired", paying.has(p.id) && "paying", prefer.includes(p.id) && "prefer"].filter(Boolean).join(" ")}
        onClick={() => { if (swallow.current) { swallow.current = false; return; } tapCard(p.id); }} onPointerDown={(e) => grab(p.id, e, false)} onPointerMove={moveSlot} onPointerUp={upSlot} onPointerCancel={drop} onPointerEnter={(e) => e.pointerType === "mouse" && !held.current && setFocus(p.id)} onContextMenu={(e) => { e.preventDefault(); setFocus(p.id); setSheet(true); }}
        aria-label={`${d.name}${d.kind === "creature" ? `, ${powerOf(m, p)}/${toughnessOf(m, p) - p.damage}` : ""}${p.tapped ? ", girada" : ""}${fighting.has(p.id) ? ", ataca" : ""}${dead.has(p.id) ? ", moriría" : ""}${prefer.includes(p.id) ? ", señalada para pagar" : ""}`}><Face d={d} m={m} p={p} />{dead.has(p.id) && <i className="m-doom"><Skull size={18} strokeWidth={1.75} /></i>}</button>
      {uses && <button type="button" className="m-use" aria-label={`Usar ${d.name}`} title={uses.length === 1 ? effectsText(d.abilities[uses[0]].effects) : "Habilidades"} onClick={(e) => { setFocus(p.id); if (uses.length === 1) activate(p.id, uses[0]); else { const r = e.currentTarget.getBoundingClientRect(); setMenu({ id: p.id, at: { x: r.left, y: r.bottom } }); } }}><Zap size={16} strokeWidth={1.75} /></button>}
    </div>;
  };
  const half = (s: Side): ReactNode => {
    const side = m.table.filter((p) => p.side === s), body = side.filter((p) => isCreature(m, p)), worn = (id: number) => m.table.filter((q) => q.on === id), loose = side.filter((p) => !isCreature(m, p) && !(p.on !== null && find(m, p.on)));
    // Las tierras iguales van en un montón.
    const byName = new Map<string, Permanent[]>();
    for (const p of loose.sort((a, b) => a.id - b.id)) byName.set(def(m, p.id).name, [...(byName.get(def(m, p.id).name) ?? []), p]);
    const packs = [...byName].sort(([, a], [, b]) => Number(def(m, a[0].id).kind === "land") - Number(def(m, b[0].id).kind === "land") || a[0].id - b[0].id), extra = loose.length - packs.length, pl = m.players[s];
    const rows = [
      <div key="c" className="m-row creatures" style={{ "--n": body.length } as CSSProperties}>{body.map((p) => { const on = worn(p.id); return <div key={p.id} className="m-unit">{on.map((q, i) => slot(q, "worn", { "--i": on.length - i } as CSSProperties))}{slot(p)}</div>; })}</div>,
      <div key="l" className="m-row lands" style={{ "--p": packs.length, "--e": Math.max(1, extra) } as CSSProperties}>{packs.map(([name, l]) => <div key={name} className="m-pack">{l.map((p) => slot(p))}{l.length > 1 && <b className="m-tally" title={`${l.filter((p) => !p.tapped).length} sin girar de ${l.length}`}>{l.filter((p) => !p.tapped).length}</b>}</div>)}</div>,
    ];
    return <section className={`m-half s${s}`} aria-label={s === 0 ? "Tu mesa" : "Mesa del rival"}>
      {options.mat === "bordado" && <Sky n={s === 0 ? 1 : 0} />}
      {s === 1 && <div className="m-foehand" data-pile="hand1" role="img" aria-label={`Mano del rival: ${foe.hand.length}`}>{foe.hand.slice(0, 10).map((_, i) => <i key={i} />)}</div>}
      <div className="m-rows">{s === 1 ? rows.reverse() : rows}</div>
      <div className="m-piles">
        <button type="button" data-pile={`library${s}`} className={`m-pile back${s === 0 && mine && m.step === "draw" ? " ready" : ""}`} aria-label={`${s === 0 ? "Tu biblioteca" : "Biblioteca del rival"}: ${pl.library.length} cartas`} onClick={() => s === 0 && m.step === "draw" && void act(0, { t: "draw" })}><b>{pl.library.length}</b></button>
        <button type="button" data-pile={`grave${s}`} className="m-pile" aria-label={`${s === 0 ? "Tu cementerio" : "Cementerio del rival"}: ${pl.grave.length} cartas`} onClick={() => setPanel(s === 0 ? "grave0" : "grave1")}>{pl.grave.length ? <Face d={def(m, pl.grave.at(-1)!)} /> : null}<b>{pl.grave.length}</b></button>
      </div>
    </section>;
  };
  const inHand = big !== null && mine && me.hand.includes(big);

  return <main className={`m-table${busy ? " busy" : ""}${byHand ? " hands" : ""}${wants ? " aiming" : ""}`}>
    <div className={`m-mesa${m.stack.length ? " piled" : ""}`} onClick={(e) => { if (e.target === e.currentTarget || (e.target as Element).matches(".m-half,.m-rows,.m-row,.m-unit,.m-pack")) { setAiming(null); setMenu(null); setPrefer([]); } }}>
      <Corners />{half(1)}
      <div className="m-spine" role="status"><Spark /><span><b>{phrase.text}</b>{options.guide && phrase.tip && mine && <small>{phrase.tip}</small>}</span><Spark flip /></div>
      {half(0)}
      {m.stack.length > 0 && <ol className={`m-stack${targets?.some((t) => "spell" in t) ? " wanted" : ""}`} aria-label="Lo que está a punto de pasar">{m.stack.map((i, k) => <li key={i.n} style={{ "--k": m.stack.length - 1 - k } as CSSProperties}>
        <button type="button" data-item={i.n} data-card={i.kind === "spell" ? i.id : undefined} data-zone="stack" className={`m-item${i.side === 1 ? " theirs" : ""}${isTarget({ spell: i.n }) ? " target" : ""}`} aria-label={itemText(m, i)} onClick={() => { setFocus(i.id); if (!aimAt({ spell: i.n })) setSheet(true); }} onPointerEnter={(e) => e.pointerType === "mouse" && setFocus(i.id)}><Face d={def(m, i.id)} /></button>
        {k === m.stack.length - 1 && (i.kind !== "spell" || (def(m, i.id).support === "auto" && gist(def(m, i.id)))) && <p>{i.kind === "spell" ? gist(def(m, i.id)) : `${effectsText(i.effects)}.`}</p>}</li>)}</ol>}
    </div>
    <button type="button" data-seat={1} className={`m-rival m-skin${isTarget({ player: 1 }) ? " target" : ""}`} onClick={() => aimAt({ player: 1 })} aria-label={`Rival principiante, ${lives[1]} vidas, ${foe.hand.length} cartas en la mano`}>
      <Corners /><img src={beginnerFace} alt="" /><span className="m-who"><b>Principiante</b><small>{foe.hand.length} en la mano</small></span><Banner life={lives[1]} side={1} next={busy ? 0 : doom?.life[1]} />
    </button>
    {byHand && <Hands m={m} chosen={held2} clear={() => setHeld2(null)} tool={use} done={() => { setTools(false); setHeld2(null); void act(0, { t: "resolved" }); }} close={() => { setTools(false); setHeld2(null); }} open={setPanel} />}
    <Detail m={m} id={big} sheet={sheet} close={() => setSheet(false)} go={inHand && canPlay.has(big) ? () => void cast(big) : null} why={inHand && !canPlay.has(big) ? refuse(m, 0, def(m, big).kind === "land" ? { t: "land", id: big } : { t: "cast", id: big }) : null} abilities={big !== null && find(m, big)?.side === 0 ? abilities(big) : []} use={(n) => big !== null && activate(big, n)} />
    <section data-seat={0} className={`m-me m-skin${isTarget({ player: 0 }) ? " target" : ""}`} aria-label="Tú" onClick={() => aimAt({ player: 0 })}>
      <Corners />
      <ol aria-label="Fases del turno" className={m.active === 1 ? "theirs" : ""}>{PHASES.map((x, i) => { const text = <><span className="long">{x}</span><span className="short">{SHORT[i]}</span></>; return <li key={x} aria-current={i === phaseOf(m) ? "step" : undefined} className={i < phaseOf(m) ? "past" : ""}>{i === 4 ? <button type="button" className="m-stop" aria-pressed={options.stopEnd} title={options.stopEnd ? "Se para al acabar el turno del rival. Toca para quitarlo." : "Toca para parar siempre al acabar el turno del rival"} onClick={() => change({ stopEnd: !options.stopEnd })}>{text}<Flag size={14} strokeWidth={1.75} /></button> : text}</li>; })}</ol>
      <Banner life={lives[0]} side={0} next={busy ? 0 : doom?.life[0]} />
      {full && <button type="button" className="m-full" title="La partida para en cada paso. Toca para quitarlo." onClick={() => setFull(false)}>Control total</button>}
    </section>
    <div className={`m-hand${m.step === "keep" || m.step === "discard" ? " all" : ""}`} data-pile="hand0" style={{ "--n": me.hand.length } as CSSProperties} aria-label="Tu mano">{me.hand.map((id, i) => { const d = def(m, id), t = i - (me.hand.length - 1) / 2; return (
      <button key={id} type="button" data-card={id} data-zone="hand" className={["m-inhand", mine && canPlay.has(id) && "ready", (aiming?.id === id || drag === id) && "held", focus === id && sheet && "up", ((chosen.includes(id) && marking) || (byHand && held2 === id)) && "marked"].filter(Boolean).join(" ")} style={{ "--t": t } as CSSProperties}
        onPointerDown={down(id)} onPointerMove={moving} onPointerUp={up} onPointerCancel={drop} onPointerEnter={(e) => e.pointerType === "mouse" && !held.current && setFocus(id)} onContextMenu={(e) => { e.preventDefault(); setFocus(id); setSheet(true); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); setFocus(id); if (canPlay.has(id)) void cast(id); } }}
        aria-label={`${d.name}, ${kindText(d)}${canPlay.has(id) ? ", la puedes jugar" : ""}`}><Face d={d} /></button>); })}</div>
    <div className="m-actions">
      <button type="button" className="m-brass" disabled={!main.do} onClick={main.do}>{main.text}</button>
      <div>{side2 && <button type="button" className="m-leather wide" onClick={side2.do}>{side2.text}</button>}
        <button type="button" className="m-leather" aria-label="Deshacer" title="Deshacer (Z)" disabled={!back} onClick={() => back?.()}><Undo2 size={20} strokeWidth={1.75} /></button>
        <span className="m-top"><button type="button" className="m-leather" aria-label="Ajustar a mano" title="Ajustar a mano" aria-pressed={tools} disabled={m.waiting !== 0 || ["keep", "over", "resolve", "target"].includes(m.step)} onClick={() => { setTools(!tools); setHeld2(null); setAiming(null); }}><Hand size={20} strokeWidth={1.75} /></button><button type="button" className="m-leather" aria-label="Historial" title="Historial" onClick={() => setPanel("log")}><History size={20} strokeWidth={1.75} /></button>
        <button type="button" className="m-leather" aria-label="Ajustes de la partida" title="Ajustes" onClick={() => setPanel("settings")}><Settings2 size={20} strokeWidth={1.75} /></button></span></div>
    </div>

    <Links lines={lines} busy={busy} m={m} />
    <svg className="m-over" aria-hidden="true"><defs><marker id="m-tip" markerWidth="5" markerHeight="5" refX="3" refY="2.5" orient="auto"><path d="M0 0 5 2.5 0 5z" fill="#ffd97a" /></marker></defs><path ref={arrow} className="m-arrow" markerEnd="url(#m-tip)" /></svg>
    <div data-fx className="m-fx" aria-hidden="true" />
    {menu && find(m, menu.id) && <div className="m-menu m-skin" role="menu" aria-label={`Habilidades de ${def(m, menu.id).name}`} style={{ left: Math.max(8, Math.min(menu.at.x, innerWidth - 288)), top: Math.max(8, Math.min(menu.at.y + 6, innerHeight - 60 * def(m, menu.id).abilities.length - 24)) }}><Abilities list={abilities(menu.id)} use={(n) => activate(menu.id, n)} /></div>}
    {banner && <div className="m-turn" role="status">{banner}</div>}
    {hint && <div className="m-hint" role="alert">{hint}</div>}
    {m.step === "keep" && m.waiting === 0 && <div className="m-opening m-skin" role="dialog" aria-label="Tu mano inicial"><Corners /><h2>{me.mulligans ? `Elige ${needed} para poner debajo` : "Tu mano inicial"}</h2><p>{m.first === 0 ? "Empiezas tú y no robas en el primer turno." : "Empieza tu rival."} Tienes {me.hand.filter((c) => def(m, c).kind === "land").length} tierras.{options.guide && " Entre dos y cuatro suele ser una buena mano."}</p><div><button type="button" className="m-brass" disabled={chosen.length !== me.mulligans} onClick={() => void act(0, { t: "keep", sink: chosen })}>Me la quedo</button><button type="button" className="m-leather" disabled={me.mulligans > 5} onClick={() => void act(0, { t: "mulligan" })}>Cambiarla</button></div></div>}
    {note && <div className="m-veil" onClick={(e) => e.target === e.currentTarget && setNote(null)}><section className="m-lesson m-skin" role="dialog" aria-label={note.title}><Corners /><div className="m-lesson-cards">{note.cards.map((id) => <Face key={id} d={def(m, id)} />)}</div><div><h2>{note.title}</h2>{note.lines.map((l, i) => <p key={i}>{l}</p>)}<div className="m-buttons"><button type="button" className="m-brass" autoFocus onClick={() => setNote(null)}>Entendido</button><button type="button" className="m-plain" onClick={() => { change({ guide: false }); setNote(null); }}>No explicar más</button></div></div></section></div>}
    {panel && <PanelBox m={m} what={panel} close={() => setPanel(null)} pick={(id) => { setPanel(null); if (byHand) return setHeld2(id); setFocus(id); setSheet(true); }}>
      <Switch on={options.guide} set={(g) => change({ guide: g })} title="Partida guiada" text="Consejos y explicación de cada combate." />
      <Switch on={options.autoDraw} set={(autoDraw) => change({ autoDraw })} title="Robar solo" text="La carta de cada turno llega sin tocar la biblioteca." />
      <Switch on={options.stopEnd} set={(stopEnd) => change({ stopEnd })} title="Parar al final del turno del rival" text="Para jugar instantáneos con el maná que te sobra." />
      <Switch on={full} set={setFull} title="Control total" text="La partida para en cada paso, aunque no puedas hacer nada." />
      <div><h3>Fondo de la mesa</h3><Mats value={options.mat} onValue={(mat) => change({ mat })} /></div>
      <div className="m-keysheet"><h3>Teclas</h3><dl>{SHORTCUTS.map(([k, t]) => <div key={k}><dt>{k}</dt><dd>{t}</dd></div>)}</dl></div>
      <button type="button" className="m-leather wide" disabled={m.step === "over"} onClick={() => { setPanel(null); void act(0, { t: "concede" }); }}><Flag size={18} strokeWidth={1.75} />Rendirse</button>
    </PanelBox>}
    {m.step === "over" && !busy && !note && <div className="m-veil"><section className="m-end m-skin" role="dialog" aria-label="Fin de la partida"><Corners /><img src={beginnerFace} alt="" /><div><h2>{m.winner === null ? "Empate" : m.winner === 0 ? "Has ganado" : "Ha ganado tu rival"}</h2><p>{(() => { const e = m.log.at(-1); return e?.t !== "end" ? "" : e.why === "concede" ? "Te has rendido." : e.why === "library" ? (m.winner === 0 ? "A tu rival no le quedaban cartas que robar." : "No te quedaban cartas que robar.") : `Quedáis ${m.players[0].life} a ${m.players[1].life} en el turno ${m.turn}.`; })()}</p><div className="m-buttons"><button type="button" className="m-brass" onClick={again}>Otra partida</button><button type="button" className="m-leather" onClick={leave}>Cambiar de mazo</button></div></div></section></div>}
  </main>;
}

const TITLES: Record<Panel, string> = { log: "Historial", settings: "Ajustes de la partida", library: "Tu mazo", hand: "Tu mano", grave0: "Tu cementerio", grave1: "Cementerio del rival" };
/** Las ventanas: historial, ajustes y montones de cartas. */
function PanelBox({ m, what, close, pick, children }: { m: Match; what: Panel; close: () => void; pick: (id: number) => void; children: ReactNode }) {
  const pile = what === "hand" ? m.players[0].hand : what === "library" ? [...m.players[0].library].sort((a, b) => def(m, b).name.localeCompare(def(m, a).name)) : what === "grave0" ? m.players[0].grave : what === "grave1" ? m.players[1].grave : null;
  return <div className="m-veil" onClick={(e) => e.target === e.currentTarget && close()}><section className="m-panel m-skin" role="dialog" aria-label={TITLES[what]}>
    <header><h2>{TITLES[what]}</h2><button type="button" className="m-leather" aria-label="Cerrar" onClick={close}><X size={20} strokeWidth={1.75} /></button></header>
    {what === "log" && <ol className="m-log">{m.log.map((e, i) => ({ i, e, t: tell(m, e) })).filter((x) => x.t).reverse().map((x) => <li key={x.i} className={x.e.t === "turn" ? "turn" : ""}>{x.t}</li>)}</ol>}
    {what === "settings" && <div className="m-settings">{children}</div>}
    {what === "library" && <p>Está por orden alfabético, no por el orden en que saldrán. Después de buscar, baraja.</p>}
    {pile && (pile.length ? <div className="m-grid">{[...pile].reverse().map((id) => <button key={id} type="button" className="m-pick" onClick={() => pick(id)}><Face d={def(m, id)} /></button>)}</div> : <p>{what === "hand" || what === "library" ? "No queda ninguna carta." : "Aquí van las cartas que mueren, los hechizos usados y lo que se descarta. Todavía no hay ninguna."}</p>)}
  </section></div>;
}

const Abilities = ({ list, use }: { list: { n: number; a: Ability; on: boolean }[]; use: (n: number) => void }) => <>{list.map(({ n, a, on }) => <button key={n} type="button" className="m-leather m-ability" disabled={!on} onClick={() => use(n)}><span>{(a.cost.generic > 0 || a.cost.pips.length > 0) && <Mana cost={a.cost} />}{a.tap && <RotateCw size={16} strokeWidth={1.75} aria-label="girarla" />}{extraCost(a).filter((x) => x !== "girarla").join(", ")}</span>{effectsText(a.effects)}</button>)}</>;

/** La carta en grande: fija en el PC, se abre desde abajo en el móvil. */
function Detail({ m, id, sheet, close, go, why, abilities, use }: { m: Match; id: number | null; sheet: boolean; close: () => void; /** Jugarla, si se puede. */ go: (() => void) | null; why: string | null; abilities: { n: number; a: Ability; on: boolean }[]; use: (n: number) => void }) {
  const d = id === null ? null : def(m, id), p = id === null ? undefined : find(m, id), pic = usePic(d?.key ?? ""), host = p?.on != null ? find(m, p.on) : undefined;
  const help = d && (d.support === "auto" ? null : d.support === "partial" ? "La app la mueve, ataca y bloquea. Lo demás del texto lo haces tú con los botones de «Ajustar a mano»." : "Esta la resuelves tú: al jugarla salen los botones.");
  return <aside className={`m-detail${sheet && d ? " open" : ""}`} aria-label="Carta en grande" onClick={(e) => e.target === e.currentTarget && close()}><div className={`m-bigcard ${d ? colorOf(d) : ""}`}>
    {d ? <>
      <div className="m-bigname"><b>{d.name}</b><Cost d={d} /></div>
      {pic?.url ? <div className="m-real"><img src={pic.url} alt="" /></div> : <CardArt art={d.key} color={colorOf(d)} />}
      <div className="m-kind"><span>{pic?.type || kindText(d)}</span>{d.kind === "creature" && <b>{p ? `${powerOf(m, p)}/${toughnessOf(m, p)}` : `${d.power}/${d.toughness}`}</b>}</div>
      <div className="m-text">{pic ? pic.text.split("\n").filter((t) => t && t !== "//").map((t, i) => <p key={i}>{t}</p>) : cardText(d).map((t) => <p key={t}>{t}</p>)}{help && <p className="m-why">{help}</p>}{host && <p>La lleva {def(m, host.id).name}.</p>}{p && p.damage > 0 && <p>Tiene {p.damage} de daño este turno.</p>}{p?.sick && isCreature(m, p) && p.side === 0 && !has(m, p, "haste") && <p>Acaba de llegar: podrá atacar en tu próximo turno.</p>}</div>
      {go ? <button type="button" className="m-brass" onClick={go}>{aimed(d.effects) ? "Elegir objetivo" : "Jugar"}</button> : why ? <p className="m-why">{why}</p> : null}
      <Abilities list={abilities} use={use} />
      <button type="button" className="m-leather m-close" onClick={close}>Cerrar</button>
    </> : <p className="m-empty">Toca una carta para verla en grande.</p>}
  </div></aside>;
}

interface Line { key: string; from: () => Element | null; to: () => Element | null; /** Del hechizo a su objetivo. */ aim?: boolean }
/** Quién bloquea a quién y a qué apunta cada hechizo. */
function Links({ lines, busy, m }: { lines: Line[]; busy: boolean; m: Match }) {
  const [drawn, setDrawn] = useState<{ a: Point; b: Point; aim?: boolean }[]>([]), key = lines.map((l) => l.key).join();
  useLayoutEffect(() => {
    if (busy || !key) { setDrawn([]); return; }
    const go = () => setDrawn(lines.flatMap((l) => { const x = l.from(), y = l.to(); return x && y ? [{ a: middle(x), b: middle(y), aim: l.aim }] : []; }));
    go();
    const t = setTimeout(go, 260);
    addEventListener("resize", go);
    return () => { clearTimeout(t); removeEventListener("resize", go); };
    // Se recalcula con cada mesa nueva: las cartas cambian de sitio.
  }, [key, busy, m]);
  return <svg className="m-over" aria-hidden="true">{drawn.map(({ a, b, aim }, i) => aim ? <path key={i} d={`M${a.x} ${a.y}Q${(a.x + b.x) / 2} ${Math.min(a.y, b.y) - 50} ${b.x} ${b.y}`} className="m-arrow" markerEnd="url(#m-tip)" /> : <g key={i}><path d={`M${a.x} ${a.y}L${b.x} ${b.y}`} className="m-link" /><circle cx={(a.x + b.x) / 2} cy={(a.y + b.y) / 2} r="5" fill="#ffd97a" /></g>)}</svg>;
}
