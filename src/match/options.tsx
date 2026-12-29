// Lo que se elige de la partida y se recuerda en este aparato, con sus mandos.
import slate from "./img/mesa-pizarra.webp";
import wood from "./img/mesa-madera.webp";
import felt from "./img/mesa-pano.webp";
import parchment from "./img/mesa-pergamino.webp";

export const MATS = [{ id: "bordado", name: "Bordado", img: "" }, { id: "pizarra", name: "Pizarra", img: slate }, { id: "madera", name: "Madera", img: wood }, { id: "pano", name: "Paño", img: felt }, { id: "pergamino", name: "Pergamino", img: parchment }] as const;
export interface Options { /** Un mazo de la casa o el número de uno propio. */ deck: string; first: "me" | "foe" | "random"; /** Partida guiada: consejos y explicación de cada combate. */ guide: boolean; /** Robar sin tocar la biblioteca. */ autoDraw: boolean; /** Parar siempre al acabar el turno del rival. */ stopEnd: boolean; mat: (typeof MATS)[number]["id"] }
const KEY = "grimorio_partida";
export const BASE: Options = { deck: "bosque", first: "random", guide: true, autoDraw: true, stopEnd: false, mat: "bordado" };
export const load = (): Options => { try { const { v, ...o } = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Options> & { v?: number }; return { ...BASE, ...o, ...(v !== 2 && { autoDraw: BASE.autoDraw }) }; } catch { return BASE; } };
export const keep = (o: Options) => { try { localStorage.setItem(KEY, JSON.stringify({ ...o, v: 2 })); } catch { /* Sin sitio: solo se pierde el recuerdo. */ } };
/** Para las pruebas: con semilla=N en la dirección sale siempre la misma partida. */
export const fixed = Number(new URLSearchParams(location.hash.slice(1)).get("semilla") ?? new URLSearchParams(location.search).get("semilla")) || 0;
export const die = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n;

export function Choice<T extends string>({ label, value, onValue, options }: { label: string; value: T; onValue: (v: T) => void; options: [T, string][] }) {
  return <div className="m-choice" role="group" aria-label={label}>{options.map(([id, t]) => <button key={id} type="button" aria-pressed={value === id} onClick={() => onValue(id)}>{t}</button>)}</div>;
}
export const Mats = ({ value, onValue }: { value: Options["mat"]; onValue: (v: Options["mat"]) => void }) => <div className="m-mats" role="group" aria-label="Fondo de la mesa">{MATS.map((x) => <button key={x.id} type="button" aria-pressed={value === x.id} aria-label={x.name} title={x.name} onClick={() => onValue(x.id)} style={x.img ? { backgroundImage: `url("${x.img}")` } : undefined} />)}</div>;
export const Switch = ({ on, set, title, text }: { on: boolean; set: (v: boolean) => void; title: string; text: string }) => <button type="button" role="switch" aria-checked={on} className="m-switch" onClick={() => set(!on)}><span><b>{title}</b><small>{text}</small></span><i aria-hidden="true" /></button>;
