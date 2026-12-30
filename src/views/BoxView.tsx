import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Check, CircleHelp, Images, PackageOpen, Search, WifiOff } from "lucide-react";
import { errorText, searchCards, type Card } from "../lib/api";
import { copiesOf, displayName, eur, eurShort, num, plural, shortDate } from "../lib/cards";
import { cn } from "../lib/cn";
import { FILL, overlap, priceRange, sizeOf, standing, totalOf, type Standing } from "../lib/scan/box";
import { again, lanesHere, readBox, versionsOf, type BoxCard } from "../lib/scan/boxReader";
import { openPhoto, useCamera } from "../lib/scan/camera";
import { Frames } from "../lib/scan/frames";
import type { Quad } from "../lib/scan/geometry";
import type { Manifest } from "../lib/scan/pack";
import { Scanner, forgetCards } from "../lib/scan/scanner";
import { session, useScans, type Shot } from "../lib/scan/list";
import { useStore } from "../lib/store";
import { CardImage } from "../components/CardList";
import { CardPanel } from "../components/CardPanel";
import { Metrics } from "../components/Metrics";
import { Problem, Round, SetPicker, TopBar, Working } from "../components/ScanParts";
import { Button } from "../components/ui/button";
import { Empty, Notice, Progress, RowsSkeleton } from "../components/ui/display";
import { SearchInput } from "../components/ui/fields";
import { Panel } from "../components/ui/panel";

/** Con más puntos, el móvil tarda en mover la foto y no se lee mejor. */
const LONG = 4096;
type Step = { kind: "finding" } | { kind: "reading"; done: number; all: number } | null;
export function BoxView({ manifest }: { manifest: Manifest }) {
  const { byCard, items, setMap, sync, prefs } = useStore(), { set } = useScans();
  const [cards, setCards] = useState(session.box.cards), [shot, setShot] = useState(session.box.shot), [step, setStep] = useState<Step>(null), [camera, setCamera] = useState(!session.box.cards.length);
  const [ready, setReady] = useState(false), [error, setError] = useState<string | null>(null), [open, setOpen] = useState<string | null>(null), [detail, setDetail] = useState<Card | null>(null);
  /** Las cartas salen pequeñas en la foto: se reconocen peor. */
  const [far, setFar] = useState(false);
  const scanner = useRef<Scanner | null>(null), run = useRef(0), now = useRef(cards);
  const put = (l: BoxCard[]) => { now.current = l; setCards(l); };
  useEffect(() => { if (!step) session.box = { cards, shot }; }, [cards, shot, step]);
  useEffect(() => {
    const s = new Scanner(lanesHere());
    scanner.current = s;
    s.load(manifest).then(() => setReady(true)).catch((e) => setError(errorText(e)));
    return () => { run.current++; s.close(); scanner.current = null; forgetCards(); };
  }, [manifest]);

  async function read(photo: ImageBitmap) {
    const mine = ++run.current, w = photo.width, h = photo.height, k = Math.min(1, 1400 / Math.max(w, h)), c = Object.assign(document.createElement("canvas"), { width: Math.round(w * k), height: Math.round(h * k) });
    c.getContext("2d")!.drawImage(photo, 0, 0, c.width, c.height);
    const url = URL.createObjectURL(await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("No se ha podido guardar la foto."))), "image/jpeg", 0.85)));
    if (shot) URL.revokeObjectURL(shot.url);
    session.box = { cards: now.current, shot: null };
    setError(null); setFar(false); setCamera(false); setStep({ kind: "finding" }); setShot({ url, w, h, marks: [] });
    // Las que no se reconocieron antes se vuelven a intentar con esta foto.
    put(now.current.filter((x) => x.state !== "none" && x.state !== "ask"));
    window.scrollTo(0, 0);
    // Tras un fallo puede llegar todavía alguna respuesta suelta: ya no cuenta.
    let over = false;
    try {
      const n = await readBox(scanner.current!, photo, setMap, set, {
        found: (l) => { setFar(l.length > 2 && small(l, w, h)); setShot((s) => s && { ...s, marks: l.map((quad, at) => ({ quad, id: null, at })) }); },
        read: (done, all, r) => {
          setStep({ kind: "reading", done, all });
          if (!r) return;
          const l = now.current, same = l.find((x) => (r.card.card ? x.card?.id === r.card.card.id : r.card.state === "pick" && x.state === "pick" && x.art === r.card.art)), id = same?.id ?? crypto.randomUUID();
          put(same ? l.map((x) => (x === same ? { ...x, times: x.times + 1 } : x)) : [...l, { ...r.card, id, times: 1 }]);
          // Las esquinas pueden haberse afinado: la marca nueva sustituye a la que había en ese sitio.
          setShot((s) => s && { ...s, marks: [...s.marks.filter((m) => m.id || !overlap(m.quad, r.quad, 0.5)), { quad: r.quad, id, at: r.at }] });
        }
      }, () => over || run.current !== mine);
      if (run.current !== mine) return;
      // Los trozos que al final no eran una carta no se dejan marcados.
      setShot((s) => s && { ...s, marks: s.marks.filter((m) => m.id).sort((a, b) => a.at - b.at) });
      if (!n) setError("No se ve ninguna carta entera. Llena la rejilla con las cartas, con luz y sin reflejos.");
    } catch (e) { if (run.current === mine) setError(errorText(e)); }
    finally { over = true; photo.close(); if (run.current === mine) setStep(null); }
  }

  // Lo que se vio sin conexión se consulta en cuanto vuelve.
  const waiting = cards.filter((c) => c.state === "wait").map((c) => c.id).join();
  useEffect(() => {
    if (!waiting || step) return;
    const go = async () => {
      for (const c of cards.filter((x) => x.state === "wait")) {
        try {
          const known = await again(c, setMap.keys(), set);
          put(now.current.map((x) => (x.id === c.id ? { ...x, ...known } : x)));
        } catch { return; }
      }
    };
    void go();
    window.addEventListener("online", go);
    return () => window.removeEventListener("online", go);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, step]);

  const byOracle = useMemo(() => { const m = new Map<string, number>(); for (const i of items) if (i.card.oracle_id) m.set(i.card.oracle_id, (m.get(i.card.oracle_id) ?? 0) + i.quantity); return m; }, [items]);
  const stand = (c: BoxCard) => (c.state === "sure" || c.state === "pick" ? standing(c, (id) => copiesOf(byCard.get(id)), (o) => byOracle.get(o) ?? 0) : null);
  const group = (k: Standing) => cards.filter((c) => stand(c)?.kind === k).sort((a, b) => (priceRange(b)?.from ?? -1) - (priceRange(a)?.from ?? -1));
  const missing = group("missing"), other = group("other"), have = group("have"), unknown = cards.filter((c) => !stand(c)), cost = totalOf(missing), otherCost = totalOf(other), known = cards.length - unknown.length;
  const picked = cards.find((c) => c.id === open);
  /** De varias cartas parecidas, primero se dice cuál es; si esa ilustración sale en varias ediciones, falta decir la edición. */
  async function choose(c: BoxCard, card: Card) {
    const change = (p: Partial<BoxCard>) => put(now.current.map((x) => (x.id === c.id ? { ...x, ...p } : x)));
    const versions = c.state === "ask" && c.options.some((o) => o.id === card.id) ? await versionsOf(c.seen, card) : [];
    if (versions.length > 1) change({ state: "pick", card: null, options: versions, art: c.seen.arts.find((a) => a.ids.includes(card.id))?.ids[0] ?? c.art });
    else change({ state: "sure", card, options: c.options.some((o) => o.id === card.id) && c.state !== "ask" ? c.options : [card] });
  }
  const clear = () => { run.current++; if (shot) URL.revokeObjectURL(shot.url); put([]); setShot(null); setError(null); setCamera(true); };

  if (camera) return <BoxCamera ready={ready} error={error} count={cards.length} onShot={(b) => void read(b)} onList={() => setCamera(false)} />;
  return (
    <div className="box flex max-w-3xl flex-col gap-6">
      <div className="flex items-center justify-between gap-4"><h1>Caja</h1>
        <span className="flex items-center gap-2">{cards.length > 0 && !step && <Button variant="ghost" className="px-3" onClick={clear}>Vaciar</Button>}<Button variant="outline" className="px-3" disabled={!!step} onClick={() => setCamera(true)}><Camera size={18} strokeWidth={1.75} />Otra foto</Button></span></div>
      {step && <div className="flex flex-col gap-2"><p role="status" className="text-sm text-muted-foreground">{step.kind === "finding" ? "Buscando las cartas" : `Reconociendo ${num(Math.min(step.done + 1, step.all))} de ${num(step.all)}`}</p><Progress label="Progreso" pct={step.kind === "finding" ? 4 + Math.min(9, shot?.marks.length ?? 0) * 4 : 40 + (step.done / step.all) * 60} /></div>}
      {error && <Notice>{error}</Notice>}
      {far && !step && <Notice good>Las cartas salen pequeñas. Acércate hasta que llenen la rejilla y se reconocerán mejor.</Notice>}
      {known > 0 && <Metrics items={[
        { label: "Te faltan", value: num(missing.length), note: `de ${plural(known, "carta", "cartas")}` },
        { label: "Comprarlas", value: eurShort(cost.sum), note: cost.open ? "mínimo" : cost.blank ? `${num(cost.blank)} sin precio` : "en total" },
        { label: "Otra edición", value: num(other.length), note: other.length ? eurShort(otherCost.sum) : "ninguna" }
      ]} />}
      {shot && <ShotView shot={shot} cards={cards} stand={stand} busy={!!step} lang={prefs.language} onOpen={setOpen} />}
      {step && !cards.length && <RowsSkeleton rows={3} />}
      <Group title="Te faltan" className="missing" list={missing} stand={stand} onOpen={setOpen} />
      <Group title="Las tienes en otra edición" className="other" list={other} stand={stand} onOpen={setOpen} />
      <Group title="Ya las tienes" className="have" list={have} stand={stand} onOpen={setOpen} />
      <Group title="Sin reconocer" className="unknown" list={unknown} stand={stand} onOpen={setOpen} note={step || !unknown.some((c) => c.state === "none" || c.state === "ask") ? undefined : "Tócalas para buscarlas por su nombre, o haz otra foto más cerca. Las que ya están no se repiten."} />
      {!cards.length && !step && !shot && <Empty icon={<PackageOpen size={32} strokeWidth={1.5} />} title="La caja está vacía" text="Haz una foto a varias cartas y aquí verás cuáles te faltan y cuánto cuestan."><Button onClick={() => setCamera(true)}>Hacer la foto</Button></Empty>}
      {known > 0 && <p className="text-xs text-muted-foreground">Precio de referencia en Cardmarket{sync?.prices_day ? ` del ${shortDate(sync.prices_day)}` : ""}, de una copia normal. No distingue idioma ni estado. Nada de esto cambia tu colección.</p>}
      {picked && <BoxPanel key={picked.id} item={picked} onClose={() => setOpen(null)} onPick={(card) => void choose(picked, card)}
        onRemove={() => { put(now.current.filter((x) => x.id !== picked.id)); setShot((s) => s && { ...s, marks: s.marks.filter((m) => m.id !== picked.id) }); }} onDetail={(c) => { window.history.back(); setTimeout(() => setDetail(c), 400); }} />}
      {detail && <CardPanel card={detail} tab="precio" onClose={() => setDetail(null)} />}
    </div>
  );
}

/** ¿Ocupan bastante menos que las casillas de la rejilla? */
const small = (l: Quad[], w: number, h: number) => l.map((q) => sizeOf(q)[0]).sort((a, b) => a - b)[l.length >> 1] < Math.min(w / 189, h / 264) * 63 * FILL * 0.78;
/** «desde» cuando puede ser más de una versión con precios distintos. */
function priceText(c: BoxCard): string {
  const p = priceRange(c);
  return !p ? "Sin precio" : p.to > p.from ? `desde ${eurShort(p.from)}` : eurShort(p.from);
}
const nameOf = (c: BoxCard, lang: string) => (c.card ? displayName(c.card, lang) : c.state === "pick" ? displayName(c.options[0], lang) : c.state === "wait" ? "Sin conexión" : c.state === "ask" ? "¿Cuál es?" : "No se reconoce");
type Stand = (c: BoxCard) => { kind: Standing; copies: number } | null;

/** La foto con cada carta señalada: dorada y con su precio si falta, apagada si ya se tiene. */
function ShotView({ shot, cards, stand, busy, lang, onOpen }: { shot: Shot; cards: BoxCard[]; stand: Stand; busy: boolean; lang: string; onOpen: (id: string) => void }) {
  const line = (q: Quad) => q.map((p) => p.map((v) => v.toFixed(0)).join()).join(" ");
  const marks = shot.marks.map((m) => { const card = cards.find((c) => c.id === m.id), s = card && stand(card); return { ...m, card, kind: s?.kind ?? null }; });
  return (
    <figure className="shot relative mx-auto overflow-hidden rounded-xl bg-black" style={{ aspectRatio: `${shot.w} / ${shot.h}`, width: `min(100%, calc(70dvh * ${shot.w / shot.h}))` }}>
      <img src={shot.url} alt="Tu foto" className={cn("size-full object-contain", busy && "opacity-80")} />
      <svg viewBox={`0 0 ${shot.w} ${shot.h}`} className="absolute inset-0 size-full" aria-hidden="true">{marks.map((m, i) => (
        <polygon key={i} points={line(m.quad)} fill={m.kind === "have" ? "rgb(0 0 0 / .6)" : "none"} stroke={m.kind === "missing" ? "var(--primary)" : "white"} strokeOpacity={m.kind === "have" ? 0.5 : 1} strokeWidth={m.kind === "missing" ? 3 : 2} strokeDasharray={m.kind ? undefined : "8 6"} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      ))}</svg>
      {marks.map((m, i) => {
        if (!m.card) return null;
        const xs = m.quad.map((p) => p[0]), ys = m.quad.map((p) => p[1]), x = Math.max(0, Math.min(...xs)), y = Math.max(0, Math.min(...ys)), w = Math.min(shot.w, Math.max(...xs)) - x, h = Math.min(shot.h, Math.max(...ys)) - y, pct = (v: number, all: number) => `${(v / all) * 100}%`;
        const text = m.kind === "missing" || m.kind === "other" ? priceText(m.card) : m.kind === "have" ? "La tienes" : m.card.state === "wait" ? "Sin conexión" : "¿Cuál es?";
        return (
          <button key={i} type="button" onClick={() => onOpen(m.card!.id)} aria-label={`${nameOf(m.card, lang)}: ${m.kind === "missing" ? `te falta, ${text}` : m.kind === "other" ? `la tienes en otra edición, ${text}` : text.toLowerCase()}`} style={{ left: pct(x, shot.w), top: pct(y, shot.h), width: pct(w, shot.w), height: pct(h, shot.h) }} className="absolute flex items-end justify-center rounded-md p-1 -outline-offset-2 transition-colors hover:bg-white/10 active:bg-white/20">
            <span className={cn("tag flex max-w-full items-center gap-1 rounded-lg px-2 py-1 text-center text-xs leading-4 font-semibold", m.kind === "missing" ? "bg-primary text-primary-foreground" : "bg-black/80 text-white")}>{m.kind === "have" && <Check size={14} strokeWidth={2} className="shrink-0" />}<span className="min-w-0">{text}</span></span>
          </button>
        );
      })}
    </figure>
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
        const where = c.card ? `${setMap.get(c.card.set_code)?.name ?? c.card.set_code.toUpperCase()}, ${c.card.collector_number}` : c.state === "pick" ? `Sale en ${plural(c.options.length, "versión", "versiones")}. Toca para elegir` : c.state === "wait" ? "Se sabrá cuál es cuando vuelva internet" : c.state === "ask" ? `Se parece a ${plural(c.options.length, "carta", "cartas")}. Toca para elegir` : "Toca para buscarla por su nombre";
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
  const list = search ? (found ?? []).slice(0, 60) : item.options.slice(0, 60), mixed = search || new Set(list.map((c) => c.oracle_id)).size > 1;
  return (
    <Panel title={nameOf(item, prefs.language)} description={search ? "Búscala por su nombre y elige la edición." : item.state === "sure" ? "Si no es esta versión, elige otra." : mixed ? "¿Cuál de estas es?" : "¿De qué edición es? Mira el símbolo o el número de abajo."} onClose={onClose}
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

function BoxCamera({ ready, error, count, onShot, onList }: { ready: boolean; error: string | null; count: number; onShot: (b: ImageBitmap) => void; onList: () => void }) {
  // Se pide la cámara en su formato completo: con nueve cartas hace falta todo el detalle posible.
  const { set, setSet } = useScans(), { video, live, problem, torch, light } = useCamera(LONG, 3072), frames = useRef<Frames | null>(null), file = useRef<HTMLInputElement>(null);
  const [size, setSize] = useState<[number, number]>([3, 4]), [busy, setBusy] = useState(false), [bad, setBad] = useState<string | null>(null), [choosing, setChoosing] = useState(false);
  useEffect(() => {
    if (!live || !video.current) return;
    const f = new Frames(video.current);
    frames.current = f;
    return () => { f.stop(); frames.current = null; };
  }, [live, video]);
  const shoot = async () => { setBusy(true); const b = await frames.current?.take(); setBusy(false); if (b) onShot(b); };
  const choose = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try { onShot(await openPhoto(f, LONG)); } catch { setBad("Ese archivo no se puede abrir como foto."); setBusy(false); }
  };
  const [w, h] = size, e = Math.min(w / (3 * 63), h / (3 * 88)), cw = 63 * e, ch = 88 * e, x0 = (w - 3 * cw) / 2, y0 = (h - 3 * ch) / 2;
  return (
    <div className="box-camera fixed inset-0 z-[35] overflow-hidden bg-black text-white md:static md:h-[min(46rem,calc(100dvh-4rem))] md:w-full md:max-w-2xl md:rounded-xl md:border">
      <div className="relative size-full">
        <TopBar set={set} onChoose={() => setChoosing(true)} torch={torch} onTorch={() => void light()} closeLabel="Volver al escáner" onClose={() => { window.location.hash = "#/escanear"; }} />
        <div className="absolute inset-x-0 top-20 bottom-44 grid place-items-center [container-type:size]">
          <div className="relative" style={{ aspectRatio: `${w} / ${h}`, width: `min(100cqw, calc(100cqh * ${w / h}))` }}>
            <video ref={video} playsInline muted onLoadedMetadata={(ev) => setSize([ev.currentTarget.videoWidth || 3, ev.currentTarget.videoHeight || 4])} onResize={(ev) => setSize([ev.currentTarget.videoWidth || 3, ev.currentTarget.videoHeight || 4])} className={cn("size-full object-contain", !live && "invisible")} />
            {live && <svg viewBox={`0 0 ${w} ${h}`} className="box-guide pointer-events-none absolute inset-0 size-full" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <rect key={i} x={x0 + ((i % 3) + (1 - FILL) / 2) * cw} y={y0 + (Math.floor(i / 3) + (1 - FILL) / 2) * ch} width={cw * FILL} height={ch * FILL} rx={cw * 0.05} fill="none" stroke="white" strokeOpacity=".8" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />)}</svg>}
          </div>
        </div>
        {problem && <Problem text={problem} />}
        <div className="absolute inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] mx-auto flex max-w-md flex-col gap-4">
          <div role="status" aria-live="polite">{error || bad ? <p className="min-h-10 text-center text-sm">{error ?? bad}</p> : !ready ? <Working>Preparando el escáner</Working> : !problem && <p className="flex min-h-10 items-center justify-center text-center text-sm">Llena la rejilla con hasta 9 cartas y haz la foto.</p>}</div>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            <Round aria-label="Elegir una foto" disabled={busy || !ready} onClick={() => file.current?.click()}><Images size={20} strokeWidth={1.75} /></Round>
            <button type="button" aria-label="Hacer la foto" disabled={busy || !ready || !live} onClick={() => void shoot()} className="shutter size-18 rounded-full border-4 border-white bg-white/25 p-1 transition-[scale,opacity] active:scale-95 disabled:opacity-40"><span className="block size-full rounded-full bg-white" /></button>
            {count > 0 ? <button type="button" onClick={onList} className="flex h-11 items-center justify-self-end rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90">Ver {num(count)}</button> : <span />}
          </div>
          <input ref={file} type="file" accept="image/*" hidden onChange={(ev) => { void choose(ev.target.files?.[0]); ev.target.value = ""; }} />
        </div>
      </div>
      {choosing && <SetPicker value={set} onValue={(v) => { setSet(v); setChoosing(false); }} onClose={() => setChoosing(false)} />}
    </div>
  );
}
