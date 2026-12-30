// node --experimental-strip-types pruebas/creador.test.ts
// El creador de mazos: cien cartas legales, dentro de los colores y del dinero, y solo con las propias si se pide. Usa las cartas que lleva la app.
import "./ts.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LEVELS, OFFICIAL } from "../src/lib/forge/levels.ts";
import { NOMBRES, OFICIALES } from "../src/lib/forge/engine/nivel.js";
import type { Api, Improved, Made, Owned, Ready, Wish } from "../src/lib/forge/types.ts";

let n = 0;
const ok = (what: string, a: unknown, b: unknown = true) => { n++; assert.deepEqual(a, b, what); };
// El motor vive en un hilo del navegador: aquí se le habla igual, con mensajes.
const port = globalThis as unknown as { self: unknown; postMessage: (r: { id: number; ok?: unknown; bad?: string }) => void; onmessage: (e: { data: unknown }) => void };
port.self = globalThis;
const waiting = new Map<number, (r: { ok?: unknown; bad?: string }) => void>();
port.postMessage = (r) => waiting.get(r.id)!(r);
await import("../src/lib/forge/forger.ts");
let id = 0;
const ask = <K extends keyof Api>(what: K, given: Api[K]["with"]) => new Promise<Awaited<Api[K]["gives"]>>((yes, no) => { waiting.set(++id, (r) => (r.bad ? no(new Error(r.bad)) : yes(r.ok as never))); port.onmessage({ data: { id, do: what, with: given } }); });
const file = (f: string) => { const b = readFileSync(new URL(`../public/creador/${f}`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer; };
const open = (prices: ArrayBuffer | null = null) => ask("open", { cards: file("cartas.dat"), support: file("apoyo.dat"), keys: file("claves.dat"), prices });
const WISH: Wish = { style: "equilibrado", themes: [], budget: null, cardMax: null, avoid: [], noCombos: false, onlyMine: false, level: null, no: [], keep: [], add: [], seed: 7 };

const ready: Ready = await open(), lead = (name: string) => ready.leads.find((l) => l.n === name)!;
ok("sin precios del día lo dice", ready.fresh, false);
ok("hay comandantes, temas y mazos de tienda", ready.leads.length > 2000 && ready.themes.length > 100 && ready.precons.length > 150);

/** Lo que tiene que cumplir cualquier mazo de Commander. */
const legal = (name: string, z: Made | Improved) => {
  ok(`${name}: cien cartas`, z.cards.reduce((s, c) => s + c.copies, 0), 100);
  ok(`${name}: ninguna repetida`, z.cards.filter((c) => c.copies > 1 && !c.basic).length + z.cards.length - new Set(z.cards.map((c) => c.i)).size, 0);
  ok(`${name}: dentro de los colores`, z.cards.filter((c) => [...c.colors].some((x) => !z.chiefs.some((l) => l.colors.includes(x)))).map((c) => c.n), []);
  ok(`${name}: tierras razonables`, z.shape.lands >= 32 && z.shape.lands <= 42);
};
const names = ["Krenko, Mob Boss", "Atraxa, Praetors' Voice", "Talrand, Sky Summoner", "Kozilek, the Great Distortion", "The Ur-Dragon"];
for (const name of names) legal(name, await ask("make", { lead: lead(name).i, wish: WISH, owned: [] }));

const krenko = lead("Krenko, Mob Boss").i;
{
  const z = await ask("make", { lead: krenko, wish: { ...WISH, budget: 5000, cardMax: 400 }, owned: [["Krenko, Mob Boss", 1], ["Sol Ring", 2]] });
  legal("con dinero", z);
  ok("no se pasa de lo que se puede gastar", z.missing <= 5000 && z.cards.every((c) => c.mine || c.basic || c.price <= 400));
  ok("cuenta con las que se tienen", z.cards.filter((c) => c.mine).map((c) => c.n).includes("Sol Ring"));
  ok("la compra suma lo que falta", z.shopping.at(-1)!.sum, z.missing);
  ok("la compra no lleva lo que ya se tiene", z.shopping.some((c) => c.n === "Sol Ring" || c.n === "Krenko, Mob Boss"), false);
  ok("sin combos de dos cartas que nadie ha pedido", z.combos.filter((c) => c.two), []);
  const other = z.cards.find((c) => c.use === "quita")!, w = await ask("make", { lead: krenko, wish: { ...WISH, budget: 5000, no: [other.i], keep: z.cards.filter((c) => c !== other && !c.basic && c.use !== "comandante").map((c) => c.i) }, owned: [] });
  ok("cambiar una carta deja las demás", w.cards.some((c) => c.i === other.i) === false && z.cards.filter((c) => !c.basic && w.cards.some((x) => x.i === c.i)).length >= z.cards.filter((c) => !c.basic).length - 3);
}
{
  const z = await ask("make", { lead: krenko, wish: WISH, owned: [] });
  ok("si falta el comandante, se compra primero", z.shopping[0].n, "Krenko, Mob Boss");
}
{
  // Una colección con trescientas cartas rojas o sin color y poco más.
  const all = await ask("make", { lead: krenko, wish: WISH, owned: [] }), more = await ask("make", { lead: krenko, wish: { ...WISH, style: "agresivo", no: all.cards.filter((c) => !c.basic && c.i !== krenko).map((c) => c.i) }, owned: [] });
  const own: Owned = [...all.cards, ...more.cards].filter((c) => !c.basic).map((c) => [c.n, 1]), z = await ask("make", { lead: krenko, wish: { ...WISH, onlyMine: true }, owned: own });
  legal("solo mías", z);
  ok("solo con cartas propias", [z.missing, z.shopping.length, z.cards.filter((c) => !c.basic && !own.some(([x]) => x === c.n)).length], [0, 0, 0]);
  ok("los comandantes propuestos son de los que se tienen", (await ask("leads", { colors: null, wish: { ...WISH, onlyMine: true }, owned: own })).every((l) => own.some(([x]) => x === l.n)));
}
{
  const l = await ask("leads", { colors: "UB", wish: { ...WISH, themes: ["zombie"].filter((k) => ready.themes.some((t) => t.key === k)) }, owned: [] });
  ok("comandantes de los colores pedidos", l.length > 0 && l.every((x) => [...x.colors].every((c) => "UB".includes(c))));
}
{
  const u = await ask("understand", "Zombis, sin contrahechizos ni combos, hasta 50 €");
  ok("entiende lo escrito", [u.budget, u.noCombos, u.avoid.includes("anula"), u.themes.length > 0], [5000, true, true, true]);
}
{
  const p = ready.precons[0], z = await ask("improve", { from: { precon: p.id }, wish: { ...WISH, budget: 2000 }, owned: [], changes: 10 }) as Improved;
  legal("de tienda", z);
  ok("cambios pedidos y dinero", z.swaps.filter((s) => !s.fix).length <= 10 && z.spent <= 2000);
  ok("lo que cuesta es la suma de los cambios", z.swaps.reduce((s, x) => s + (x.mine ? 0 : Math.max(0, x.price)), 0), z.spent);
  const keep = z.swaps.find((s) => s.out && !s.fix)!.out!, w = await ask("improve", { from: { precon: p.id }, wish: { ...WISH, budget: 2000, keep: [keep.i] }, owned: [], changes: 10 }) as Improved;
  ok("«no la quites» se respeta", w.swaps.some((s) => s.out?.i === keep.i), false);
}
{
  // Un mazo propio con una carta repetida, otra de otro color y otra que la app no conoce.
  const z = await ask("make", { lead: krenko, wish: { ...WISH, budget: 3000 }, owned: [] }), mine = z.cards.filter((c) => c.use !== "comandante"), drop = mine.filter((c) => !c.basic).slice(0, 3);
  const cards: Owned = [...mine.filter((c) => !drop.includes(c)).map((c): [string, number] => [c.n, c.copies]), ["Counterspell", 1], ["Carta que no existe", 1], [mine.find((c) => !c.basic && !drop.includes(c))!.n, 1]];
  const r = await ask("improve", { from: { chiefs: ["Krenko, Mob Boss"], cards }, wish: { ...WISH, budget: 2000 }, owned: [], changes: 5 }) as Improved;
  ok("quita la de otro color y la repetida", r.swaps.filter((s) => s.fix && s.out).length >= 2 && r.swaps.some((s) => s.fix && s.out?.n === "Counterspell"));
  ok("cuenta la que no conoce y no la toca", r.cards.reduce((s, c) => s + c.copies, 0) === 99 && r.warnings.some((w) => w.startsWith("No conozco una")));
  ok("sin comandante conocido lo dice", (await ask("improve", { from: { chiefs: ["Nadie"], cards }, wish: WISH, owned: [], changes: 5 })).kind, "no-lead");
}
{
  // Precios del día: 6 bytes de la carta y 4 del precio.
  const keys = new Uint8Array(file("claves.dat")), row = (i: number, cents: number) => { const b = new Uint8Array(10); b.set(keys.subarray(i * 6, i * 6 + 6)); new DataView(b.buffer).setInt32(6, cents); return b; };
  const before = (await ask("make", { lead: krenko, wish: WISH, owned: [] })).cards.filter((c) => c.price >= 200 && c.i !== krenko), [up, fake] = before;
  const again = await open(Uint8Array.from([...row(up.i, up.price * 2), ...row(fake.i, 2)]).buffer);
  const z = await ask("make", { lead: krenko, wish: { ...WISH, add: [up.i, fake.i] }, owned: [] }), price = (i: number) => z.cards.find((c) => c.i === i)?.price;
  ok("usa el precio de hoy", [again.fresh, price(up.i)], [true, up.price * 2]);
  ok("un desplome imposible no cuenta", price(fake.i), fake.price);
}
{
  // Nivel de mesa: diez propios y los cinco oficiales.
  ok("la pantalla y el motor llaman igual a los niveles", [LEVELS, OFFICIAL], [NOMBRES, OFICIALES]);
  const short = (z: Made | Improved) => z.warnings.some((w) => w.includes("se queda en el nivel")), said = (z: Made | Improved, want: number) => z.level.level === want || short(z), allowed = (z: Made | Improved, want: number) => z.level.rules.every((r) => r.floor <= Math.ceil(want / 2));
  for (const [name, level, budget] of [["Krenko, Mob Boss", 2, 5000], ["Talrand, Sky Summoner", 4, 5000], ["Atraxa, Praetors' Voice", 6, null], ["The Ur-Dragon", 8, null], ["Krenko, Mob Boss", 10, 3000]] as [string, number, number | null][]) {
    const z = await ask("make", { lead: lead(name).i, wish: { ...WISH, budget, level }, owned: [] });
    legal(`nivel ${level}`, z);
    ok(`nivel ${level}: llega o lo dice`, said(z, level));
    ok(`nivel ${level}: no lleva nada que sus normas no admitan`, allowed(z, level));
    ok(`nivel ${level}: dentro del dinero`, budget === null || z.missing <= budget);
  }
  const z = await ask("make", { lead: krenko, wish: { ...WISH, level: 9, noCombos: true }, owned: [] });
  ok("sin combos, tampoco para subir de nivel", z.combos.filter((c) => c.two), []);
  const low = await ask("make", { lead: krenko, wish: { ...WISH, level: 2 }, owned: [] }), other = low.cards.find((c) => !c.basic && c.use !== "comandante" && c.use !== "tierra")!, w = await ask("make", { lead: krenko, wish: { ...WISH, level: 2, no: [other.i], keep: low.cards.filter((c) => c !== other && !c.basic && c.use !== "comandante").map((c) => c.i) }, owned: [] });
  ok("cambiar una carta no mueve el nivel", Math.abs(w.level.level - low.level.level) <= 1 && allowed(w, 2));
  const p = ready.precons.find((x) => x.name === "Squirreled Away") ?? ready.precons[0], shop = (level: number | null, changes: number) => ask("improve", { from: { precon: p.id }, wish: { ...WISH, level }, owned: [], changes }) as Promise<Improved>;
  const same = await shop(null, 10), up = await shop(6, 20), down = await shop(2, 20);
  ok("sin pedir nivel, también lo dice", same.level.level >= 1 && same.level.level <= 10 && same.level.parts.length === 6);
  ok("sube y baja un mazo de tienda", [said(up, 6), said(down, 2), up.level.level > up.levelBefore.level, down.level.level < down.levelBefore.level], [true, true, true, true]);
  legal("de tienda, subido", up); legal("de tienda, bajado", down);
  ok("cambia como mucho lo que se le deja", [up, down].every((x) => x.swaps.length <= 20));
  const strong = [...z.cards.filter((c) => c.use !== "comandante").map((c): [string, number] => [c.n, c.copies])], mild = await ask("improve", { from: { chiefs: ["Krenko, Mob Boss"], cards: strong }, wish: { ...WISH, level: 4 }, owned: [], changes: 40 }) as Improved;
  ok("al bajar quita lo que ese nivel no admite", said(mild, 4) && allowed(mild, 4) && mild.levelBefore.level > mild.level.level);
  const u = await ask("understand", "Zombis, nivel 7");
  ok("entiende el nivel escrito", [u.level, u.doubts], [7, []]);
}
{
  const t = await ask("texts", file("textos.dat"));
  ok("cada carta dice qué hace", typeof t[krenko] === "string" && t[krenko].length > 10);
}
console.log(`${n} comprobaciones correctas`);
