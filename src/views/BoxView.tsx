import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, Check, CircleHelp, Images, List, LoaderCircle, PackageOpen, Search, Trash2, WifiOff } from "lucide-react";
import { errorText, searchCards, type Card } from "../lib/api";
import { copiesOf, displayName, eur, eurShort, num, plural, shortDate } from "../lib/cards";
import { cn } from "../lib/cn";
import { START, owned, priceRange, stand, standing, totalOf, type Mine } from "../lib/scan/box";
import { again, alike, firm, readBox, versionsOf, type BoxCard, type Found, type Hint } from "../lib/scan/boxReader";
import { openPhoto, useCamera } from "../lib/scan/camera";
import { Frames } from "../lib/scan/frames";
import { overlap, sizeOf, type Quad } from "../lib/scan/geometry";
import { keepBox, openBox } from "../lib/scan/keep";
import type { ArtHit } from "../lib/scan/match";
import type { Manifest } from "../lib/scan/pack";
import { Scanner, forgetCards } from "../lib/scan/scanner";
import { session, useScans, type Mark, type Shot } from "../lib/scan/list";
import { useStore } from "../lib/store";
import { CardImage } from "../components/CardList";
import { CardPanel } from "../components/CardPanel";
import { Metrics } from "../components/Metrics";
import { LYING, Problem, Round, SetPicker, TopBar, Working, dark } from "../components/ScanParts";
import { Button } from "../components/ui/button";
import { Empty, Notice } from "../components/ui/display";
import { SearchInput, Segmented } from "../components/ui/fields";
import { Panel } from "../components/ui/panel";

/** Lado largo de las fotos. Con más puntos, el móvil tarda en moverlas y no se lee mejor. */
const LONG = 3200;
const HERE = "#/escanear/caja", STRICT = "grimorio_caja_edicion";
/** Lo que se dice de una carta señalada: la tiene, le falta, o todavía no se sabe. */
type Kind = "mine" | "missing" | null;
/** Si hay una versión dudosa, cuentan todas las que puede ser. */
const sightOf = (arts: ArtHit[]): NonNullable<Mark["seen"]> => ({ ids: arts[0]?.ids ?? [], oracles: arts[0]?.oracle ? [arts[0].oracle] : [], sure: firm(arts) });

export function BoxView({ manifest, part }: { manifest: Manifest; part: string }) {
  const { byCard, items, setMap, sync, prefs } = useStore(), { set, user } = useScans();
  const [cards, setCards] = useState(session.box.cards), [shots, setShots] = useState(session.box.shots), [current, setCurrent] = useState<string | null>(session.box.shots.at(-1)?.id ?? null);
  const [ready, setReady] = useState(false), [error, setError] = useState<string | null>(null), [open, setOpen] = useState<string | null>(null), [detail, setDetail] = useState<Card | null>(null);
  const [strict, setStrict] = useState(() => localStorage.getItem(STRICT) === "misma");
  const scanner = useRef<Scanner | null>(null), alive = useRef(true), loaded = useRef(Promise.resolve()), queue = useRef(Promise.resolve()), now = useRef(cards), pics = useRef(shots);
  const put = (l: BoxCard[]) => { now.current = l; session.box.cards = l; setCards(l); };
  const place = (l: Shot[]) => { pics.current = l; session.box.shots = l; setShots(l); };
  const change = (id: string, f: (s: Shot) => Shot) => place(pics.current.map((s) => (s.id === id ? f(s) : s)));
  useEffect(() => {
    const s = new Scanner();
    scanner.current = s; alive.current = true;
    // Una foto que se quedó a medias al salir ya no se va a terminar.
    place(pics.current.map((x) => (x.busy ? { ...x, busy: false, marks: x.marks.filter((m) => m.id || m.seen) } : x)));
    loaded.current = s.load(manifest);
    loaded.current.then(() => setReady(true)).catch((e) => setError(errorText(e)));
    return () => { alive.current = false; s.close(); scanner.current = null; forgetCards(); };
  }, [manifest]);

  // Si el móvil cerró la app, la caja sigue como estaba.
  const saving = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (session.asked) return;
    session.asked = true;
    openBox(user).then((b) => { if (!b || now.current.length || pics.current.length) return; put(b.cards); place(b.shots); setCurrent(b.shots.at(-1)?.id ?? null); }).catch(() => undefined);
  }, [user]);
  useEffect(() => { clearTimeout(saving.current); saving.current = window.setTimeout(() => void keepBox(user, session.box).catch(() => undefined), 700); }, [cards, shots, user]);

  const mine = useMemo((): Mine => {
    const all = new Map<string, number>();
    for (const i of items) if (i.card.oracle_id) { const k = i.card.oracle_id.slice(0, START); all.set(k, (all.get(k) ?? 0) + i.quantity); }
    return { copies: (id) => copiesOf(byCard.get(id)), cards: (o) => all.get(o) ?? 0 };
  }, [items, byCard]);
  const known = (c: BoxCard) => (c.state === "sure" || c.state === "pick" ? standing(c, mine) : null);
  const kindOf = useCallback((m: Mark): Kind => {
    const c = m.id ? cards.find((x) => x.id === m.id) : undefined, s = c && (c.state === "sure" || c.state === "pick") ? standing(c, mine) : m.seen?.sure && (!c || c.state === "wait") ? stand(m.seen.ids, m.seen.oracles, mine) : null;
    return s && (owned(s.kind, strict) ? "mine" : "missing");
  }, [cards, mine, strict]);

  /** Lo que se va sabiendo de una carta de la foto. La segunda vez, ya con su nombre, sustituye a la primera. */
  const learn = (shot: string, f: Found) => {
    const s = pics.current.find((x) => x.id === shot);
    if (!s) return;
    const old = s.marks.find((m) => m.at === f.at), before = old?.id ? now.current.find((c) => c.id === old.id) : undefined;
    // Si ya la ha elegido a mano, manda lo que ha dicho.
    if (before?.picked) return;
    let id = old?.id ?? null;
    if (f.card) {
      const c = f.card, rest = !before ? now.current : before.times > 1 ? now.current.map((x) => (x === before ? { ...x, times: x.times - 1 } : x)) : now.current.filter((x) => x !== before);
      const same = rest.find((x) => (c.card ? x.card?.id === c.card.id : c.state === "pick" && x.state === "pick" && x.art === c.art));
      id = same?.id ?? (before?.times === 1 ? before.id : crypto.randomUUID());
      put(same ? rest.map((x) => (x === same ? { ...x, times: x.times + 1 } : x)) : [...rest, { ...c, id, times: 1 }]);
    }
    change(shot, (x) => ({ ...x, marks: [...x.marks.filter((m) => m.at !== f.at), { at: f.at, quad: f.quad, id, seen: sightOf(f.seen.arts) }].sort((a, b) => a.at - b.at) }));
  };
  /** Cambia una carta de la caja. Si así queda igual que otra, se juntan, y las fotos señalan a la que queda. */
  const settle = (id: string, p: Partial<BoxCard>) => {
    const c = now.current.find((x) => x.id === id);
    if (!c) return;
    const next = { ...c, ...p }, twin = next.card && now.current.find((x) => x.id !== id && x.card?.id === next.card!.id);
    put(twin ? now.current.flatMap((x) => (x.id === id ? [] : x === twin ? [{ ...x, times: x.times + next.times, picked: x.picked || next.picked }] : [x])) : now.current.map((x) => (x.id === id ? next : x)));
    if (!twin) return;
    place(pics.current.map((s) => ({ ...s, marks: s.marks.map((m) => (m.id === id ? { ...m, id: twin.id } : m)) })));
    setOpen((o) => (o === id ? twin.id : o));
  };
  /** Las fotos se miran por orden, aunque se sigan haciendo más. Se pueden hacer desde el primer momento: esperan a que el escáner esté preparado. */
  async function add(photo: ImageBitmap, before: Hint[] = []) {
    const w = photo.width, h = photo.height, k = Math.min(1, 1600 / Math.max(w, h)), c = Object.assign(document.createElement("canvas"), { width: Math.round(w * k), height: Math.round(h * k) }), id = crypto.randomUUID();
    c.getContext("2d")!.drawImage(photo, 0, 0, c.width, c.height);
    const small = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.85));
    if (!small) { photo.close(); setError("No se ha podido guardar la foto. Hazla otra vez."); return; }
    setError(null); setCurrent(id);
    place([...pics.current, { id, url: URL.createObjectURL(small), w, h, busy: true, marks: [] }]);
    window.location.hash = `${HERE}-foto`;
    queue.current = queue.current.then(async () => {
      const gone = () => !alive.current || !pics.current.some((x) => x.id === id);
      if (gone() || !scanner.current) { photo.close(); return; }
      try { await loaded.current; await readBox(scanner.current, photo, before, setMap, set, { found: (l) => change(id, (s) => ({ ...s, marks: l.map((quad, at) => ({ at, quad, id: null, seen: null })) })), read: (f) => learn(id, f) }, gone); }
      catch (e) { if (alive.current) setError(errorText(e)); }
      // Los trozos que al final no eran una carta no se dejan marcados.
      if (alive.current) change(id, (s) => ({ ...s, busy: false, marks: s.marks.filter((m) => m.seen) }));
    });
  }
  /** Quita una foto y las cartas que solo salían en ella. */
  function drop(shot: Shot) {
    const gone = new Map<string, number>();
    for (const m of shot.marks) if (m.id) gone.set(m.id, (gone.get(m.id) ?? 0) + 1);
    put(now.current.flatMap((c) => { const n = gone.get(c.id) ?? 0; return n >= c.times ? [] : n ? [{ ...c, times: c.times - n }] : [c]; }));
    place(pics.current.filter((s) => s.id !== shot.id)); URL.revokeObjectURL(shot.url);
    setCurrent(pics.current.at(-1)?.id ?? null);
    window.history.back();
  }
  const clear = () => { for (const s of pics.current) URL.revokeObjectURL(s.url); put([]); place([]); setCurrent(null); setError(null); window.location.replace(HERE); };

  // Lo que se vio sin conexión se consulta en cuanto vuelve.
  const waiting = cards.filter((c) => c.state === "wait").map((c) => c.id).join(), busy = shots.some((s) => s.busy);
  useEffect(() => {
    if (!waiting || busy) return;
    const go = async () => {
      for (const c of now.current.filter((x) => x.state === "wait")) {
        // Mientras se consultaba, puede que ya la haya elegido a mano o la haya quitado.
        try { const found = await again(c, setMap, set); if (now.current.find((x) => x.id === c.id)?.state === "wait") settle(c.id, found); } catch { return; }
      }
    };
    void go();
    window.addEventListener("online", go);
    return () => window.removeEventListener("online", go);
  }, [waiting, busy, setMap, set]);

  /** De varias cartas parecidas, primero se dice cuál es; si esa ilustración sale en varias ediciones, falta decir la edición. */
  async function choose(c: BoxCard, card: Card) {
    const edit = (p: Partial<BoxCard>) => settle(c.id, { ...p, picked: true }), versions = c.state === "ask" && c.options.some((o) => o.id === card.id) ? await versionsOf(c.seen, card) : [];
    if (versions.length > 1) edit({ state: "pick", card: null, options: versions });
    else edit({ state: "sure", card, options: c.options.some((o) => o.id === card.id) && c.state !== "ask" ? c.options : [card] });
  }
  const shot = shots.find((s) => s.id === current) ?? shots.at(-1), picked = cards.find((c) => c.id === open), view = part === "caja-lista" ? "list" : part === "caja-foto" && shot ? "shot" : "camera";
  // A una foto solo se llega desde la cámara: si la app se abre aquí, se empieza por ella, y así «atrás» siempre lleva a algún sitio.
  useEffect(() => { if (part === "caja-foto" && !shot) window.location.replace(HERE); }, [part, shot]);
  const panels = <>
    {picked && <BoxPanel key={picked.id} item={picked} onClose={() => setOpen(null)} onPick={(card) => void choose(picked, card)}
      onRemove={() => { put(now.current.filter((x) => x.id !== picked.id)); place(pics.current.map((s) => ({ ...s, marks: s.marks.filter((m) => m.id !== picked.id) }))); }} onDetail={(c) => { window.history.back(); setTimeout(() => setDetail(c), 400); }} />}
    {detail && <CardPanel card={detail} tab="precio" onClose={() => setDetail(null)} />}
  </>;
  if (view !== "list") return <><BoxCamera {...{ ready, error, shots, cards, mine, kindOf, busy }} scanner={scanner} shot={view === "shot" ? shot! : null} lang={prefs.language} onShot={(b, before) => void add(b, before)} onOpen={setOpen} onDrop={drop} onShow={(id) => { setCurrent(id); window.location.hash = `${HERE}-foto`; }} />{panels}</>;

  const sorted = (f: (c: BoxCard) => boolean) => cards.filter(f).sort((a, b) => (priceRange(b)?.from ?? -1) - (priceRange(a)?.from ?? -1)), has = (c: BoxCard) => { const s = known(c); return s ? owned(s.kind, strict) : null; };
  const missing = sorted((c) => has(c) === false), have = sorted((c) => has(c) === true), unknown = cards.filter((c) => has(c) === null), cost = totalOf(missing), total = missing.length + have.length;
  return (
    <div className="box flex max-w-3xl flex-col gap-6">
      <div className="flex items-center justify-between gap-4"><h1>Caja</h1>
        <span className="flex items-center gap-2">{cards.length + shots.length > 0 && <Button variant="ghost" className="px-3" onClick={clear}>Vaciar</Button>}<Button variant="outline" className="px-3" onClick={() => window.location.replace(HERE)}><Camera size={18} strokeWidth={1.75} />Otra foto</Button></span></div>
      {error && <Notice>{error}</Notice>}
      {total > 0 && <Metrics items={[
        { label: "Te faltan", value: num(missing.length), note: `de ${plural(total, "carta", "cartas")}` },
        { label: "Comprarlas", value: eurShort(cost.sum), note: cost.open ? "mínimo" : cost.blank ? `${num(cost.blank)} sin precio` : "en total" },
        { label: "Ya las tienes", value: num(have.length), note: plural(shots.length, "foto", "fotos") }
      ]} />}
      {total > 0 && <Segmented label="Qué cuenta como que la tienes" value={strict ? "misma" : "todas"} onValue={(v) => { setStrict(v === "misma"); localStorage.setItem(STRICT, v); }} options={[{ id: "todas", label: "En cualquier edición" }, { id: "misma", label: "Solo la misma" }]} />}
      <Group title="Te faltan" className="missing" list={missing} stand={known} onOpen={setOpen} />
      <Group title="Sin reconocer" className="unknown" list={unknown} stand={known} onOpen={setOpen} note={busy || !unknown.some((c) => c.state === "none" || c.state === "ask") ? undefined : "Tócalas para buscarlas por su nombre, o hazles otra foto más de cerca."} />
      <Group title="Ya las tienes" className="have" list={have} stand={known} onOpen={setOpen} />
      {!cards.length && <Empty icon={<PackageOpen size={32} strokeWidth={1.5} />} title="La caja está vacía" text="Haz fotos a las cartas y aquí verás cuáles te faltan y cuánto cuestan."><Button onClick={() => window.location.replace(HERE)}>Hacer una foto</Button></Empty>}
      {total > 0 && <p className="text-xs text-muted-foreground">Precio de referencia en Cardmarket{sync?.prices_day ? ` del ${shortDate(sync.prices_day)}` : ""}, de una copia normal. No distingue idioma ni estado. Nada de esto cambia tu colección.</p>}
      {panels}
    </div>
  );
}

/** «desde» cuando puede ser más de una versión con precios distintos. */
function priceText(c: BoxCard): string {
  const p = priceRange(c);
  return !p ? "Sin precio" : p.to > p.from ? `desde ${eurShort(p.from)}` : eurShort(p.from);
}
const nameOf = (c: BoxCard, lang: string) => (c.card ? displayName(c.card, lang) : c.state === "pick" ? displayName(c.options[0], lang) : c.state === "wait" ? "Sin conexión" : c.state === "ask" ? "¿Cuál es?" : "No se reconoce");
type Stand = (c: BoxCard) => ReturnType<typeof standing> | null;

/** Verde, la tiene; rojo, le falta. Siempre los mismos, sea cual sea el tema: van encima de una foto. */
const COLOR = { mine: "#22c55e", missing: "#ff3b4e" };
/** Marco de cada carta, con un filo oscuro debajo para que se vea sobre cualquier fondo. «dim»: las que ya tiene se oscurecen, para que salten a la vista las que le faltan. */
function Outlines({ w, h, marks, dim = false }: { w: number; h: number; marks: { quad: Quad; kind: Kind }[]; dim?: boolean }) {
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="marks pointer-events-none absolute inset-0 size-full" aria-hidden="true">{marks.map((m, i) => {
      const points = m.quad.map((p) => p.map((v) => v.toFixed(0)).join()).join(" ");
      return <g key={i} fill="none" strokeLinejoin="round">
        <polygon points={points} fill={dim && m.kind === "mine" ? "rgb(0 0 0 / .42)" : undefined} stroke="black" strokeOpacity=".55" strokeWidth={m.kind === "missing" ? 8 : m.kind ? 5 : 4} vectorEffect="non-scaling-stroke" />
        <polygon points={points} data-kind={m.kind ?? "unknown"} stroke={m.kind ? COLOR[m.kind] : "white"} strokeWidth={m.kind === "missing" ? 5 : m.kind ? 3 : 2} strokeDasharray={m.kind ? undefined : "7 6"} vectorEffect="non-scaling-stroke" />
      </g>;
    })}</svg>
  );
}

/** La foto con cada carta enmarcada. Tocar una carta la abre. En las que salen pequeñas solo cabe el marco. */
function ShotView({ shot, cards, kindOf, mine, lang, onOpen }: { shot: Shot; cards: BoxCard[]; kindOf: (m: Mark) => Kind; mine: Mine; lang: string; onOpen: (id: string) => void }) {
  const marks = shot.marks.map((m) => ({ ...m, kind: kindOf(m), card: cards.find((c) => c.id === m.id) })), pct = (v: number, all: number) => `${(v / all) * 100}%`;
  return (
    <figure className="shot relative" style={{ aspectRatio: `${shot.w} / ${shot.h}`, width: `min(100cqw, calc(100cqh * ${shot.w / shot.h}))` }}>
      <img src={shot.url} alt="Tu foto" className="size-full object-contain" />
      <Outlines w={shot.w} h={shot.h} marks={marks} dim />
      {marks.map((m) => {
        if (!m.seen) return null;
        const xs = m.quad.map((p) => p[0]), ys = m.quad.map((p) => p[1]), x = Math.max(0, Math.min(...xs)), y = Math.max(0, Math.min(...ys)), w = Math.min(shot.w, Math.max(...xs)) - x, h = Math.min(shot.h, Math.max(...ys)) - y, c = m.card, other = !!c && (c.state === "sure" || c.state === "pick") && standing(c, mine).kind === "other";
        const price = m.kind === "missing" && c && c.state !== "wait" ? priceRange(c) : undefined, from = !!price && price.to > price.from, doubt = c?.state === "wait" ? "Sin conexión" : c ? "¿Cuál es?" : null;
        const said = m.kind === "missing" ? `te falta${price === undefined ? "" : `, ${priceText(c!)}`}` : m.kind === "mine" ? (other ? "la tienes en otra edición" : "la tienes") : (doubt ?? "mirando").toLowerCase();
        return (
          <button key={m.at} type="button" disabled={!c} onClick={() => onOpen(c!.id)} aria-label={`${c ? nameOf(c, lang) : "Carta"}: ${said}`} style={{ left: pct(x, shot.w), top: pct(y, shot.h), width: pct(w, shot.w), height: pct(h, shot.h) }} className="@container absolute grid place-items-end justify-center rounded-md p-1 -outline-offset-2 transition-colors hover:bg-white/10 active:bg-white/20">
            {m.kind === "mine" && <span className="absolute top-1 right-1 grid aspect-square w-[clamp(0.875rem,30cqw,1.5rem)] place-items-center rounded-full text-black shadow-md" style={{ background: COLOR.mine }}><Check strokeWidth={3} className="size-2/3" /></span>}
            {price !== undefined && <span className={TAG} style={{ background: COLOR.missing, color: "black" }}>{price ? <>{from && <span className="hidden @[5.5rem]:inline">desde </span>}{eurShort(price.from)}</> : <><span className="hidden @[5.5rem]:inline">Sin precio</span><span className="@[5.5rem]:hidden">– €</span></>}</span>}
            {m.kind === "mine" && other && <span className={cn(TAG, "hidden bg-black/80 text-white @[6rem]:block")}>Otra edición</span>}
            {!m.kind && doubt && <span className={cn(TAG, "bg-black/80 text-white")}><span className="hidden @[5rem]:inline">{doubt}</span><span className="@[5rem]:hidden">?</span></span>}
          </button>
        );
      })}
    </figure>
  );
}
const TAG = "tag max-w-full overflow-hidden rounded px-1 text-[0.6875rem] leading-4 font-semibold whitespace-nowrap shadow-md @max-[2.75rem]:hidden @[5rem]:rounded-md @[5rem]:px-1.5 @[5rem]:py-0.5 @[5rem]:text-xs";
/** Cuántas le faltan y cuántas tiene, con su color. */
function Count({ kind, n }: { kind: Kind; n: number }) {
  return <span className="flex items-center gap-2 text-sm font-semibold whitespace-nowrap"><i className="size-3 shrink-0 rounded-full" style={{ background: kind ? COLOR[kind] : "white" }} aria-hidden="true" />{kind === "missing" ? `Te ${n === 1 ? "falta" : "faltan"} ${num(n)}` : kind === "mine" ? `Tienes ${num(n)}` : `${num(n)} por elegir`}</span>;
}

/** Lo que tarda en volver a mirar el vídeo: con esto basta para seguir la mano y no calienta el móvil. */
const PAUSE = 90;
/** Lado largo de lo que se mira en directo. La foto lleva todo el detalle. */
const SIGHT = 1600;
/** Una carta que se está viendo en directo. */
interface Track extends Hint { /** Cuándo se miró por última vez. */ checked: number; /** Veces seguidas que no se ha vuelto a reconocer. */ doubts: number }
/** Cuánto se puede mover una carta entre un fotograma y el siguiente para darla por la misma, en tamaños de carta. */
const STILL = 0.25;
/** Cuántas se miran de cada vez. */
const AT_ONCE = 3;
/** Lo que se ve ahora mismo, en los puntos del fotograma que se ha mirado. */
interface Sight { w: number; h: number; tracks: Track[] }
const NOTHING_SEEN: Sight = { w: 3, h: 4, tracks: [] };

/** La cámara y la foto recién hecha van en el mismo sitio: se hace la foto, se ve el resultado y, tocando el mismo botón, se hace otra. */
function BoxCamera({ scanner, ready, error, shots, cards, mine, kindOf, busy, shot, lang, onShot, onOpen, onDrop, onShow }: {
  scanner: React.RefObject<Scanner | null>; ready: boolean; error: string | null; shots: Shot[]; cards: BoxCard[]; mine: Mine; kindOf: (m: Mark) => Kind; busy: boolean; shot: Shot | null; lang: string;
  onShot: (b: ImageBitmap, before?: Hint[]) => void; onOpen: (id: string) => void; onDrop: (s: Shot) => void; onShow: (id: string) => void;
}) {
  // Se pide la cámara en su formato completo: con nueve cartas hace falta todo el detalle posible.
  const { set, setSet } = useScans(), { video, live, problem, torch, light, focus } = useCamera(LONG, 2400), file = useRef<HTMLInputElement>(null), frames = useRef<Frames | null>(null), latest = useRef(NOTHING_SEEN), idle = useRef(false);
  // Con una foto a medias, primero la foto.
  idle.current = ready && !busy;
  const [size, setSize] = useState<[number, number]>([3, 4]), [waiting, setWaiting] = useState(false), [bad, setBad] = useState<string | null>(null), [choosing, setChoosing] = useState(false), [sight, setSight] = useState(NOTHING_SEEN);
  const filming = live && !shot && !choosing;
  // En directo: se señalan las cartas y se van pintando, antes incluso de hacer la foto.
  useEffect(() => {
    const v = video.current;
    if (!filming || !v) return;
    const f = new Frames(v, SIGHT), rest = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), show = (s: Sight) => { latest.current = s; setSight(s); };
    let on = true, turn = 0;
    frames.current = f;
    const run = async () => {
      while (on) {
        const frame = await f.take(), s = scanner.current;
        if (!frame || !on || !s) { frame?.close(); return; }
        if (!idle.current) { frame.close(); await rest(120); continue; }
        const { width: w, height: h } = frame, old = latest.current.tracks, { found, photo, of } = await s.find(frame);
        photo.close();
        const tracks: Track[] = found.map(({ quad }) => { const same = old.find((t) => overlap(t.quad, quad, STILL)); return { quad, arts: same?.arts ?? [], checked: same?.checked ?? 0, doubts: same?.doubts ?? 0 }; });
        // De cada vez se miran unas pocas: primero las que no se saben y luego las que llevan más tiempo sin mirar, por si al mover el móvil ahora hay otra en ese sitio.
        const ask = tracks.sort((a, b) => Number(firm(a.arts)) - Number(firm(b.arts)) || a.checked - b.checked).slice(0, AT_ONCE);
        if (on && ask.length) {
          const cards = await s.read(of, ask.map((t) => t.quad), false);
          // Una que ya se sabía no se olvida porque ahora se vea peor, si sigue pareciéndose a la misma. Si no, es que ahora hay otra.
          ask.forEach((t, i) => { const now = cards[i].real > 0.5 ? cards[i].arts : []; t.checked = ++turn; if (firm(now) || !firm(t.arts) || !alike(now, t.arts) || ++t.doubts > 2) { t.arts = now; t.doubts = 0; } });
        }
        if (!on) return;
        show({ w, h, tracks });
        await rest(PAUSE);
      }
    };
    run().catch(() => undefined);
    return () => { on = false; f.stop(); frames.current = null; show(NOTHING_SEEN); };
  }, [filming, video, scanner]);
  const press = async () => {
    if (shot) return window.history.back();
    setWaiting(true);
    const photo = await frames.current?.shoot(), { w, h, tracks } = latest.current;
    setWaiting(false);
    if (photo) onShot(photo, tracks.map((t) => ({ arts: t.arts, quad: t.quad.map(([x, y]) => [(x * photo.width) / w, (y * photo.height) / h]) as Quad })));
  };
  const choose = async (f: File | undefined) => {
    if (!f) return;
    setWaiting(true); setBad(null);
    try { onShot(await openPhoto(f, LONG)); } catch { setBad("Ese archivo no se puede abrir como foto."); } finally { setWaiting(false); }
  };
  function aim(e: React.PointerEvent<HTMLDivElement>) { const r = e.currentTarget.getBoundingClientRect(); if (filming) void focus((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); }
  const [w, h] = size, tally = (l: Mark[]) => { const k = l.map(kindOf); return { missing: k.filter((x) => x === "missing").length, mine: k.filter((x) => x === "mine").length, unknown: l.filter((m, i) => k[i] === null && m.seen).length }; };
  const marks = sight.tracks.map(({ quad, arts }) => ({ quad, kind: kindOf({ at: 0, quad, id: null, seen: sightOf(arts) }) })), sofar = { missing: marks.filter((m) => m.kind === "missing").length, mine: marks.filter((m) => m.kind === "mine").length };
  const t = shot && tally(shot.marks), far = !!shot && !shot.busy && shot.marks.length > 2 && shot.marks.map((m) => sizeOf(m.quad)[0]).sort((a, b) => a - b)[shot.marks.length >> 1] < Math.min(shot.w, shot.h) * 0.11, all = cards.filter((c) => c.state === "sure" || c.state === "pick").length, cost = shot && totalOf([...new Set(shot.marks.filter((m) => kindOf(m) === "missing").map((m) => m.id))].flatMap((id) => cards.find((c) => c.id === id && c.state !== "wait") ?? []));
  return (
    <div className={cn("box-camera fixed inset-0 z-[35] overflow-hidden bg-black text-white md:static md:h-[min(46rem,calc(100dvh-4rem))] md:w-full md:max-w-2xl md:rounded-xl md:border", LYING)}>
      <div className="relative flex size-full flex-col pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] lying:flex-row lying:items-center lying:gap-2 lying:py-0 lying:pr-[max(0.5rem,env(safe-area-inset-right))] lying:pl-[env(safe-area-inset-left)]">
        <div className="relative h-11 shrink-0 lying:absolute lying:inset-x-0 lying:top-2 lying:z-10 lying:mr-72 [&>div]:!top-0"><TopBar set={set} onChoose={shot ? undefined : () => setChoosing(true)} torch={shot ? null : torch} onTorch={() => void light()} closeLabel="Volver al escáner" onClose={() => { window.location.hash = "#/escanear"; }} /></div>
        <div className="relative my-3 grid min-h-0 flex-1 place-items-center [container-type:size] lying:my-0 lying:h-full">
          <div className={cn("relative", shot && "hidden")} style={{ aspectRatio: `${w} / ${h}`, width: `min(100cqw, calc(100cqh * ${w / h}))` }} onPointerUp={aim}>
            <video ref={video} playsInline muted onLoadedMetadata={(ev) => setSize([ev.currentTarget.videoWidth || 3, ev.currentTarget.videoHeight || 4])} onResize={(ev) => setSize([ev.currentTarget.videoWidth || 3, ev.currentTarget.videoHeight || 4])} className={cn("size-full object-contain", !live && "invisible")} />
            {filming && <Outlines w={sight.w} h={sight.h} marks={marks} />}
          </div>
          {shot && <ShotView {...{ shot, cards, kindOf, mine, lang, onOpen }} />}
        </div>
        {problem && !shot && <Problem text={problem} />}
        <div className="mx-auto flex w-full max-w-md shrink-0 flex-col gap-3 px-4 lying:w-72 lying:px-2">
          {shots.length > 0 && <ul className="strip flex h-14 gap-2 overflow-x-auto py-0.5 [scrollbar-width:none]" aria-label="Tus fotos">{shots.map((s, i) => {
            const { missing: n, unknown } = tally(s.marks), here = s.id === shot?.id;
            return <li key={s.id} className="shrink-0"><button type="button" aria-label={`Foto ${i + 1}: ${s.busy ? "mirando" : !s.marks.length ? "sin cartas" : n ? `te ${n === 1 ? "falta" : "faltan"} ${num(n)}` : "no te falta ninguna"}${!s.busy && unknown ? `, ${num(unknown)} por elegir` : ""}`} aria-current={here || undefined} onClick={() => onShow(s.id)} className={cn("relative block h-full w-11 overflow-hidden rounded-md border-2 transition-colors", here ? "border-white" : "border-white/25")}>
              <img src={s.url} alt="" className="size-full object-cover" /><span className="absolute inset-0 grid place-items-center bg-black/45 text-sm font-semibold" style={!s.busy && n ? { color: "#ffb3ba" } : undefined}>{s.busy ? <LoaderCircle size={18} strokeWidth={2} className="animate-spin" /> : !s.marks.length ? "–" : n ? num(n) : <Check size={18} strokeWidth={2.5} style={{ color: COLOR.mine }} />}</span>{!s.busy && unknown > 0 && <i className="absolute top-1 right-1 size-2 rounded-full bg-white ring-1 ring-black/60" aria-hidden="true" />}</button></li>;
          })}</ul>}
          <div role="status" aria-live="polite" className="grid min-h-10 place-items-center">
            {error || bad ? <p className="text-center text-sm">{error ?? bad}</p>
              : shot ? (shot.busy && !t!.missing && !t!.mine ? <Working>{shot.marks.length ? `Mirando ${plural(shot.marks.length, "carta", "cartas")}` : "Buscando las cartas"}</Working>
                : !shot.marks.length ? <p className="text-center text-sm">No se ve ninguna carta. Acércate un poco y haz otra foto.</p>
                : <div className="tally flex flex-wrap items-center justify-center gap-x-4 gap-y-1"><Count kind="missing" n={t!.missing} /><Count kind="mine" n={t!.mine} />{!shot.busy && t!.unknown > 0 && <Count kind={null} n={t!.unknown} />}{cost!.sum > 0 && <span className="text-sm text-white/80">{cost!.open ? "desde " : ""}{eurShort(cost!.sum)}</span>}{far && <p className="w-full text-center text-xs text-white/80">Salen pequeñas. Más de cerca se reconocen mejor.</p>}</div>)
              : !ready ? <Working>Preparando el escáner</Working>
              : problem ? null
              : marks.length ? <div className="tally flex items-center gap-4">{sofar.missing + sofar.mine > 0 ? <><Count kind="missing" n={sofar.missing} /><Count kind="mine" n={sofar.mine} /></> : <p className="text-sm">{plural(marks.length, "carta a la vista", "cartas a la vista")}</p>}</div>
              : <p className="text-center text-sm">Apunta a las cartas y haz la foto. Da igual cuántas y cómo estén puestas.</p>}
          </div>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            {shot ? <Round aria-label="Quitar esta foto" onClick={() => onDrop(shot)}><Trash2 size={20} strokeWidth={1.75} /></Round> : <Round aria-label="Elegir una foto" disabled={waiting} onClick={() => file.current?.click()}><Images size={20} strokeWidth={1.75} /></Round>}
            <button type="button" aria-label={shot ? "Otra foto" : "Hacer la foto"} disabled={!shot && (waiting || !live)} onClick={() => void press()} className="shutter size-18 rounded-full border-4 border-white bg-white/25 p-1 transition-[scale,opacity] active:scale-95 disabled:opacity-40"><span className="grid size-full place-items-center rounded-full bg-white text-black">{shot && <Camera size={26} strokeWidth={1.75} />}</span></button>
            {cards.length > 0 ? <a href={`${HERE}-lista`} className={cn("flex h-11 items-center gap-2 justify-self-end rounded-full px-4 text-sm font-semibold", dark)}><List size={18} strokeWidth={1.75} />Lista{all > 0 && <span className="tabular-nums">{num(all)}</span>}</a> : <span />}
          </div>
          <input ref={file} type="file" accept="image/*" hidden onChange={(ev) => { void choose(ev.target.files?.[0]); ev.target.value = ""; }} />
        </div>
      </div>
      {choosing && <SetPicker value={set} onValue={(v) => { setSet(v); setChoosing(false); }} onClose={() => setChoosing(false)} />}
    </div>
  );
}

function Group({ title, className, list, stand, onOpen, note }: { title: string; className: string; list: BoxCard[]; stand: Stand; onOpen: (id: string) => void; note?: string }) {
  const { prefs, setMap } = useStore();
  if (!list.length) return null;
  return (
    <section className={cn("box-group flex flex-col gap-2", className)}>
      <h2 className="section">{title} <span className="text-muted-foreground">{num(list.length)}</span></h2>
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
      <ul>{list.map((c) => {
        const s = stand(c), foil = !c.card || priceRange(c) === null ? null : c.card.eur === null ? "solo en foil" : c.card.eur_foil !== null ? `foil ${eur(c.card.eur_foil)}` : null;
        const where = c.card ? `${setMap.get(c.card.set_code)?.name ?? c.card.set_code.toUpperCase()}, ${c.card.collector_number}` : c.state === "pick" ? `${plural(c.options.length, "versión posible", "versiones posibles")}` : c.state === "wait" ? "Se sabrá cuál es cuando vuelva internet" : c.state === "ask" ? `Se parece a ${plural(c.options.length, "carta", "cartas")}. Toca para elegir` : "Toca para buscarla por su nombre";
        const mine = s?.kind === "have" ? `Tienes ${num(s.copies)}` : s?.kind === "other" ? `Tienes ${num(s.copies)} de otra edición` : null, twice = c.times > 1 ? `Sale ${num(c.times)} veces` : null;
        return (
          <li key={c.id} className="border-b last:border-0"><button type="button" onClick={() => onOpen(c.id)} className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-md px-2 py-3 text-left transition-colors hover:bg-muted/60 active:bg-muted">
            {c.photo ? <img src={c.photo} alt="" className="aspect-[63/88] w-12 shrink-0 rounded-[4.75%/3.4%] object-cover" /> : <span className="aspect-[63/88] w-12 shrink-0 rounded-[4.75%/3.4%] bg-muted" />}
            <span className="min-w-0 flex-1"><span className="line-clamp-2 text-sm font-medium">{nameOf(c, prefs.language)}</span><span className="block text-xs text-muted-foreground">{where}</span>{(mine || twice) && <span className="block text-xs text-foreground">{[mine, twice].filter(Boolean).join(". ")}</span>}</span>
            {s ? <span className="flex shrink-0 flex-col items-end"><b className={cn("text-sm font-semibold", s.kind === "missing" && "text-primary")}>{priceText(c)}</b>{foil && <span className="text-xs text-muted-foreground">{foil}</span>}</span>
              : <span className="shrink-0 text-muted-foreground" aria-hidden="true">{c.state === "wait" ? <WifiOff size={20} strokeWidth={1.75} /> : <CircleHelp size={20} strokeWidth={1.75} />}</span>}
          </button></li>
        );
      })}</ul>
    </section>
  );
}

/** Elegir la versión, buscar la carta por su nombre, abrir su ficha o quitarla de la caja. */
function BoxPanel({ item, onClose, onPick, onRemove, onDetail }: { item: BoxCard; onClose: () => void; onPick: (c: Card) => void; onRemove: () => void; onDetail: (c: Card) => void }) {
  const { byCard, prefs, setMap } = useStore(), [search, setSearch] = useState(!item.options.length && item.state !== "wait"), [q, setQ] = useState(""), [found, setFound] = useState<Card[] | null>(null), [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) { setFound(null); return; }
    const stop = new AbortController(), t = setTimeout(() => searchCards(text, stop.signal).then((c) => { setFound(c); setError(null); }).catch((e) => { if (!stop.signal.aborted) setError(errorText(e)); }), 300);
    return () => { stop.abort(); clearTimeout(t); };
  }, [q]);
  const list = search ? (found ?? []).slice(0, 60) : item.options.slice(0, 60), mixed = search || item.state === "ask" || new Set(list.map((c) => c.oracle_id)).size > 1;
  return (
    <Panel title={nameOf(item, prefs.language)} named description={search ? "Búscala por su nombre y elige la edición." : item.state === "sure" ? "Si no es esta versión, elige otra." : mixed ? (list.length > 1 ? "¿Es alguna de estas?" : "¿Es esta?") : "¿De qué edición es? Mira el símbolo o el número de abajo."} onClose={onClose}
      footer={<><Button variant="outline" className="flex-1" onClick={onRemove}>Quitar de la caja</Button>{item.card && <Button className="flex-1" onClick={() => onDetail(item.card!)}>Ver la ficha</Button>}</>}>
      <div className="flex min-h-[40dvh] flex-col gap-4">
        {item.photo && <img src={item.photo} alt="La carta en tu foto" className="mx-auto aspect-[63/88] w-24 rounded-[4.75%/3.4%] object-cover" />}
        {search && <div className="flex"><SearchInput label="Nombre de la carta" value={q} onValue={setQ} /></div>}
        {error && <Notice>{error}</Notice>}
        {search && found?.length === 0 && <p className="text-sm text-muted-foreground">No hay ninguna carta con ese nombre.</p>}
        {item.state === "wait" && !search && <p className="text-sm text-muted-foreground">Se sabrá cuál es cuando vuelva internet.</p>}
        {list.length > 0 && <div role="radiogroup" aria-label="Versiones" className="flex flex-col gap-2">{list.map((c) => {
          const s = setMap.get(c.set_code), n = copiesOf(byCard.get(c.id)), on = item.card?.id === c.id;
          return (
            <button key={c.id} type="button" role="radio" aria-checked={on} onClick={() => { onPick(c); setSearch(false); }} className={cn("flex min-h-16 w-full items-center gap-3 rounded-lg border px-4 py-3 text-left transition-colors hover:bg-muted/60 active:bg-muted", on ? "border-primary" : "border-border")}>
              {mixed && <CardImage card={c} lang={prefs.language} size="small" className="w-11 shrink-0" />}
              <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{mixed ? displayName(c, prefs.language) : s?.name ?? c.set_code.toUpperCase()}</span>
                <span className="block text-xs text-muted-foreground">{[mixed ? s?.name ?? c.set_code.toUpperCase() : null, c.collector_number, s?.released_at?.slice(0, 4)].filter(Boolean).join(", ")}{n > 0 && <span className="text-foreground">. Tienes {num(n)}</span>}</span></span>
              <b className="shrink-0 text-sm font-semibold">{eur(c.eur ?? c.eur_min)}</b>
              <span className={cn("grid size-5 shrink-0 place-items-center rounded-full border", on ? "border-primary" : "border-input")} aria-hidden="true">{on && <i className="size-2.5 rounded-full bg-primary" />}</span></button>
          );
        })}</div>}
        {search ? item.options.length > 0 && <Button variant="outline" onClick={() => setSearch(false)}>Volver a las propuestas</Button> : item.state !== "wait" && <Button variant="outline" onClick={() => setSearch(true)}><Search size={18} strokeWidth={1.75} />No es ninguna, buscar por nombre</Button>}
      </div>
    </Panel>
  );
}
