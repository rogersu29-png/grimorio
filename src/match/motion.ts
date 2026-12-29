// Movimiento de la mesa, todo en 2D. Mueve elementos que ya existen: si algo falla o no está, la partida sigue igual.
import type { Side } from "../lib/match/engine.ts";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, calm() ? Math.min(ms, 250) : ms));
export const cardEl = (id: number) => document.querySelector<HTMLElement>(`[data-card="${id}"]`);
export const seatEl = (s: Side) => document.querySelector<HTMLElement>(`[data-seat="${s}"] .m-banner`);
/** Lo que está en marcha, por su número. */
export const itemEl = (n: number) => document.querySelector<HTMLElement>(`[data-item="${n}"]`);
export const pileEl = (name: string) => document.querySelector<HTMLElement>(`[data-pile="${name}"]`);
const fx = () => document.querySelector<HTMLElement>("[data-fx]");
export interface Point { x: number; y: number }
export const middle = (e: Element): Point => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
const run = (e: Element, frames: Keyframe[], o: KeyframeAnimationOptions) => e.animate(frames, { ...o, duration: calm() ? 1 : o.duration }).finished.catch(() => undefined);

export type Rects = Map<number, DOMRect>;
export const snapshot = (): Rects => new Map([...document.querySelectorAll<HTMLElement>("[data-card]")].map((e) => [Number(e.dataset.card), e.getBoundingClientRect()]));
/** Lleva cada carta desde donde estaba hasta donde está ahora. «from» dice de dónde salen las nuevas. */
export async function glide(old: Rects, from: (id: number, e: HTMLElement) => DOMRect | undefined) {
  if (calm()) return;
  let i = 0;
  const all = [...document.querySelectorAll<HTMLElement>("[data-card]")].map((e) => {
    const id = Number(e.dataset.card), a = old.get(id) ?? from(id, e), b = e.getBoundingClientRect();
    if (!b.width) return;
    // Una ficha no viene de ningún sitio: aparece.
    if (!a?.width) return old.has(id) ? undefined : run(e, [{ transform: "scale(.5)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 260, easing: "cubic-bezier(.2,.75,.2,1)" });
    const dx = a.left + a.width / 2 - b.left - b.width / 2, dy = a.top + a.height / 2 - b.top - b.height / 2, s = a.width / b.width;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(s - 1) < 0.02) return;
    const far = Math.hypot(dx, dy) > 60;
    if (far) e.style.zIndex = "40";
    return run(e, [{ transform: `translate(${dx}px,${dy}px) scale(${s})` }, { transform: "none" }], { duration: far ? 380 : 220, delay: old.has(id) ? 0 : 60 * i++, fill: "backwards", easing: "cubic-bezier(.2,.75,.2,1)" }).then(() => { e.style.zIndex = ""; });
  });
  await Promise.all(all);
}

function add(cls: string, at: Point, text = ""): HTMLElement | null {
  const root = fx();
  if (!root) return null;
  const e = document.createElement("div");
  e.className = cls; e.textContent = text; e.style.left = `${at.x}px`; e.style.top = `${at.y}px`;
  root.append(e);
  return e;
}
/** El número que salta. */
export function pop(on: Element | null, text: string, kind: "hurt" | "good") {
  if (!on) return;
  const p = middle(on);
  // Junto al estandarte, para no tapar las vidas.
  if (on.matches(".m-banner")) p.x -= 66;
  const e = add(`m-pop ${kind}`, p, text);
  if (e) void e.animate([{ transform: "translate(-50%,-50%) scale(.5)", opacity: 0 }, { transform: "translate(-50%,-60%) scale(1.25)", opacity: 1, offset: 0.2 }, { transform: "translate(-50%,-75%) scale(1)", opacity: 1, offset: 0.65 }, { transform: "translate(-50%,-150%) scale(.95)", opacity: 0 }], { duration: 950, easing: "ease-out" }).finished.finally(() => e.remove());
}
export function impact(on: Element | null, hard = 1) {
  if (!on || calm()) return;
  const k = Math.min(10, 4 + hard);
  void run(on, [{ transform: "none", filter: "brightness(2.1)" }, { transform: `translate(${k}px,${-k / 2}px)` }, { transform: `translate(${-k}px,${k / 2}px)` }, { transform: `translate(${k / 2}px,0)`, filter: "brightness(1.2)" }, { transform: "none", filter: "none" }], { duration: 300 });
  const e = add("m-ring", middle(on));
  if (e) void e.animate([{ transform: "translate(-50%,-50%) scale(.3)", opacity: 0.95 }, { transform: `translate(-50%,-50%) scale(${1.2 + hard * 0.12})`, opacity: 0 }], { duration: 380, easing: "ease-out" }).finished.finally(() => e.remove());
}
/** Embiste, golpea y vuelve a su sitio. */
export async function lunge(from: HTMLElement | null, to: Element | null, hit: () => void, pace = 1) {
  if (!from || !to || calm()) { hit(); return wait(120); }
  const a = middle(from), b = middle(to), dx = b.x - a.x, dy = b.y - a.y, near = `translate(${dx * 0.78}px,${dy * 0.78}px) scale(1.07)`;
  from.style.zIndex = "50";
  await run(from, [{ transform: "none" }, { transform: `translate(${-dx * 0.07}px,${-dy * 0.07}px) scale(1.04)`, offset: 0.4 }, { transform: near }], { duration: 330 * pace, easing: "cubic-bezier(.45,0,.8,.35)" });
  hit();
  await run(from, [{ transform: near }, { transform: "none" }], { duration: 270 * pace, easing: "cubic-bezier(.2,.7,.3,1)" });
  from.style.zIndex = "";
}
/** Lo que lanza un hechizo hasta su objetivo. */
export async function bolt(a: Point, b: Point, color: string) {
  if (calm()) return;
  const e = add("m-bolt", a);
  if (!e) return;
  e.style.setProperty("--c", color);
  const turn = Math.atan2(b.y - a.y, b.x - a.x);
  await run(e, [{ transform: `translate(-50%,-50%) rotate(${turn}rad) scaleX(.4)` }, { transform: `translate(calc(${b.x - a.x}px - 50%),calc(${b.y - a.y}px - 50%)) rotate(${turn}rad) scaleX(1.5)` }], { duration: 280, easing: "cubic-bezier(.5,0,.9,.6)" });
  e.remove();
}
/** Se deshace. Se queda invisible hasta que la mesa se vuelve a pintar sin ella. */
export const vanish = (e: Element | null) => (e ? run(e, [{ opacity: 1, filter: "none", transform: "none" }, { opacity: 0.8, filter: "grayscale(1) brightness(.6)", transform: "scale(.97)", offset: 0.45 }, { opacity: 0, filter: "grayscale(1) brightness(.3) blur(5px)", transform: "scale(.86) translateY(12px)" }], { duration: 480, fill: "forwards", easing: "ease-in" }) : Promise.resolve());
/** Un destello en la carta que hace algo. */
export const pulse = (e: Element | null) => (e ? run(e, [{ filter: "none", transform: "none" }, { filter: "brightness(1.7)", transform: "scale(1.08)", offset: 0.4 }, { filter: "none", transform: "none" }], { duration: 300, easing: "ease-out" }) : Promise.resolve());
/** Va encogiendo hasta otro sitio y se queda allí invisible hasta que la mesa se vuelve a pintar. */
export async function fly(e: HTMLElement | null, to: Element | null) {
  if (!e || !to) return void (await vanish(e));
  const a = middle(e), b = middle(to);
  await run(e, [{ transform: "none", opacity: 1 }, { transform: `translate(${b.x - a.x}px,${b.y - a.y}px) scale(.3)`, opacity: 0.2 }], { duration: 300, fill: "forwards", easing: "cubic-bezier(.4,0,.7,.4)" });
}
