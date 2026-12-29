import { useCallback, useEffect, useRef, useState } from "react";
import { CameraOff, Check, ChevronDown, Images, LoaderCircle, X, Zap, ZapOff } from "lucide-react";
import { errorText } from "../lib/api";
import { setMatches } from "../lib/setNames";
import { normalize, num, plural } from "../lib/cards";
import { cn } from "../lib/cn";
import { guessFinish, type ScanResult } from "../lib/scan/match";
import type { Quad } from "../lib/scan/geometry";
import type { Manifest } from "../lib/scan/pack";
import { Scanner, resolve, seenIn } from "../lib/scan/scanner";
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
const freshFrame = (v: HTMLVideoElement) => new Promise<void>((ok) => {
  const late = setTimeout(ok, 500), done = () => { clearTimeout(late); ok(); };
  if ("requestVideoFrameCallback" in v) v.requestVideoFrameCallback(() => v.requestVideoFrameCallback(done)); else setTimeout(done, 200);
});

function cameraProblem(e: unknown): string {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError") return "Grimorio no tiene permiso para usar la cámara. Actívalo en los ajustes de este sitio en el navegador, o elige una foto.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No se encuentra ninguna cámara. Puedes elegir una foto.";
  if (name === "NotReadableError") return "Otra aplicación está usando la cámara. Ciérrala y vuelve a intentarlo, o elige una foto.";
  return "No se ha podido abrir la cámara. Puedes elegir una foto.";
}

/** Lo que se dice abajo después de cada foto. */
type Outcome = { kind: "scan"; id: string; quantity: number } | { kind: "message"; text: string } | null;

export function ScanCamera({ manifest }: { manifest: Manifest }) {
  const { setMap } = useStore(), { scans, add, set, setSet } = useScans();
  const video = useRef<HTMLVideoElement>(null), stream = useRef<MediaStream | null>(null), file = useRef<HTMLInputElement>(null), scanner = useRef<Scanner | null>(null), back = useRef(0);
  const [ready, setReady] = useState(false), [problem, setProblem] = useState<string | null>(null), [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false), [outcome, setOutcome] = useState<Outcome>(null), [torch, setTorch] = useState<boolean | null>(null), [choosing, setChoosing] = useState(false);
  /** Foto quieta con la carta marcada, hasta volver a la cámara. */
  const [still, setStill] = useState<{ url: string | null; w: number; h: number; quad: Quad | null; sure: boolean } | null>(null);

  useEffect(() => {
    const s = new Scanner();
    scanner.current = s;
    s.load(manifest).then(() => setReady(true)).catch((e) => setProblem(errorText(e)));
    return () => { s.close(); scanner.current = null; };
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
  // Con la app en segundo plano, la cámara se apaga.
  useEffect(() => {
    void start();
    const onShow = () => (document.visibilityState === "visible" ? void start() : stop());
    document.addEventListener("visibilitychange", onShow);
    return () => { document.removeEventListener("visibilitychange", onShow); clearTimeout(back.current); stop(); };
  }, [start, stop]);

  const resume = useCallback(() => { clearTimeout(back.current); setStill((s) => { if (s?.url) URL.revokeObjectURL(s.url); return null; }); void video.current?.play().catch(() => undefined); }, []);

  async function finish(r: ScanResult): Promise<{ outcome: Outcome; sure: boolean }> {
    if (!r.found) return { outcome: { kind: "message", text: "No se ve ninguna carta entera. Ponla dentro de la imagen, sin tapar las esquinas." }, sure: false };
    const seen = seenIn(r), photo = await toDataUrl(r.crop), language = seen.printed.language ?? (r.arts[0]?.es ? "es" : "en");
    const base = { photo, options: [], card: null, finish: "nonfoil" as const, language, seen };
    try {
      const v = await resolve(seen, setMap.keys(), set);
      const scan: Omit<Scan, "id" | "quantity" | "repeated"> = v.kind === "sure" ? { photo, state: "ready", card: v.card, options: v.options.slice(0, 60), finish: guessFinish(v.card, seen.printed), language, seen }
        : v.kind === "doubt" ? { ...base, state: "pick", why: v.why, options: v.options.slice(0, 60) } : { ...base, state: "none" };
      return { outcome: { kind: "scan", ...add(scan) }, sure: v.kind === "sure" };
    } catch {
      return { outcome: { kind: "scan", ...add({ ...base, state: "wait" }) }, sure: false };
    }
  }
  async function shoot(source: { bitmap: ImageBitmap; url: string | null }) {
    const { bitmap, url } = source, w = bitmap.width, h = bitmap.height;
    clearTimeout(back.current);
    setBusy(true); setOutcome(null); setStill({ url, w, h, quad: null, sure: false });
    try {
      const r = await scanner.current!.scan(bitmap);
      if (r.found) setStill({ url, w, h, quad: r.quad, sure: false });
      const end = await finish(r);
      if (r.found) setStill({ url, w, h, quad: r.quad, sure: end.sure });
      setOutcome(end.outcome);
    } catch (e) { setOutcome({ kind: "message", text: errorText(e) }); }
    finally { setBusy(false); back.current = window.setTimeout(resume, url ? 2600 : 1300); }
  }
  async function capture() {
    const v = video.current!;
    setBusy(true);
    // Si la imagen estaba quieta, se espera a tener una nueva: si no, se repetiría la foto anterior.
    if (still) { resume(); await freshFrame(v); }
    const k = Math.min(1, LONG / Math.max(v.videoWidth, v.videoHeight));
    const bitmap = await createImageBitmap(v, { resizeWidth: Math.round(v.videoWidth * k), resizeHeight: Math.round(v.videoHeight * k), resizeQuality: "high" });
    v.pause();
    await shoot({ bitmap, url: null });
  }
  async function choose(f: File | undefined) {
    if (!f) return;
    try {
      const full = await createImageBitmap(f, { imageOrientation: "from-image" }), k = Math.min(1, LONG / Math.max(full.width, full.height));
      const bitmap = k < 1 ? await createImageBitmap(full, { resizeWidth: Math.round(full.width * k), resizeHeight: Math.round(full.height * k), resizeQuality: "high" }) : full;
      video.current?.pause();
      await shoot({ bitmap, url: URL.createObjectURL(f) });
    } catch { setOutcome({ kind: "message", text: "Ese archivo no se puede abrir como foto." }); }
  }
  const light = async () => {
    try { await stream.current!.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }); setTorch(!torch); } catch { setTorch(null); }
  };

  const last = outcome?.kind === "scan" ? scans.find((s) => s.id === outcome.id) : undefined, copies = scans.reduce((n, s) => n + s.quantity, 0);
  return (
    <div className="scan-camera fixed inset-0 z-[35] overflow-hidden bg-black text-white md:static md:h-[min(46rem,calc(100dvh-4rem))] md:w-full md:max-w-2xl md:rounded-xl md:border">
      <div className="relative size-full">
        <video ref={video} playsInline muted className={cn("absolute inset-0 size-full object-cover", !live && "invisible")} />
        {still?.url && <img src={still.url} alt="" className="absolute inset-0 size-full bg-black object-contain" />}
        {still?.quad && <svg viewBox={`0 0 ${still.w} ${still.h}`} preserveAspectRatio={still.url ? "xMidYMid meet" : "xMidYMid slice"} className="quad absolute inset-0 size-full" aria-hidden="true"><polygon points={still.quad.map((p) => p.map((v) => v.toFixed(1)).join()).join(" ")} fill="none" stroke="var(--primary)" strokeWidth="3" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeDasharray={still.sure ? undefined : "10 8"} /></svg>}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/60 via-transparent via-25% to-black/80" />

        <div className="absolute inset-x-4 top-[max(1rem,env(safe-area-inset-top))] flex items-center justify-between gap-2">
          <Round aria-label="Cerrar el escáner" onClick={() => { window.location.hash = "#/coleccion"; }}><X size={20} strokeWidth={1.75} /></Round>
          <button type="button" onClick={() => setChoosing(true)} className={cn("flex h-11 min-w-0 items-center gap-1 rounded-full px-4 text-sm font-medium", dark)}><span className="truncate">{set ? setMap.get(set)?.name ?? set.toUpperCase() : "Cualquier expansión"}</span><ChevronDown size={16} strokeWidth={1.75} className="shrink-0" /></button>
          {torch === null ? <span className="size-11" /> : <Round aria-label="Luz" aria-pressed={torch} onClick={() => void light()}>{torch ? <ZapOff size={20} strokeWidth={1.75} /> : <Zap size={20} strokeWidth={1.75} />}</Round>}
        </div>

        {problem && <div role="alert" className="absolute inset-x-6 top-1/3 flex flex-col items-center gap-4 text-center"><CameraOff size={32} strokeWidth={1.5} aria-hidden="true" /><p className="max-w-xs text-sm">{problem}</p></div>}

        <div className="absolute inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] mx-auto flex max-w-md flex-col gap-4">
          <div role="status" aria-live="polite">
            {busy ? <p className="flex min-h-14 items-center justify-center gap-2 text-sm"><LoaderCircle size={18} strokeWidth={1.75} className="animate-spin" />Mirando qué carta es</p>
              : last ? <Result scan={last} quantity={outcome!.kind === "scan" ? (outcome as { quantity: number }).quantity : 1} />
              : outcome?.kind === "message" ? <p className="rounded-xl border border-input bg-(--card)/95 p-3 text-center text-sm text-foreground backdrop-blur-xl">{outcome.text}</p>
              : !ready && !problem ? <p className="flex min-h-14 items-center justify-center gap-2 text-sm"><LoaderCircle size={18} strokeWidth={1.75} className="animate-spin" />Preparando el escáner</p>
              : !problem && scans.length === 0 && <p className="flex min-h-14 items-center justify-center text-center text-sm">Pon la carta entera en la imagen y pulsa el botón.</p>}
          </div>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center">
            <Round aria-label="Elegir una foto" disabled={busy || !ready} onClick={() => file.current?.click()}><Images size={20} strokeWidth={1.75} /></Round>
            <button type="button" aria-label="Escanear" disabled={busy || !ready || !live} onClick={() => void capture()} className="shutter size-18 rounded-full border-4 border-white bg-white/25 p-1 transition-[scale,opacity] active:scale-95 disabled:opacity-40"><span className="block size-full rounded-full bg-white" /></button>
            {copies > 0 && <a href="#/escanear/revisar" className="flex h-11 items-center justify-self-end rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90">Revisar {num(copies)}</a>}
          </div>
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
      </div>
      {choosing && <SetPicker value={set} onValue={(v) => { setSet(v); setChoosing(false); }} onClose={() => setChoosing(false)} />}
    </div>
  );
}

function Result({ scan, quantity }: { scan: Scan; quantity: number }) {
  const ok = scan.state === "ready", first = scan.card ?? (scan.why === "versions" ? scan.options[0] : null), { title, detail } = scanText(scan), { setMap } = useStore();
  return (
    <div className={cn("scan-result flex items-center gap-3 rounded-xl border bg-(--card)/95 p-3 text-foreground backdrop-blur-xl", ok ? "border-primary/70" : "border-input")}>
      {scan.photo && <img src={scan.photo} alt="" className="aspect-[63/88] w-11 shrink-0 rounded-[4.75%/3.4%] object-cover" />}
      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{first ? <NumberedName card={first} /> : title}</span><span className="line-clamp-2 text-xs text-muted-foreground">{ok ? `${setMap.get(scan.card!.set_code)?.name ?? scan.card!.set_code.toUpperCase()}, ${detail}` : detail}</span></span>
      {ok ? <span className="flex shrink-0 items-center gap-1 text-sm font-medium text-primary"><Check size={18} strokeWidth={2} />{quantity > 1 ? plural(quantity, "copia", "copias") : "En la lista"}</span>
        : scan.state !== "wait" && <Button asChild className="h-10 px-3"><a href={`#/escanear/elegir-${scan.id}`}>{scan.state === "none" ? "Buscar" : "Elegir"}</a></Button>}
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
