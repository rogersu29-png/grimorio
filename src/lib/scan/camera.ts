import { useCallback, useEffect, useRef, useState } from "react";

function cameraProblem(e: unknown): string {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError") return "Grimorio no tiene permiso para usar la cámara. Actívalo en los ajustes de este sitio en el navegador, o elige una foto.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No se encuentra ninguna cámara. Puedes elegir una foto.";
  if (name === "NotReadableError") return "Otra aplicación está usando la cámara. Ciérrala y vuelve a intentarlo, o elige una foto.";
  return "No se ha podido abrir la cámara. Puedes elegir una foto.";
}

/** La cámara de atrás mientras la pantalla está abierta. Se pide el tamaño que más se acerque a «width» por «height». */
export function useCamera(width: number, height: number) {
  const video = useRef<HTMLVideoElement>(null), stream = useRef<MediaStream | null>(null);
  const [live, setLive] = useState(false), [problem, setProblem] = useState<string | null>(null), [torch, setTorch] = useState<boolean | null>(null);
  const start = useCallback(async () => {
    if (stream.current) return;
    setProblem(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("", "NotFoundError");
      const media = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: width }, height: { ideal: height } } });
      if (!video.current) { media.getTracks().forEach((t) => t.stop()); return; }
      stream.current = media;
      video.current.srcObject = media;
      await video.current.play().catch(() => undefined);
      const track = media.getVideoTracks()[0], can = (track.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { torch?: boolean; focusMode?: string[] };
      if (can.focusMode?.includes("continuous")) void track.applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] }).catch(() => undefined);
      setTorch(can.torch ? false : null);
      setLive(true);
    } catch (e) { setProblem(cameraProblem(e)); }
  }, [width, height]);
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
    return () => { document.removeEventListener("visibilitychange", onShow); stop(); };
  }, [start, stop]);
  const light = async () => {
    try { await stream.current!.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }); setTorch(!torch); } catch { setTorch(null); }
  };
  return { video, live, problem, setProblem, torch, light };
}

export const toDataUrl = (b: Blob) => new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => ok(""); r.readAsDataURL(b); });
/** Una foto del dispositivo, derecha y con el lado largo limitado. */
export async function openPhoto(f: Blob, long: number): Promise<ImageBitmap> {
  const full = await createImageBitmap(f, { imageOrientation: "from-image" }), k = Math.min(1, long / Math.max(full.width, full.height));
  if (k === 1) return full;
  const small = await createImageBitmap(full, { resizeWidth: Math.round(full.width * k), resizeHeight: Math.round(full.height * k), resizeQuality: "high" });
  full.close();
  return small;
}
