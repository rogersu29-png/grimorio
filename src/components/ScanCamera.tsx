import { useCallback, useEffect, useRef, useState } from "react";
import { CameraOff, Check, ChevronDown, Images, LoaderCircle, Plus, X, Zap, ZapOff } from "lucide-react";
import { errorText, type Card } from "../lib/api";
import { setMatches } from "../lib/setNames";
import { normalize, num, plural } from "../lib/cards";
import { cn } from "../lib/cn";
import { Frames } from "../lib/scan/frames";
import { Watcher, artOf, type Glance, type Step } from "../lib/scan/live";
import { guessFinish, languageOf, matches, readPrinted, type Verdict } from "../lib/scan/match";
import type { Quad } from "../lib/scan/geometry";
import type { Manifest } from "../lib/scan/pack";
import { Scanner, forgetCards, resolve } from "../lib/scan/scanner";
import { useScans, type Scan } from "../lib/scan/list";
import { useStore } from "../lib/store";
import { NumberedName } from "./Mana";
import { SearchInput } from "./ui/fields";
import { Panel } from "./ui/panel";
import { Button } from "./ui/button";
import { scanText } from "./ScanPick";

const dark = "bg-black/55 text-white backdrop-blur-md transition-colors hover:bg-black/75 active:bg-black/85 disabled:opacity-40";
const Round = ({ className, ...props }: React.ComponentProps<"button">) => <button type="button" className={cn("grid size-11 place-items-center rounded-full", dark, className)} {...props} />;
const toDataUrl = (b: Blob) => new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => ok(""); r.readAsDataURL(b); });
const LONG = 2560;
function cameraProblem(e: unknown): string {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError") return "Grimorio no tiene permiso para usar la cámara. Actívalo en los ajustes de este sitio en el navegador, o elige una foto.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No se encuentra ninguna cámara. Puedes elegir una foto.";
  if (name === "NotReadableError") return "Otra aplicación está usando la cámara. Ciérrala y vuelve a intentarlo, o elige una foto.";
  return "No se ha podido abrir la cámara. Puedes elegir una foto.";
}

type Entry = Omit<Scan, "id" | "quantity" | "repeated">;
/** Lo que se dice abajo: la última carta apuntada o un aviso. */
type Outcome = { kind: "scan"; id: string } | { kind: "message"; text: string } | null;
/** Lo que está pasando ahora mismo delante de la cámara. */
type Now = { kind: "idle" } | { kind: "looking" } | { kind: "edition" } | { kind: "tip"; text: string; search: boolean } | { kind: "same" };
const IDLE: Now = { kind: "idle" };
/** La última carta apuntada. Se recuerda al ir a revisar y volver: si sigue en la mesa, no se apunta otra vez. */
let latest: { art: string; card: string | null; entry: Entry; id: string } | null = null;
/** Fotogramas sin reconocerla antes de dar un consejo, y antes de ofrecer buscarla a mano. */
const TIP = 3, SEARCH = 7;
/** Tiempo sin ver ninguna carta antes de avisar: una carta muy desenfocada ni siquiera se distingue de la mesa. */
const BLIND = 6000;
/** Desde M15 las cartas llevan impresos abajo la edición y el número. En las de antes no hay nada que esperar a leer. */
const PRINTED_SINCE = "2014-07-01";
/** Con la carta ya apuntada o sin nada delante no hace falta mirar tan seguido: gasta menos batería. */
const REST = 350;

function tipFor(q: Quad, w: number, h: number): string {
  const share = (Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) + Math.hypot(q[2][0] - q[3][0], q[2][1] - q[3][1])) / 2 / Math.min(w, h);
  if (share > 0.78) return "Aleja un poco el móvil: tan cerca, la cámara no enfoca.";
  if (share < 0.28) return "Acerca un poco el móvil a la carta.";
  return "No la veo nítida. Sujétala quieta, con luz y sin reflejos.";
}

export function ScanCamera({ manifest }: { manifest: Manifest }) {
  const { setMap } = useStore(), { scans, add, update, set, setSet } = useScans();
  const video = useRef<HTMLVideoElement>(null), stream = useRef<MediaStream | null>(null), file = useRef<HTMLInputElement>(null), scanner = useRef<Scanner | null>(null), back = useRef(0);
  const [ready, setReady] = useState(false), [problem, setProblem] = useState<string | null>(null), [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false), [outcome, setOutcome] = useState<Outcome>(null), [torch, setTorch] = useState<boolean | null>(null), [choosing, setChoosing] = useState(false);
  /** Dónde está la carta en el vídeo, y qué se sabe de ella. */
  const [box, setBox] = useState<{ quad: Quad; w: number; h: number } | null>(null), [now, setNow] = useState<Now>(IDLE);
  /** Foto elegida del dispositivo, con la carta marcada, hasta volver a la cámara. */
  const [still, setStill] = useState<{ url: string; w: number; h: number; quad: Quad | null; sure: boolean } | null>(null);
  // Lo que usa el vídeo mientras corre, siempre con los datos de ahora.
  const use = useRef({ scans, add, update, set, setMap }), glance = useRef<Glance | null>(null);
  use.current = { scans, add, update, set, setMap };

  useEffect(() => {
    const s = new Scanner();
    scanner.current = s;
    s.load(manifest).then(() => setReady(true)).catch((e) => setProblem(errorText(e)));
    return () => { s.close(); scanner.current = null; forgetCards(); };
  }, [manifest]);

  const start = useCallback(async () => {
    if (stream.current) return;
    setProblem(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("", "NotFoundError");
      const media = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: LONG }, height: { ideal: 1440 } } });
      if (!video.current) { media.getTracks().forEach((t) => t.stop()); return; }
      stream.current = media;
      video.current.srcObject = media;
      await video.current.play().catch(() => undefined);
      const track = media.getVideoTracks()[0], can = (track.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { torch?: boolean; focusMode?: string[] };
      if (can.focusMode?.includes("continuous")) void track.applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] }).catch(() => undefined);
      setTorch(can.torch ? false : null);
      setLive(true);
    } catch (e) { setProblem(cameraProblem(e)); }
  }, []);
  const stop = useCallback(() => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; setLive(false); }, []);
  // Sin tocar la pantalla, el móvil la apagaría a mitad.
  useEffect(() => {
    if (!live) return;
    let lock: WakeLockSentinel | null = null, on = true;
    navigator.wakeLock?.request("screen").then((l) => { if (on) lock = l; else void l.release(); }).catch(() => undefined);
    return () => { on = false; void lock?.release().catch(() => undefined); };
  }, [live]);
  // Con la app en segundo plano, la cámara se apaga.
  useEffect(() => {
    void start();
    const onShow = () => (document.visibilityState === "visible" ? void start() : stop());
    document.addEventListener("visibilitychange", onShow);
    return () => { document.removeEventListener("visibilitychange", onShow); clearTimeout(back.current); stop(); };
  }, [start, stop]);

  const resume = useCallback(() => { clearTimeout(back.current); setStill((s) => { if (s) URL.revokeObjectURL(s.url); return null; }); void video.current?.play().catch(() => undefined); }, []);

  /** Apunta la carta en la lista con lo que se sabe de ella. */
  const note = useCallback((g: Glance, photo: string, v: Verdict<Card> | null): string => {
    const language = languageOf(g), seen = { arts: g.arts, printed: g.printed }, base = { photo, options: [], card: null, finish: "nonfoil" as const, language, seen };
    const entry: Entry = !v ? { ...base, state: "wait" }
      : v.kind === "sure" ? { ...base, state: "ready", card: v.card, options: v.options.slice(0, 60), finish: guessFinish(v.card, g.printed) }
      : v.kind === "doubt" ? { ...base, state: "pick", why: v.why, options: v.options.slice(0, 60) } : { ...base, state: "none" };
    const { id } = use.current.add(entry);
    // Si se ha sabido por lo impreso, la ilustración buena no es la primera, sino la que lleva esa versión.
    const art = (entry.card && g.arts.find((a) => a.ids.includes(entry.card!.id))?.ids[0]) || artOf(g.arts);
    latest = { art, card: entry.card?.id ?? null, entry, id };
    setOutcome({ kind: "scan", id });
    return id;
  }, []);

  // El vídeo se mira sin parar: en cuanto una carta está clara, se apunta sola.
  useEffect(() => {
    const s = scanner.current, v = video.current;
    if (!ready || !live || still || choosing || !s || !v) return;
    const frames = new Frames(v), watcher = new Watcher(latest?.art), tried = new Map<string, Verdict<Card>>();
    let on = true, calm = false, seenAt = performance.now(), reading: Promise<void> = Promise.resolve();
    const ask = (g: Glance) => resolve({ arts: g.arts, printed: g.printed }, use.current.setMap.keys(), use.current.set);
    const keep = async (g: Glance, verdict: Verdict<Card> | null) => {
      const photo = await toDataUrl(g.photo);
      if (!on) return;
      note(g, photo, verdict); watcher.done(latest!.art); setNow({ kind: "same" });
      navigator.vibrate?.(60);
    };
    /** Con edición y número leídos, qué versión es. Cada lectura se consulta una sola vez. */
    const byText = async (g: Glance) => {
      const key = [artOf(g.arts), g.printed.code, g.printed.number].join();
      let r = tried.get(key);
      if (!r) { try { r = await ask(g); } catch { return null; } tried.set(key, r); }
      return r.kind === "sure" ? r : null;
    };
    /** Lo impreso señala una versión y hay una carta apuntada: ¿es la misma, es la versión que faltaba por elegir, o es otra? */
    const compare = (g: Glance, r: Extract<Verdict<Card>, { kind: "sure" }>) => {
      if (r.card.id === latest?.card) return setNow({ kind: "same" });
      if (latest && !latest.card && latest.entry.options.some((c) => c.id === r.card.id)) {
        const found = { state: "ready" as const, card: r.card, options: r.options.slice(0, 60), finish: guessFinish(r.card, g.printed), language: languageOf(g) };
        const list = use.current.scans, twin = list.find((x) => x.state === "ready" && x.card!.id === r.card.id && x.finish === found.finish && x.language === found.language), id = twin?.id ?? latest.id;
        // Puede que ya la haya elegido a mano o la haya quitado: entonces no hay nada que completar.
        if (list.some((x) => x.id === latest!.id && x.state === "pick")) { use.current.update(latest.id, found); setOutcome({ kind: "scan", id }); }
        latest = { ...latest, id, card: r.card.id, entry: { ...latest.entry, ...found } };
        navigator.vibrate?.(60);
        return setNow({ kind: "same" });
      }
      return keep(g, r);
    };
    const unsure = (looks: number, at: { quad: Quad; w: number; h: number } | null) => {
      if (looks >= TIP && at) setNow({ kind: "tip", text: tipFor(at.quad, at.w, at.h), search: looks >= SEARCH }); else if (looks > 0) setNow((n) => (n.kind === "same" && looks < 2 ? n : { kind: "looking" }));
    };
    const follow = async (step: Step, at: { quad: Quad; w: number; h: number } | null) => {
      if (step.kind === "empty") return setNow(performance.now() - seenAt > BLIND ? { kind: "tip", text: "¿Hay una carta delante? Aleja un poco el móvil y busca más luz.", search: false } : IDLE);
      if (step.kind === "unsure") return unsure(step.looks, at);
      if (step.kind === "text") { const r = await byText(step.glance); return !on ? undefined : r && matches(r.card, step.glance.printed) ? compare(step.glance, r) : unsure(step.looks, at); }
      if (step.kind === "same") {
        // Otra versión con la misma ilustración, puesta justo detrás: solo si se lee dos veces que es distinta.
        const r = step.agree >= 2 ? await byText(step.glance) : null;
        return !on ? undefined : r ? compare(step.glance, r) : setNow({ kind: "same" });
      }
      let r: Verdict<Card>;
      try { r = await ask(step.glance); } catch { return on ? keep(step.glance, null) : undefined; }
      if (!on) return;
      const legible = r.kind === "doubt" && r.options.some((c) => (use.current.setMap.get(c.set_code)?.released_at ?? PRINTED_SINCE) >= PRINTED_SINCE);
      if (r.kind === "sure" || ((step.last || !legible) && r.kind === "doubt" && r.why === "versions")) return keep(step.glance, r);
      if (r.kind === "doubt" && r.why === "versions") return setNow({ kind: "edition" });
      const fixed = use.current.set;
      setNow({ kind: "tip", text: fixed ? `Esta carta no es de ${use.current.setMap.get(fixed)?.name ?? fixed.toUpperCase()}. Cambia la expansión arriba.` : "Esta carta no está en Grimorio.", search: !fixed });
    };
    const run = async () => {
      while (on) {
        const shot = await frames.take();
        if (!shot || !on) { shot?.close(); return; }
        const w = shot.width, h = shot.height, { quad, photo } = await s.find(shot), at = quad && { quad, w, h };
        if (!on) { photo.close(); return; }
        setBox(at);
        if (at) seenAt = performance.now();
        await reading;
        if (!on) { photo.close(); return; }
        const see = async (g: Glance | null) => { if (g) glance.current = g; const steps = on ? watcher.look(g) : []; for (const step of steps) if (on) await follow(step, at); calm = !steps.length ? calm : ["same", "empty"].includes(steps[steps.length - 1].kind); };
        if (at) reading = s.read(photo, at.quad).then((r) => see({ arts: r.arts, printed: readPrinted(r.lines), photo: r.crop })); else { photo.close(); reading = see(null); }
        reading.catch(() => undefined);
        if (calm) await new Promise((ok) => setTimeout(ok, REST));
      }
    };
    run().catch((e) => { if (on) setProblem(errorText(e)); });
    return () => { on = false; frames.stop(); setBox(null); setNow(IDLE); };
  }, [ready, live, still, choosing, note]);

  async function choose(f: File | undefined) {
    if (!f) return;
    clearTimeout(back.current);
    setBusy(true); setOutcome(null);
    try {
      const full = await createImageBitmap(f, { imageOrientation: "from-image" }), k = Math.min(1, LONG / Math.max(full.width, full.height));
      const bitmap = k < 1 ? await createImageBitmap(full, { resizeWidth: Math.round(full.width * k), resizeHeight: Math.round(full.height * k), resizeQuality: "high" }) : full;
      const photo = { url: URL.createObjectURL(f), w: bitmap.width, h: bitmap.height };
      video.current?.pause();
      setStill({ ...photo, quad: null, sure: false });
      const r = await scanner.current!.scan(bitmap).catch((e) => { setOutcome({ kind: "message", text: errorText(e) }); return null; });
      if (r?.found) {
        setStill({ ...photo, quad: r.quad, sure: false });
        const g: Glance = { arts: r.arts, printed: readPrinted(r.lines), photo: r.crop }, v = await resolve({ arts: g.arts, printed: g.printed }, setMap.keys(), set).catch(() => null);
        note(g, await toDataUrl(g.photo), v);
        setStill({ ...photo, quad: r.quad, sure: v?.kind === "sure" });
      } else if (r) setOutcome({ kind: "message", text: "No se ve ninguna carta entera en esa foto." });
      back.current = window.setTimeout(resume, 2600);
    } catch { setOutcome({ kind: "message", text: "Ese archivo no se puede abrir como foto." }); }
    finally { setBusy(false); }
  }
  /** Otra copia de la última. Si ya no está en la lista, vuelve a entrar. */
  function another() {
    if (!latest) return;
    const s = scans.find((x) => x.id === latest!.id);
    if (s) update(s.id, { quantity: Math.min(99, s.quantity + 1) }); else latest.id = add(latest.entry).id;
    setOutcome({ kind: "scan", id: latest.id });
  }
  async function search() {
    const g = glance.current;
    if (!g) return;
    window.location.hash = `#/escanear/elegir-${note(g, await toDataUrl(g.photo), { kind: "unknown" })}`;
  }
  const light = async () => {
    try { await stream.current!.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }); setTorch(!torch); } catch { setTorch(null); }
  };

  const last = outcome?.kind === "scan" ? scans.find((s) => s.id === outcome.id) : undefined, known = now.kind === "same" || now.kind === "edition", copies = scans.reduce((n, s) => n + s.quantity, 0);
  return (
    <div className="scan-camera fixed inset-0 z-[35] overflow-hidden bg-black text-white md:static md:h-[min(46rem,calc(100dvh-4rem))] md:w-full md:max-w-2xl md:rounded-xl md:border">
      <div className="relative size-full">
        <video ref={video} playsInline muted className={cn("absolute inset-0 size-full object-cover", !live && "invisible")} />
        {live && !still && <Guide seen={!!box} />}
        {live && !still && box && <Outline {...box} sure={known} fit="slice" />}
        {still && <img src={still.url} alt="" className="absolute inset-0 size-full bg-black object-contain" />}
        {still?.quad && <Outline quad={still.quad} w={still.w} h={still.h} sure={still.sure} fit="meet" />}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/60 via-transparent via-25% to-black/80" />

        <div className="absolute inset-x-4 top-[max(1rem,env(safe-area-inset-top))] flex items-center justify-between gap-2">
          <Round aria-label="Cerrar el escáner" onClick={() => { window.location.hash = "#/coleccion"; }}><X size={20} strokeWidth={1.75} /></Round>
          <button type="button" onClick={() => setChoosing(true)} className={cn("flex h-11 min-w-0 items-center gap-1 rounded-full px-4 text-sm font-medium", dark)}><span className="truncate">{set ? setMap.get(set)?.name ?? set.toUpperCase() : "Cualquier expansión"}</span><ChevronDown size={16} strokeWidth={1.75} className="shrink-0" /></button>
          {torch === null ? <span className="size-11" /> : <Round aria-label="Luz" aria-pressed={torch} onClick={() => void light()}>{torch ? <ZapOff size={20} strokeWidth={1.75} /> : <Zap size={20} strokeWidth={1.75} />}</Round>}
        </div>

        {problem && <div role="alert" className="absolute inset-x-6 top-1/3 flex flex-col items-center gap-4 text-center"><CameraOff size={32} strokeWidth={1.5} aria-hidden="true" /><p className="max-w-xs text-sm">{problem}</p></div>}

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
          <div className="flex items-center justify-between">
            <Round aria-label="Elegir una foto" disabled={busy || !ready} onClick={() => file.current?.click()}><Images size={20} strokeWidth={1.75} /></Round>
            {copies > 0 && <a href="#/escanear/revisar" className="flex h-11 items-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90">Revisar {num(copies)}</a>}
          </div>
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
      </div>
      {choosing && <SetPicker value={set} onValue={(v) => { setSet(v); setChoosing(false); }} onClose={() => setChoosing(false)} />}
    </div>
  );
}

const Working = ({ children }: { children: string }) => <p className="flex min-h-14 items-center justify-center gap-2 text-sm"><LoaderCircle size={18} strokeWidth={1.75} className="animate-spin" />{children}</p>;
const Message = ({ text, children }: { text: string; children?: React.ReactNode }) => (
  <div className="scan-message flex min-h-14 items-center gap-3 rounded-xl border border-input bg-(--card)/95 p-3 text-sm text-foreground backdrop-blur-xl"><p className={cn("min-w-0 flex-1", !children && "text-center")}>{text}</p>{children}</div>
);

/** Marco donde poner la carta. Es pequeño a propósito: con la carta más cerca, muchas cámaras no enfocan. */
const Guide = ({ seen }: { seen: boolean }) => (
  <div aria-hidden="true" className="scan-guide pointer-events-none absolute inset-x-0 top-20 bottom-48 grid place-items-center [container-type:size]">
    <div className={cn("relative aspect-[63/88] h-[min(100cqh,calc(62cqw*88/63))] transition-opacity duration-300 motion-reduce:transition-none", seen ? "opacity-30" : "opacity-90")}>
      {["top-0 left-0 rounded-tl-xl border-t-2 border-l-2", "top-0 right-0 rounded-tr-xl border-t-2 border-r-2", "bottom-0 left-0 rounded-bl-xl border-b-2 border-l-2", "right-0 bottom-0 rounded-br-xl border-r-2 border-b-2"].map((c) => <span key={c} className={cn("absolute size-8 border-white", c)} />)}
    </div>
  </div>
);
/** Borde de la carta: dorado y continuo cuando ya se sabe cuál es. */
const Outline = ({ quad, w, h, sure, fit }: { quad: Quad; w: number; h: number; sure: boolean; fit: "meet" | "slice" }) => (
  <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio={`xMidYMid ${fit}`} className="quad pointer-events-none absolute inset-0 size-full" aria-hidden="true"><polygon points={quad.map((p) => p.map((v) => v.toFixed(1)).join()).join(" ")} fill="none" stroke={sure ? "var(--primary)" : "white"} strokeWidth="3" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeDasharray={sure ? undefined : "10 8"} /></svg>
);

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

function SetPicker({ value, onValue, onClose }: { value: string; onValue: (v: string) => void; onClose: () => void }) {
  const { sets } = useStore(), [q, setQ] = useState("");
  const text = normalize(q), list = sets.filter((s) => !text || setMatches(s, text)).slice(0, 80);
  const row = (code: string, name: string) => (
    <li key={code}><button type="button" aria-pressed={value === code} onClick={() => onValue(code)} className="flex min-h-12 w-full items-center gap-3 rounded-md px-2 text-left text-sm transition-colors hover:bg-muted/60 active:bg-muted"><span className="min-w-0 flex-1 truncate">{name}</span>{value === code && <Check size={18} strokeWidth={2} className="shrink-0 text-primary" />}</button></li>
  );
  return (
    <Panel title="Expansión" description="Si todas las cartas son de la misma, no tendrás que elegir versión cada vez." onClose={onClose}>
      <div className="flex min-h-[50dvh] flex-col gap-4">
        <div className="flex"><SearchInput label="Nombre de la expansión" value={q} onValue={setQ} /></div>
        <ul>{!text && row("", "Cualquier expansión")}{list.map((s) => row(s.code, s.name))}</ul>
      </div>
    </Panel>
  );
}
