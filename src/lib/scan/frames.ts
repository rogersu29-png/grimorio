/** Lado del cuadro central que se mira para saber si un fotograma está enfocado. */
const SPOT = 256;
/** Cada cuánto se mira un fotograma y cuánto tiempo sigue valiendo, en milisegundos. */
const EVERY = 90, OLD = 350;

/** Va guardando el fotograma más nítido de los últimos instantes. Mientras la carta anterior se está mirando, aquí se elige la imagen siguiente. */
export class Frames {
  private ctx = Object.assign(document.createElement("canvas"), { width: SPOT, height: SPOT }).getContext("2d", { willReadFrequently: true })!;
  private best: { image: ImageBitmap; sharp: number; at: number } | null = null;
  private asking: ((b: ImageBitmap | null) => void) | null = null;
  private last = 0; private on = true; private timer = 0;
  constructor(private video: HTMLVideoElement) { this.next(); }

  /** El mejor fotograma reciente; si no hay ninguno, el primero que llegue. null: la cámara se ha parado. */
  take(): Promise<ImageBitmap | null> {
    if (!this.on) return Promise.resolve(null);
    const b = this.best;
    this.best = null;
    if (b && performance.now() - b.at < OLD) return Promise.resolve(b.image);
    b?.image.close();
    return new Promise((ok) => { this.asking = ok; });
  }
  stop() { this.on = false; clearTimeout(this.timer); this.best?.image.close(); this.best = null; this.asking?.(null); this.asking = null; }

  private next() {
    if (!this.on) return;
    // Con un fotograma nuevo garantizado si el navegador avisa; si no, por tiempo.
    if ("requestVideoFrameCallback" in this.video) this.video.requestVideoFrameCallback(() => void this.see()); else this.timer = window.setTimeout(() => void this.see(), EVERY);
  }
  private async see() {
    const now = performance.now(), v = this.video;
    if (this.on && v.videoWidth && now - this.last >= EVERY) {
      this.last = now;
      const sharp = this.sharpness();
      if (!this.best || now - this.best.at >= OLD || sharp > this.best.sharp * 1.05) {
        const image = await createImageBitmap(v).catch(() => null);
        if (image && !this.on) image.close();
        else if (image && this.asking) { this.asking(image); this.asking = null; }
        else if (image) { this.best?.image.close(); this.best = { image, sharp, at: now }; }
      }
    }
    this.next();
  }
  /** Cuánto cambian los puntos vecinos en el centro. Solo sirve para comparar fotogramas seguidos de la misma escena. */
  private sharpness(): number {
    const v = this.video, s = Math.min(SPOT, v.videoWidth, v.videoHeight);
    this.ctx.drawImage(v, (v.videoWidth - s) / 2, (v.videoHeight - s) / 2, s, s, 0, 0, SPOT, SPOT);
    const p = this.ctx.getImageData(0, 0, SPOT, SPOT).data;
    let sum = 0;
    for (let y = 0; y < SPOT - 2; y += 2) for (let x = 0; x < SPOT - 2; x += 2) { const i = (y * SPOT + x) * 4 + 1, a = p[i] - p[i + 8], b = p[i] - p[i + SPOT * 8]; sum += a * a + b * b; }
    return sum;
  }
}
