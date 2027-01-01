import { useCallback, useEffect, useRef, useState } from "react";

function cameraProblem(e: unknown): string {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError") return "Grimorio no tiene permiso para usar la cámara. Actívalo en los ajustes de este sitio en el navegador, o elige una foto.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No se encuentra ninguna cámara. Puedes elegir una foto.";
  if (name === "NotReadableError") return "Otra aplicación está usando la cámara. Ciérrala y vuelve a intentarlo, o elige una foto.";
  return "No se ha podido abrir la cámara. Puedes elegir una foto.";
}

type Skills = MediaTrackCapabilities & { torch?: boolean; focusMode?: string[]; pointsOfInterest?: unknown };
const skills = (m: MediaStream) => (m.getVideoTracks()[0].getCapabilities?.() ?? {}) as Skills;
const canFocus = (m: MediaStream) => !!skills(m).focusMode?.some((f) => f !== "manual");
const tune = (m: MediaStream, set: object) => m.getVideoTracks()[0].applyConstraints({ advanced: [set as MediaTrackConstraintSet] });
/** La última cámara que sirvió: así no se vuelven a probar todas. */
const LENS = "grimorio_camara";

/**
 * La cámara de atrás. Muchos móviles tienen varias y a veces dan la de gran angular, que no enfoca y saca las cartas borrosas:
 * entonces se busca otra que sí enfoque.
 */
async function openCamera(width: number, height: number): Promise<MediaStream> {
  const ask = (which: MediaTrackConstraints) => navigator.mediaDevices.getUserMedia({ audio: false, video: { ...which, width: { ideal: width }, height: { ideal: height } } });
  const known = localStorage.getItem(LENS);
  if (known) try { return await ask({ deviceId: { exact: known } }); } catch (e) { if (!(e instanceof DOMException) || !["OverconstrainedError", "NotFoundError"].includes(e.name)) throw e; localStorage.removeItem(LENS); }
  let media = await ask({ facingMode: { ideal: "environment" } });
  if (canFocus(media) || !skills(media).focusMode) return media;
  const now = media.getVideoTracks()[0].getSettings().deviceId, others = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput" && d.deviceId !== now && /back|rear|environment|trasera|posterior/i.test(d.label));
  for (const d of others) {
    // Hay móviles que no dejan abrir dos a la vez.
    media.getTracks().forEach((t) => t.stop());
    try { media = await ask({ deviceId: { exact: d.deviceId } }); } catch { continue; }
    if (canFocus(media)) { localStorage.setItem(LENS, d.deviceId); return media; }
  }
  return media.active ? media : ask({ facingMode: { ideal: "environment" } });
}

/** La cámara de atrás mientras la pantalla está abierta. Se pide el tamaño que más se acerque a «width» por «height». */
export function useCamera(width: number, height: number) {
  const video = useRef<HTMLVideoElement>(null), stream = useRef<MediaStream | null>(null), turn = useRef(0);
  const [live, setLive] = useState(false), [problem, setProblem] = useState<string | null>(null), [torch, setTorch] = useState<boolean | null>(null);
  const start = useCallback(async () => {
    if (stream.current) return;
    const mine = ++turn.current;
    setProblem(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("", "NotFoundError");
      const media = await openCamera(width, height);
      // Mientras se abría, puede que la app se haya ido a segundo plano o que se haya pedido otra vez.
      if (!video.current || mine !== turn.current) { media.getTracks().forEach((t) => t.stop()); return; }
      stream.current = media;
      video.current.srcObject = media;
      await video.current.play().catch(() => undefined);
      const can = skills(media);
      if (can.focusMode?.includes("continuous")) void tune(media, { focusMode: "continuous" }).catch(() => undefined);
      setTorch(can.torch ? false : null);
      setLive(true);
    } catch (e) { if (mine === turn.current) setProblem(cameraProblem(e)); }
  }, [width, height]);
  const stop = useCallback(() => { turn.current++; stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; setLive(false); }, []);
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
  /** Enfoca en ese punto del vídeo, en tanto por uno, y luego vuelve a enfocar sola. */
  const focus = async (x: number, y: number) => {
    const media = stream.current, can = media && skills(media), one = can?.focusMode?.find((f) => f === "single-shot") ?? can?.focusMode?.find((f) => f === "continuous");
    if (!media || !one) return;
    await tune(media, { pointsOfInterest: [{ x, y }], focusMode: one }).catch(() => undefined);
    if (one === "single-shot" && can?.focusMode?.includes("continuous")) setTimeout(() => void tune(media, { focusMode: "continuous" }).catch(() => undefined), 2500);
  };
  return { video, live, problem, setProblem, torch, light, focus };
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
