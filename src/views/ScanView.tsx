import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CircleHelp, Minus, Plus, ScanLine } from "lucide-react";
import { toast } from "sonner";
import { addScanned, errorText, undoScanned, type ScannedLine } from "../lib/api";
import { num, plural } from "../lib/cards";
import { download, missingFiles, readManifest, type Manifest, type PackFile } from "../lib/scan/pack";
import { guessFinish, languageOf } from "../lib/scan/match";
import { resolve } from "../lib/scan/scanner";
import { useScans, type Scan } from "../lib/scan/list";
import { useStore } from "../lib/store";
import { NumberedName } from "../components/Mana";
import { ScanCamera } from "../components/ScanCamera";
import { BoxView } from "./BoxView";
import { ScanPick, scanText } from "../components/ScanPick";
import { Button } from "../components/ui/button";
import { Empty, Notice, Progress, RowsSkeleton } from "../components/ui/display";

export function ScanView({ part }: { part: string | null }) {
  const { scans } = useScans(), scan = part?.startsWith("elegir-") ? scans.find((s) => s.id === part.slice(7)) : undefined;
  const back = useCallback(() => window.history.back(), []);
  // Un enlace a una carta que ya no está en la lista lleva a la lista.
  useEffect(() => { if (part?.startsWith("elegir-") && !scan) window.location.replace("#/escanear/revisar"); }, [part, scan]);
  if (scan) return <ScanPick key={scan.id} scan={scan} onDone={back} />;
  if (part === "revisar") return <Review />;
  const box = part?.startsWith("caja");
  return <Prepared key={box ? "caja" : "carta"}>{(m) => (box ? <BoxView manifest={m} part={part!} /> : <ScanCamera manifest={m} />)}</Prepared>;
}

/** En la lista, abajo está el botón principal: los avisos salen arriba para no taparlo. */
const TOP = "top-center" as const;
const mb = (n: number) => num(Math.max(1, Math.round(n / 1e6)));

/** La primera vez hay que descargar lo que reconoce las cartas. Después, solo lo nuevo. */
function Prepared({ children }: { children: (m: Manifest) => React.ReactNode }) {
  const [manifest, setManifest] = useState<Manifest | null>(null), [need, setNeed] = useState<PackFile[] | null>(null), [bytes, setBytes] = useState<number | null>(null), [error, setError] = useState<string | null>(null);
  const stop = useRef<AbortController | null>(null);
  const get = useCallback(async (m: Manifest, files: PackFile[], show: boolean) => {
    stop.current = new AbortController();
    if (show) setBytes(0);
    setError(null);
    try { await download(m, files, (n) => show && setBytes(n), stop.current.signal); setNeed([]); }
    catch (e) { if (!stop.current.signal.aborted) setError(errorText(e)); setNeed(await missingFiles(m)); }
    finally { setBytes(null); }
  }, []);
  const look = useCallback(async () => {
    setError(null);
    try {
      const m = await readManifest(), missing = await missingFiles(m), size = missing.reduce((n, f) => n + f.bytes, 0);
      setManifest(m);
      // Las cartas de las últimas colecciones pesan poco: se traen sin preguntar.
      if (missing.length && missing.length < m.files.length && size < 4e6) await get(m, missing, false); else setNeed(missing);
    } catch (e) { setError(errorText(e)); }
  }, [get]);
  useEffect(() => { void look(); return () => stop.current?.abort(); }, [look]);

  if (manifest && need?.length === 0) return children(manifest);
  if (error && !need) return <div className="flex flex-col gap-6"><h1>Escáner</h1><Notice>{error}<Button variant="outline" onClick={() => void look()}>Reintentar</Button></Notice></div>;
  if (!manifest || !need) return <RowsSkeleton rows={3} />;
  const total = need.reduce((n, f) => n + f.bytes, 0), first = need.length === manifest.files.length;
  return (
    <div className="scan-download flex max-w-xl flex-col gap-6">
      <h1>Escáner</h1>
      <p className="text-muted-foreground">{first ? "Ponle una carta delante a la cámara y Grimorio te dice cuál es, sin hacer foto. Todo pasa en este dispositivo: la imagen no se envía a nadie." : "Hay una versión nueva de lo que reconoce las cartas."}</p>
      {bytes === null ? <p className="text-sm text-muted-foreground">{first ? "Para eso tiene que guardar aquí" : "Hay que descargar"} {mb(total)} MB{first && ", solo la primera vez"}. Mejor con wifi.</p>
        : <div className="flex flex-col gap-2"><Progress pct={(bytes / total) * 100} label="Descarga" /><p role="status" className="text-sm text-muted-foreground">{mb(bytes)} de {mb(total)} MB</p></div>}
      {error && <Notice>{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        {bytes === null ? <Button onClick={() => void get(manifest, need, true)}>Descargar {mb(total)} MB</Button> : <Button variant="outline" onClick={() => stop.current?.abort()}>Parar</Button>}
        {bytes === null && <Button asChild variant="outline"><a href="#/coleccion">Ahora no</a></Button>}
      </div>
    </div>
  );
}

function Review() {
  const { setMap, reload, prefs } = useStore(), list = useScans(), { scans, update, remove, restore, batchFor, sentOk, set } = list, [busy, setBusy] = useState(false);
  const open = scans.filter((s) => s.state !== "ready"), ready = scans.filter((s) => s.state === "ready"), copies = ready.reduce((n, s) => n + s.quantity, 0);

  // Lo que se escaneó sin conexión se resuelve en cuanto vuelve.
  const waiting = scans.filter((s) => s.state === "wait").map((s) => s.id).join();
  useEffect(() => {
    if (!waiting) return;
    const go = async () => {
      for (const s of scans.filter((x) => x.state === "wait")) {
        try {
          const v = await resolve(s.seen!, setMap, set, prefs.language);
          update(s.id, v.kind === "sure" ? { state: "ready", card: v.card, options: v.options.slice(0, 60), finish: guessFinish(v.card, s.seen!.printed), language: languageOf(s.seen!, v.card, prefs.language), stamped: v.stamped } : v.kind === "doubt" ? { state: "pick", why: v.why, options: v.options.slice(0, 60) } : { state: "none" });
        } catch { return; }
      }
    };
    void go();
    window.addEventListener("online", go);
    return () => window.removeEventListener("online", go);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting]);

  const drop = (s: Scan) => { remove(s.id); toast("Quitada de la lista", { position: TOP, action: { label: "Deshacer", onClick: () => restore([s]) } }); };
  async function confirm() {
    const lines: ScannedLine[] = ready.map((s) => ({ card: s.card!.id, finish: s.finish, language: s.language, quantity: s.quantity })), batch = batchFor(lines), sent = ready;
    setBusy(true);
    try {
      const n = await addScanned(batch, lines);
      toast.dismiss();
      sentOk(sent.map((s) => s.id));
      await reload();
      toast.success(`${plural(n, "copia añadida", "copias añadidas")} a tu álbum`, { duration: 10_000, action: { label: "Deshacer", onClick: () => void undo(batch, sent) } });
      if (!open.length) window.location.hash = "#/coleccion/cartas";
    } catch (e) { toast.error(errorText(e), { position: TOP }); }
    finally { setBusy(false); }
  }
  async function undo(batch: string, sent: Scan[]) {
    try { await undoScanned(batch); restore(sent); await reload(); toast("Quitadas de tu álbum. Vuelven a estar en la lista."); }
    catch (e) { toast.error(errorText(e), { position: TOP }); }
  }

  if (!scans.length) return (
    <div className="flex flex-col gap-6"><h1>Revisar</h1>
      <Empty icon={<ScanLine size={32} strokeWidth={1.5} />} title="La lista está vacía" text="Aquí salen las cartas que escanees, para comprobarlas antes de añadirlas."><Button asChild><a href="#/escanear">Escanear</a></Button></Empty>
    </div>
  );
  const photo = (s: Scan) => s.photo ? <img src={s.photo} alt="" className="aspect-[63/88] w-12 shrink-0 rounded-[4.75%/3.4%] object-cover" /> : <span className="aspect-[63/88] w-12 shrink-0 rounded-[4.75%/3.4%] bg-muted" />;
  return (
    <div className="scan-review flex max-w-2xl flex-col gap-6 pb-24 md:pb-0">
      <div className="flex items-center justify-between gap-4"><h1>Revisar</h1><Button asChild variant="ghost" className="-mr-2 px-3 text-foreground"><a href="#/escanear"><Camera size={20} strokeWidth={1.75} />Seguir</a></Button></div>
      <p className="-mt-4 text-sm text-muted-foreground">Nada entra en tu álbum hasta que lo confirmes.</p>
      {open.length > 0 && <section className="open flex flex-col gap-2 rounded-lg border border-primary/60 px-4 pt-4 pb-1"><h2 className="section">Por resolver</h2><ul>{open.map((s) => {
        const { title, detail } = scanText(s), card = s.why === "versions" ? s.options[0] : null;
        return (
          <li key={s.id} className="flex items-center gap-3 border-b py-3 last:border-0">{photo(s)}
            <span className="min-w-0 flex-1"><span className="line-clamp-2 text-sm font-medium">{card ? <NumberedName card={card} /> : title}</span><span className="block text-xs text-muted-foreground">{detail}</span></span>
            <span className="flex shrink-0 flex-col items-end">{s.state !== "wait" && <Button asChild variant="outline" className="h-10 px-3"><a href={`#/escanear/elegir-${s.id}`}>{s.state === "none" && <CircleHelp size={16} strokeWidth={1.75} />}{s.state === "none" ? "Buscar" : "Elegir"}</a></Button>}
              <Button variant="ghost" className="h-9 px-2 text-xs" onClick={() => drop(s)}>Quitar</Button></span></li>
        );
      })}</ul></section>}
      {ready.length > 0 && <section className="ready flex flex-col gap-2"><h2 className="section">Listas para añadir</h2><ul>{ready.map((s) => {
        const name = s.card!.name;
        return (
          <li key={s.id} className="flex items-center gap-1 border-b last:border-0">
            <a href={`#/escanear/elegir-${s.id}`} aria-label={`Cambiar ${name}`} className="-ml-2 flex min-w-0 flex-1 items-center gap-3 rounded-md py-3 pr-1 pl-2 transition-colors hover:bg-muted/60 active:bg-muted">{photo(s)}
              <span className="min-w-0 flex-1"><span className="line-clamp-2 text-sm font-medium"><NumberedName card={s.card!} /></span><span className="block text-xs text-muted-foreground">{setMap.get(s.card!.set_code)?.name ?? s.card!.set_code.toUpperCase()}, {scanText(s).detail}</span>{s.stamped && <span className="block text-xs text-muted-foreground">¿Lleva un sello? Toca para cambiar de versión.</span>}{s.repeated && <span className="block text-xs text-primary">Escaneada más de una vez. Comprueba que son {plural(s.quantity, "copia", "copias")}.</span>}</span></a>
            <span className="-mr-2 flex shrink-0 items-center">
              <Button variant="ghost" size="icon" className="w-9 rounded-full" aria-label={`Quitar una copia de ${name}`} onClick={() => (s.quantity > 1 ? update(s.id, { quantity: s.quantity - 1 }) : drop(s))}><Minus size={16} strokeWidth={1.75} /></Button>
              <b className="min-w-5 text-center text-sm">{num(s.quantity)}</b>
              <Button variant="ghost" size="icon" className="w-9 rounded-full" aria-label={`Añadir una copia de ${name}`} disabled={s.quantity >= 99} onClick={() => update(s.id, { quantity: s.quantity + 1 })}><Plus size={18} strokeWidth={1.75} /></Button>
            </span></li>
        );
      })}</ul></section>}
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t bg-background/90 p-4 backdrop-blur-xl md:static md:border-0 md:bg-transparent md:p-0"><Button className="w-full md:w-auto" disabled={!copies || busy} onClick={() => void confirm()}>{copies ? `Añadir ${plural(copies, "copia", "copias")} a mi álbum` : "Resuelve alguna para añadirla"}</Button></div>
    </div>
  );
}
