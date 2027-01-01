import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Grid3x3, Images, Plus } from "lucide-react";
import { errorText, type Card } from "../lib/api";
import { num, plural } from "../lib/cards";
import { cn } from "../lib/cn";
import { openPhoto, toDataUrl, useCamera } from "../lib/scan/camera";
import { Frames } from "../lib/scan/frames";
import { Watcher, artOf, type Glance, type Step } from "../lib/scan/live";
import { NOTHING, guessFinish, keyOf, known as sureOf, languageOf, matches, mute, readPrinted, type Printed, type Verdict } from "../lib/scan/match";
import type { Quad } from "../lib/scan/geometry";
import type { Manifest } from "../lib/scan/pack";
import { Scanner, forgetCards, printsIts, resolve } from "../lib/scan/scanner";
import { session, useScans, type Entry, type Scan } from "../lib/scan/list";
import { useStore } from "../lib/store";
import { NumberedName } from "./Mana";
import { Button } from "./ui/button";
import { LYING, Message, Outline, Problem, Round, SetPicker, TopBar, Working, dark } from "./ScanParts";
import { scanText } from "./ScanPick";

const LONG = 2560;

/** Lo que se dice abajo: la última carta apuntada o un aviso. */
type Outcome = { kind: "scan"; id: string } | { kind: "message"; text: string } | null;
/** Lo que está pasando ahora mismo delante de la cámara. */
type Now = { kind: "idle" } | { kind: "looking" } | { kind: "edition" } | { kind: "tip"; text: string; search: boolean } | { kind: "same" };
const IDLE: Now = { kind: "idle" };
/** Una lectura de lo impreso en marcha: de qué carta es y, cuando acaba, lo que pone. */
interface Job { art: string; printed: Printed | null }
/** Fotogramas sin reconocerla antes de intentar leerla, de dar un consejo y de ofrecer buscarla a mano. */
const TRY = 4, TIP = 9, SEARCH = 22;
/** Tiempo sin ver ninguna carta antes de avisar: una carta muy desenfocada ni siquiera se distingue de la mesa. */
const BLIND = 6000;
/** Veces que se intenta leer en qué idioma está, y lo que se espera a cada una. */
const ASKS = 3, WAIT = 900;
/** El idioma de una ilustración, mientras se averigua. */
interface Voice { tries: number; said: "es" | "en" | null; now: Promise<unknown> | null }
/** Con la carta ya apuntada o sin nada delante no hace falta mirar tan seguido: gasta menos batería. */
const REST = 350;

function tipFor(q: Quad, w: number, h: number): string {
  const share = (Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) + Math.hypot(q[2][0] - q[3][0], q[2][1] - q[3][1])) / 2 / Math.min(w, h);
  if (share > 0.88) return "Aleja un poco el móvil: tan cerca, la cámara no enfoca.";
  if (share < 0.24) return "Acerca un poco el móvil a la carta.";
  return "No la veo bien. Toca la carta en la pantalla para enfocarla, y busca luz sin reflejos.";
}
/** Dónde se pide poner la carta: en el centro de la imagen y con aire alrededor. */
function guideOf(w: number, h: number): Quad {
  const a = Math.min(w, (h * 63) / 88) * 0.3, b = (a * 88) / 63;
  return [[w / 2 - a, h / 2 - b], [w / 2 + a, h / 2 - b], [w / 2 + a, h / 2 + b], [w / 2 - a, h / 2 + b]];
}

export function ScanCamera({ manifest }: { manifest: Manifest }) {
  const { setMap, prefs } = useStore(), { scans, add, update, set, setSet } = useScans();
  const { video, live, problem, setProblem, torch, light, focus } = useCamera(LONG, 1440), file = useRef<HTMLInputElement>(null), scanner = useRef<Scanner | null>(null), back = useRef(0);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false), [outcome, setOutcome] = useState<Outcome>(null), [choosing, setChoosing] = useState(false);
  /** Dónde está la carta en el vídeo, y qué se sabe de ella. */
  const [box, setBox] = useState<{ quad: Quad; w: number; h: number } | null>(null), [now, setNow] = useState<Now>(IDLE);
  /** Dónde se ha tocado para enfocar. */
  const [touch, setTouch] = useState<{ x: number; y: number; at: number } | null>(null);
  /** Foto elegida del dispositivo, con la carta marcada, hasta volver a la cámara. */
  const [still, setStill] = useState<{ url: string; w: number; h: number; quad: Quad | null; sure: boolean } | null>(null);
  // Lo que usa el vídeo mientras corre, siempre con los datos de ahora.
  const use = useRef({ scans, add, update, set, setMap, usual: prefs.language }), glance = useRef<Glance | null>(null);
  use.current = { scans, add, update, set, setMap, usual: prefs.language };

  useEffect(() => {
    const s = new Scanner();
    scanner.current = s;
    s.load(manifest).then(() => setReady(true)).catch((e) => setProblem(errorText(e)));
    return () => { s.close(); scanner.current = null; forgetCards(); };
  }, [manifest, setProblem]);

  useEffect(() => () => clearTimeout(back.current), []);
  const resume = useCallback(() => { clearTimeout(back.current); setStill((s) => { if (s) URL.revokeObjectURL(s.url); return null; }); void video.current?.play().catch(() => undefined); }, [video]);

  /** Apunta la carta en la lista con lo que se sabe de ella. */
  const note = useCallback((g: Glance, photo: string, v: Verdict<Card> | null): string => {
    const seen = { arts: g.arts, printed: g.printed ?? NOTHING, border: g.border }, language = languageOf(seen, v?.kind === "sure" ? v.card : null, use.current.usual), base = { photo, options: [], card: null, finish: "nonfoil" as const, language, seen };
    const entry: Entry = !v ? { ...base, state: "wait" }
      : v.kind === "sure" ? { ...base, state: "ready", card: v.card, options: v.options.slice(0, 60), finish: guessFinish(v.card, seen.printed), stamped: v.stamped }
      : v.kind === "doubt" ? { ...base, state: "pick", why: v.why, options: v.options.slice(0, 60) } : { ...base, state: "none" };
    const { id } = use.current.add(entry);
    // Si se ha sabido por lo impreso, la ilustración buena no es la primera, sino la que lleva esa versión.
    const art = (entry.card && keyOf(g.arts.find((a) => a.ids.includes(entry.card!.id)))) || artOf(g.arts);
    session.latest = { art, card: entry.card?.id ?? null, entry, id };
    setOutcome({ kind: "scan", id });
    return id;
  }, []);

  // El vídeo se mira sin parar: en cuanto una carta está clara, se apunta sola.
  useEffect(() => {
    const s = scanner.current, v = video.current;
    if (!ready || !live || still || choosing || !s || !v) return;
    const frames = new Frames(v), watcher = new Watcher(session.latest?.art), tried = new Map<string, Verdict<Card>>();
    /** «closer»: se sabe qué carta es y falta la edición. En los fotogramas siguientes se insiste en leerla. */
    let on = true, calm = false, closer = false, same = false, fresh = true, lost = 0, seenAt = performance.now();
    /** Lo impreso abajo se lee aparte, sin parar el vídeo: cuando acaba, se apunta al fotograma que toque si sigue la misma carta. */
    const job: { now: Job | null } = { now: null };
    const ask = (g: Glance) => resolve({ arts: g.arts, printed: g.printed ?? NOTHING, border: g.border }, use.current.setMap, use.current.set, use.current.usual);
    /** En qué idioma está cada ilustración que se ha visto, leyendo la línea del tipo. Solo si por su aspecto no se sabe. */
    const voices = new Map<string, Voice>();
    const listen = (art: string, photo: ImageBitmap, quad: Quad) => {
      const v = voices.get(art) ?? { tries: 0, said: null, now: null };
      voices.set(art, v);
      if (v.said || v.now || v.tries >= ASKS) return null;
      v.tries++;
      return (v.now = s.tongue(photo, quad).then((t) => { v.said = t; }).catch(() => undefined).finally(() => { v.now = null; }));
    };
    const spoken = async (g: Glance & { printed: Printed }): Promise<Glance & { printed: Printed }> => {
      const v = g.printed.language ? undefined : voices.get(artOf(g.arts));
      if (v?.now) await Promise.race([v.now, new Promise((ok) => setTimeout(ok, WAIT))]);
      return v?.said ? { ...g, printed: { ...g.printed, language: v.said } } : g;
    };
    const keep = async (g: Glance, verdict: Verdict<Card> | null) => {
      const photo = await toDataUrl(g.photo);
      if (!on) return;
      note(g, photo, verdict); watcher.done(session.latest!.art); setNow({ kind: "same" });
      navigator.vibrate?.(60);
    };
    /** Con edición y número leídos, qué versión es. Cada lectura se consulta una sola vez. */
    const byText = async (g: Glance & { printed: Printed }) => {
      const key = [artOf(g.arts), g.printed.code, g.printed.number].join();
      let r = tried.get(key);
      if (!r) { try { r = await ask(g); } catch { return null; } tried.set(key, r); }
      return r.kind === "sure" ? r : null;
    };
    /** Lo impreso señala una versión y hay una carta apuntada: ¿es la misma, es la versión que faltaba por elegir, o es otra? */
    const compare = (g: Glance & { printed: Printed }, r: Extract<Verdict<Card>, { kind: "sure" }>) => {
      if (r.card.id === session.latest?.card) return setNow({ kind: "same" });
      if (session.latest && !session.latest.card && session.latest.entry.options.some((c) => c.id === r.card.id)) {
        const found = { state: "ready" as const, card: r.card, options: r.options.slice(0, 60), finish: guessFinish(r.card, g.printed), language: languageOf(g, r.card, use.current.usual), stamped: r.stamped };
        const list = use.current.scans, twin = list.find((x) => x.state === "ready" && x.card!.id === r.card.id && x.finish === found.finish && x.language === found.language), id = twin?.id ?? session.latest.id;
        // Puede que ya la haya elegido a mano o la haya quitado: entonces no hay nada que completar.
        if (list.some((x) => x.id === session.latest!.id && x.state === "pick")) { use.current.update(session.latest.id, found); setOutcome({ kind: "scan", id }); }
        session.latest = { ...session.latest, id, card: r.card.id, entry: { ...session.latest.entry, ...found } };
        navigator.vibrate?.(60);
        return setNow({ kind: "same" });
      }
      return keep(g, r);
    };
    const unsure = (looks: number, at: { quad: Quad; w: number; h: number } | null) => {
      if (looks >= TIP && at) setNow({ kind: "tip", text: tipFor(at.quad, at.w, at.h), search: looks >= SEARCH }); else if (looks > 0) setNow((n) => (n.kind === "same" && looks < 3 ? n : { kind: "looking" }));
    };
    const follow = async (step: Step, at: { quad: Quad; w: number; h: number } | null) => {
      closer = false; same = step.kind === "same"; lost = step.kind === "unsure" || step.kind === "text" ? step.looks : 0;
      if (step.kind === "empty") { fresh = true; return setNow(performance.now() - seenAt > BLIND ? { kind: "tip", text: "¿Hay una carta delante? Aleja un poco el móvil y busca más luz.", search: false } : IDLE); }
      if (step.kind === "unsure") return unsure(step.looks, at);
      if (step.kind === "text") { const r = await byText(step.glance); return !on ? undefined : r && matches(r.card, step.glance.printed) ? compare(step.glance, r) : unsure(step.looks, at); }
      if (step.kind === "same") {
        // Otra versión con la misma ilustración, puesta justo detrás: solo si se lee dos veces que es distinta.
        const r = step.agree >= 2 ? await byText(step.glance) : null;
        return !on ? undefined : r ? compare(step.glance, r) : setNow({ kind: "same" });
      }
      const g = await spoken(step.glance), voice = voices.get(step.art);
      if (!on) return;
      // Todavía no se ha leído el idioma, y hay más fotogramas para intentarlo.
      if (voice && !g.printed.language && voice.tries < ASKS && !step.last) return setNow({ kind: "edition" });
      let r: Verdict<Card>;
      try { r = await ask(g); } catch { return on ? keep(g, null) : undefined; }
      if (!on) return;
      const legible = r.kind === "doubt" && r.options.some((c) => printsIts(c, use.current.setMap));
      if (r.kind === "sure" || ((step.last || !legible) && r.kind === "doubt" && r.why === "versions")) return keep(g, r);
      if (r.kind === "doubt" && r.why === "versions") { closer = true; return setNow({ kind: "edition" }); }
      const fixed = use.current.set;
      setNow({ kind: "tip", text: fixed ? `Esta carta no es de ${use.current.setMap.get(fixed)?.name ?? fixed.toUpperCase()}. Cambia la expansión arriba.` : "Esta carta no está en Grimorio.", search: !fixed });
    };
    const run = async () => {
      while (on) {
        const shot = await frames.take();
        if (!shot || !on) { shot?.close(); return; }
        const w = shot.width, h = shot.height, { seen, photo } = await s.live(shot, fresh, guideOf(w, h)), at = seen && { quad: seen.quad, w, h };
        if (!on) { photo.close(); return; }
        setBox(at); fresh = false;
        if (at) seenAt = performance.now();
        let printed: Printed | null = null;
        if (job.now?.printed) { if (seen && job.now.art === artOf(seen.arts)) printed = job.now.printed; job.now = null; }
        const art = seen && artOf(seen.arts), readings = [seen && sureOf(seen.arts) && mute(seen.arts[0]) ? listen(art!, photo, seen.quad) : null];
        if (seen && !job.now && (closer || same || lost >= TRY)) {
          const mine: Job = { art: art!, printed: null };
          job.now = mine;
          readings.push(s.print(photo, seen.quad, closer).then((l) => { mine.printed = readPrinted(l); }).catch(() => { mine.printed = NOTHING; }));
        }
        void Promise.all(readings).finally(() => photo.close());
        const g: Glance | null = seen && { arts: seen.arts, printed, photo: seen.crop, border: seen.border };
        if (g) glance.current = g;
        const steps = watcher.look(g);
        for (const step of steps) if (on) await follow(step, at);
        if (steps.length) calm = ["same", "empty"].includes(steps[steps.length - 1].kind);
        if (calm) await new Promise((ok) => setTimeout(ok, REST));
      }
    };
    run().catch((e) => { if (on) setProblem(errorText(e)); });
    return () => { on = false; frames.stop(); setBox(null); setNow(IDLE); };
  }, [ready, live, still, choosing, note, video, setProblem]);

  async function choose(f: File | undefined) {
    if (!f) return;
    clearTimeout(back.current);
    setStill((s) => { if (s) URL.revokeObjectURL(s.url); return null; });
    setBusy(true); setOutcome(null);
    try {
      const bitmap = await openPhoto(f, LONG);
      const photo = { url: URL.createObjectURL(f), w: bitmap.width, h: bitmap.height };
      video.current?.pause();
      setStill({ ...photo, quad: null, sure: false });
      const r = await scanner.current!.scan(bitmap).catch((e) => { setOutcome({ kind: "message", text: errorText(e) }); return null; });
      if (r?.found) {
        setStill({ ...photo, quad: r.quad, sure: false });
        const v = await resolve(r.seen, setMap, set, prefs.language).catch(() => null);
        note({ ...r.seen, photo: r.crop }, await toDataUrl(r.crop), v);
        setStill({ ...photo, quad: r.quad, sure: v?.kind === "sure" });
      } else if (r) setOutcome({ kind: "message", text: "No se ve ninguna carta entera en esa foto." });
      back.current = window.setTimeout(resume, 2600);
    } catch { setOutcome({ kind: "message", text: "Ese archivo no se puede abrir como foto." }); }
    finally { setBusy(false); }
  }
  /** Otra copia de la última. Si ya no está en la lista, vuelve a entrar. */
  function another() {
    if (!session.latest) return;
    const s = scans.find((x) => x.id === session.latest!.id);
    if (s) update(s.id, { quantity: Math.min(99, s.quantity + 1) }); else session.latest.id = add(session.latest.entry).id;
    setOutcome({ kind: "scan", id: session.latest.id });
  }
  async function search() {
    const g = glance.current;
    if (!g) return;
    window.location.hash = `#/escanear/elegir-${note(g, await toDataUrl(g.photo), { kind: "unknown" })}`;
  }
  /** Tocar la carta la enfoca: muchos móviles se quedan enfocando la mesa. */
  function aim(e: React.PointerEvent<HTMLDivElement>) {
    const v = video.current;
    if (!v?.videoWidth || still || !(e.target instanceof Element) || e.target.closest("button,a")) return;
    const r = e.currentTarget.getBoundingClientRect(), k = Math.max(r.width / v.videoWidth, r.height / v.videoHeight), x = e.clientX - r.left, y = e.clientY - r.top, part = (p: number, size: number, all: number) => Math.min(1, Math.max(0, 0.5 + (p - size / 2) / (all * k)));
    setTouch({ x, y, at: Date.now() });
    void focus(part(x, r.width, v.videoWidth), part(y, r.height, v.videoHeight));
  }
  const last = outcome?.kind === "scan" ? scans.find((s) => s.id === outcome.id) : undefined, known = now.kind === "same" || now.kind === "edition", copies = scans.reduce((n, s) => n + s.quantity, 0);
  return (
    <div className={cn("scan-camera fixed inset-0 z-[35] overflow-hidden bg-black text-white md:static md:h-[min(46rem,calc(100dvh-4rem))] md:w-full md:max-w-2xl md:rounded-xl md:border", LYING)}>
      <div className="relative size-full" onPointerUp={aim}>
        <video ref={video} playsInline muted className={cn("absolute inset-0 size-full object-cover", !live && "invisible")} />
        {live && !still && <Guide video={video.current} seen={!!box} />}
        {live && !still && touch && <span key={touch.at} aria-hidden="true" className="focus-ring pointer-events-none absolute size-16 -translate-1/2 rounded-full border-2 border-white" style={{ left: touch.x, top: touch.y }} onAnimationEnd={() => setTouch(null)} />}
        {live && !still && box && <Outline {...box} sure={known} fit="slice" />}
        {still && <img src={still.url} alt="" className="absolute inset-0 size-full bg-black object-contain" />}
        {still?.quad && <Outline quad={still.quad} w={still.w} h={still.h} sure={still.sure} fit="meet" />}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/60 via-transparent via-25% to-black/80" />

        <TopBar set={set} onChoose={() => setChoosing(true)} torch={torch} onTorch={() => void light()} closeLabel="Cerrar el escáner" onClose={() => { window.location.hash = "#/coleccion"; }} />

        {problem && <Problem text={problem} />}

        <div className="absolute inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] mx-auto flex max-w-md flex-col gap-4">
          <div role="status" aria-live="polite">
            {busy ? <Working>Mirando la foto</Working>
              : !ready ? !problem && <Working>Preparando el escáner</Working>
              : now.kind === "tip" ? <Message text={now.text}>{now.search && <Button className="h-10 shrink-0 px-3" onClick={() => void search()}>Buscar por nombre</Button>}</Message>
              : now.kind === "edition" ? <Working>Ya sé qué carta es. Leyendo la edición</Working>
              : now.kind === "looking" ? <Working>Mirando qué carta es</Working>
              : last ? <Result scan={last} onAnother={another} />
              : outcome?.kind === "message" ? <Message text={outcome.text} />
              : now.kind === "same" ? <Message text="Esta ya la has escaneado."><Button className="h-10 shrink-0 px-3" onClick={another}>Otra copia</Button></Message>
              : live && <p className="flex min-h-14 items-center justify-center text-center text-sm">Pon una carta dentro del marco. Se detecta sola.</p>}
          </div>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            <Round aria-label="Elegir una foto" disabled={busy || !ready} onClick={() => file.current?.click()}><Images size={20} strokeWidth={1.75} /></Round>
            <a href="#/escanear/caja" className={cn("flex h-11 items-center gap-2 rounded-full px-5 text-sm font-medium", dark)}><Grid3x3 size={18} strokeWidth={1.75} />Caja</a>
            {copies > 0 ? <a href="#/escanear/revisar" className="flex h-11 items-center justify-self-end rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90">Revisar {num(copies)}</a> : <span />}
          </div>
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
      </div>
      {choosing && <SetPicker value={set} onValue={(v) => { setSet(v); setChoosing(false); }} onClose={() => setChoosing(false)} />}
    </div>
  );
}

/** Marco donde poner la carta. Es pequeño a propósito: con la carta más cerca, muchas cámaras no enfocan. Si no se distingue la carta, se mira justo aquí. */
function Guide({ video, seen }: { video: HTMLVideoElement | null; seen: boolean }) {
  const w = video?.videoWidth || 1080, h = video?.videoHeight || 1920, q = guideOf(w, h), [x0, y0] = q[0], [x1, y1] = q[2], r = (x1 - x0) * 0.05, l = (x1 - x0) * 0.13;
  const corner = (x: number, y: number, a: number, b: number) => `M${x} ${y + b * l}V${y + b * r}Q${x} ${y} ${x + a * r} ${y}H${x + a * l}`;
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid slice" className={cn("scan-guide pointer-events-none absolute inset-0 size-full transition-opacity duration-300 motion-reduce:transition-none", seen ? "opacity-0" : "opacity-90")}>
      <path d={corner(x0, y0, 1, 1) + corner(x1, y0, -1, 1) + corner(x1, y1, -1, -1) + corner(x0, y1, 1, -1)} fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
function Result({ scan, onAnother }: { scan: Scan; onAnother: () => void }) {
  const ok = scan.state === "ready", first = scan.card ?? (scan.why === "versions" ? scan.options[0] : null), { title, detail } = scanText(scan), { setMap } = useStore(), name = first?.name ?? title;
  return (
    <div className={cn("scan-result flex items-center gap-3 rounded-xl border bg-(--card)/95 p-3 text-foreground backdrop-blur-xl", ok ? "border-primary/70" : "border-input")}>
      {scan.photo && <img src={scan.photo} alt="" className="aspect-[63/88] w-11 shrink-0 rounded-[4.75%/3.4%] object-cover" />}
      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{first ? <NumberedName card={first} /> : title}</span><span className="line-clamp-2 text-xs text-muted-foreground">{ok ? `${setMap.get(scan.card!.set_code)?.name ?? scan.card!.set_code.toUpperCase()}, ${detail}` : detail}</span>
        <span className="mt-0.5 flex items-center gap-1 text-xs font-medium text-primary"><Check size={14} strokeWidth={2} />{scan.quantity > 1 ? `En la lista, ${plural(scan.quantity, "copia", "copias")}` : "En la lista"}</span></span>
      {!ok && scan.state !== "wait" && <Button asChild className="h-10 shrink-0 px-3"><a href={`#/escanear/elegir-${scan.id}`}>{scan.state === "none" ? "Buscar" : "Elegir"}</a></Button>}
      {scan.state !== "none" && <Button variant="outline" size="icon" className={cn("size-10 shrink-0 rounded-full", !ok && "max-[359px]:hidden")} aria-label={`Otra copia de ${name}`} disabled={scan.quantity >= 99} onClick={onAnother}><Plus size={18} strokeWidth={1.75} /></Button>}
    </div>
  );
}
