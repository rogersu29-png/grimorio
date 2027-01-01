// node --experimental-strip-types pruebas/escaner.test.ts
// Cuándo el escáner da por vista una carta, fotograma a fotograma. Sin cámara: se le dice qué se parece a qué.
import assert from "node:assert/strict";
import { Watcher, type Glance, type Step } from "../src/lib/scan/live.ts";
import { decide, keyOf, known, languageOf, mergePrinted, mute, readPrinted, rival, type ArtHit, type Border, type Printed } from "../src/lib/scan/match.ts";
import { tongue } from "../src/lib/scan/tongue.ts";

let n = 0;
const ok = (what: string, a: unknown, b: unknown) => { n++; assert.deepEqual(a, b, what); };
const nada: Printed = { code: null, number: null, language: null, foil: null }, pie = (code: string | null, number: string | null): Printed => ({ ...nada, code, number });
const ve = (arts: Record<string, number>, printed = nada): Glance => ({ arts: Object.entries(arts).map(([id, sim]) => ({ sim, es: false, ids: [id, `${id}-otra`] })), printed, photo: new Blob([Object.keys(arts)[0]]) });
const dice = (s: Step[]) => s.map((x) => (x.kind === "card" ? `${x.kind} ${x.art}${x.last ? " fin" : ""}` : x.kind === "unsure" ? `${x.kind} ${x.looks}` : x.kind)).join(", ");
const pasa = (w: Watcher, l: (Glance | null)[]) => l.map((g) => dice(w.look(g)));
const A = ve({ a: 0.8, z: 0.4 }), B = ve({ b: 0.8, z: 0.4 }), floja = ve({ a: 0.53, z: 0.4 }), borrosa = ve({ z: 0.41, a: 0.4 });

ok("muy clara: basta un fotograma", pasa(new Watcher(), [A]), ["card a"]);
ok("clara a medias: hacen falta dos iguales", pasa(new Watcher(), [floja, floja]), ["unsure 1", "card a"]);
ok("a medias y distintas: no se decide", pasa(new Watcher(), [floja, ve({ b: 0.53, z: 0.4 }), floja]), ["unsure 1", "unsure 2", "unsure 3"]);
ok("borrosa: nunca se decide", pasa(new Watcher(), Array(12).fill(borrosa)).at(-1), "unsure 12");
ok("tres lecturas y se acaba la espera", pasa(new Watcher(), [A, A, A]), ["card a", "card a", "card a fin"]);
ok("si se retira antes, se apunta con lo que haya", pasa(new Watcher(), [A, null, null, null]), ["card a", "", "card a fin, empty", "empty"]);
ok("un tirón de la mano no la da por retirada", pasa(new Watcher(), [A, null, A]), ["card a", "", "card a"]);
ok("otra encima sin esperar: no se pierde la primera", pasa(new Watcher(), [A, B]), ["card a", "card a fin, card b"]);

const w = new Watcher();
w.look(A); w.done("a");
ok("ya apuntada: no se repite mientras siga delante", pasa(w, [A, borrosa, A, null, null, A]), ["same", "unsure 1", "same", "", "empty", "same"]);
ok("al volver de revisar tampoco", pasa(new Watcher("a"), [A]), ["same"]);
ok("después de otra, sí", (w.look(B), w.done("b"), pasa(w, [A])), ["card a"]);

const dos = new Watcher();
dos.look(A); dos.done("a");
ok("dos ilustraciones casi iguales que se turnan son la misma carta", pasa(dos, [ve({ c: 0.78, a: 0.75 }), ve({ a: 0.77, c: 0.76 }), ve({ c: 0.8, a: 0.74 })]), ["same", "same", "same"]);

const otra = new Watcher("a"), lee = (p: Printed) => { const s = otra.look(ve({ a: 0.8, z: 0.4 }, p))[0]; return s.kind === "same" ? [s.agree, s.glance.printed.code, s.glance.printed.number] : s.kind; };
ok("misma ilustración, otra edición: cuenta cuántas veces se lee", [lee(pie("M19", "314")), lee(pie(null, "314")), lee(pie("MI9", "314"))], [[1, "M19", "314"], [1, "M19", "314"], [2, "MI9", "314"]]);
ok("no se reconoce pero se lee", new Watcher().look(ve({ z: 0.41, a: 0.4 }, pie("DOM", "168"))).map((s) => s.kind), ["text"]);

ok("lo impreso: gana lo que más se repite", mergePrinted([pie("M21", "123"), pie("N21", "123"), pie("M2I", "128")]), pie("M2I", "123"));
ok("lo impreso: lo que falta no cuenta", mergePrinted([pie(null, "7"), nada, { ...nada, language: "es" }]), { ...nada, number: "7", language: "es" });
const mejor = new Watcher(); mejor.look(ve({ a: 0.65, z: 0.3 })); const paso = mejor.look(A)[0];
ok("se queda con el fotograma que más se parece", paso.kind === "card" && paso.glance.arts[0].sim, 0.8);

// Lo impreso se lee aparte y puede llegar varios fotogramas después de saber qué carta es.
const sinLeer = (arts: Record<string, number>): Glance => ({ ...ve(arts), printed: null });
const lento = new Watcher(), pasos = Array.from({ length: 31 }, () => dice(lento.look(sinLeer({ a: 0.8, z: 0.4 }))));
ok("sin nada leído todavía, espera", [pasos[0], pasos[10]], ["card a", "card a"]);
ok("pero no para siempre", pasos.includes("card a fin"), true);
const tarde = new Watcher(); tarde.look(sinLeer({ a: 0.8, z: 0.4 })); tarde.look(sinLeer({ a: 0.8, z: 0.4 }));
const llega = tarde.look(ve({ a: 0.8, z: 0.4 }, pie("DOM", "168")))[0];
ok("lo leído cuenta cuando llega", llega.kind === "card" && [llega.glance.printed.code, llega.glance.printed.number], ["DOM", "168"]);

// Las versiones de una ilustración vienen ordenadas por parecido: su nombre no puede depender de ese orden.
const hit = (sim: number, art: string, oracle: string, ids: string[]): ArtHit => ({ sim, es: false, ids, art, oracle });
ok("el nombre de una ilustración no cambia con el orden", keyOf(hit(0.8, "x", "1", ["p", "q"])) === keyOf(hit(0.7, "x", "1", ["q", "p"])), true);
ok("otra ilustración de la misma carta no le hace sombra", rival([hit(0.6, "x", "1", ["p"]), hit(0.58, "y", "1", ["q"]), hit(0.3, "z", "2", ["r"])]), 0.3);
ok("una carta distinta casi igual de parecida, sí", known([hit(0.58, "x", "1", ["p"]), hit(0.56, "y", "2", ["q"])]), false);

// Lo impreso abajo, buscado en varias tiras: las dos primeras son su sitio, y las demás, más arriba y más abajo.
const tiras = (...l: string[]) => readPrinted(l.map((text) => ({ text, sure: 0.9 })));
const v = (id: string, set_code: string, collector_number: string, year = 2020) => ({ id, set_code, collector_number, finishes: ["nonfoil"], year });
const cual = (all: ReturnType<typeof v>[], printed: Printed) => { const r = decide({ arts: [{ sim: 0.9, es: false, ids: all.map((c) => c.id) }], printed }, new Map(all.map((c) => [c.id, c])), [], { old: (c) => c.year < 2014 }); return r.kind === "sure" ? r.card.id : r.kind === "doubt" ? r.options.map((c) => c.id).join(" ") : r.kind; };
const mid = v("mid", "mid", "75"), cmm = v("cmm", "cmm", "664"), pmid = v("pmid", "pmid", "75p"), vieja = v("vieja", "isd", "19", 2011), reedicion = v("reedicion", "e19", "19", 2018);
ok("dos líneas en su sitio: igual que siempre", tiras("075/277 U", "MID·EN BILLY"), { code: "MID", number: "075", language: "en", foil: false });
ok("más abajo se lee lo que en su sitio no", cual([cmm, mid], tiras("", "", "Flashback", "075/2770", "MIDENBILYCHRIS", "MID·EN BILLY", "")), "mid");
ok("el ruido no tapa la buena", cual([mid, cmm], tiras("", "", "8207", "U0664", "CMH·EN ROWYN", "ENROWYNN", "")), "cmm");
ok("la promoción lleva lo mismo impreso: se supone la normal", cual([pmid, cmm, mid], tiras("", "", "075/277", "MID·EN BILLY", "", "", "")), "mid");
ok("si todas llevan sello, se pregunta", cual([pmid, v("pre", "pmid", "75s")], nada), "pmid pre");
ok("The List copia el número de la original", cual([v("lista", "plst", "MID-75"), mid], nada), "mid");
ok("una edición que no es ninguna de estas, leída dos veces: se pregunta", cual([mid, cmm], tiras("", "", "075/300", "XLN·EN DAN", "XLN·EN DAN", "", "")), "mid cmm");
ok("el año de una carta antigua no es el número de la reedición", cual([vieja, reedicion], tiras("019920", "")), "vieja reedicion");
ok("de las antiguas no se saca nada de lo impreso", cual([vieja, mid], tiras("019/264", "")), "vieja mid");
ok("al juntar fotogramas no se pierde lo leído en las tiras", cual([mid, cmm], mergePrinted([tiras("", "", "", "075/277", "", "", ""), tiras("", ""), tiras("", "", "", "", "MID·EN BILLY", "", "")])), "mid");

// Una carta en español no puede ser de una expansión que solo salió en inglés, si está claro que es española.
const lengua = (lead: number) => { const r = decide({ arts: [{ sim: 0.9, es: true, lead, ids: ["mid", "cmm"] }], printed: nada }, new Map([mid, cmm].map((c) => [c.id, c])), [], { spanish: new Set(["mid"]) }); return r.kind === "sure" ? r.card.id : r.kind; };
ok("idioma claro: se descarta la que no salió en español; dudoso: no", [lengua(0.09), lengua(0.01)], ["mid", "doubt"]);

// La misma ilustración con otro marco se parece bastante menos: esas versiones no se ofrecen.
const aspecto = (near: number[], printed: Printed, set?: string, sim = near[0]) => { const all = [mid, cmm, pmid], r = decide({ arts: [{ sim, es: false, ids: all.map((c) => c.id), near }], printed }, new Map(all.map((c) => [c.id, c])), [], { set }); return r.kind === "unknown" ? r.kind : `${r.kind} ${r.kind === "sure" ? r.card.id : r.options.map((c) => c.id).join(" ")}`; };
ok("una sola con ese aspecto: es esa", aspecto([0.95, 0.75, 0.7], nada), "sure mid");
ok("la normal, su promoción y una de otro marco: la normal", aspecto([0.95, 0.75, 0.95], nada), "sure mid");
ok("dos expansiones con el mismo aspecto: se pregunta", aspecto([0.95, 0.94, 0.95], nada), "doubt mid cmm pmid");
ok("con la foto peor, se deja más margen", [aspecto([0.95, 0.87, 0.6], nada), aspecto([0.6, 0.52, 0.3], nada)], ["sure mid", "doubt mid cmm"]);
ok("si lo impreso señala otra, manda lo impreso", aspecto([0.95, 0.75, 0.7], pie("CMM", "664")), "sure cmm");
ok("pero no con la mitad", aspecto([0.95, 0.75, 0.7], pie("CMM", null)), "sure mid");
ok("la expansión fijada pesa más que un parecido algo menor", [aspecto([0.95, 0.87, 0.6], nada, "cmm"), aspecto([0.95, 0.7, 0.6], nada, "cmm")], ["sure cmm", "doubt cmm"]);

// Las cartas antiguas en español: no hay imagen de ellas, y abajo no llevan el idioma.
const antigua = { ...v("ons", "ons", "41", 2002), lang: "en", id_es: "ons-es", es_image: false }, blanca = { ...v("4ed", "4ed", "100", 1995), lang: "en", id_es: "4ed-es", es_image: false }, negra = { ...v("4bb", "4bb", "100", 1995), lang: "es", id_es: "4bb", es_image: false }, inglesa = { ...v("leb", "leb", "99", 1993), lang: "en", id_es: null };
const parece = (es: boolean, lead: number): ArtHit => ({ sim: 0.8, es, lead, ids: ["x"] });
ok("sin imagen en español, el aspecto no dice el idioma", [mute(parece(false, 1.8)), mute(parece(false, 0.01)), mute(parece(false, 0.1)), mute(parece(true, 1.8))], [true, true, false, false]);
ok("entonces, el de la app; y si se lee, el que se lea", [languageOf({ arts: [parece(false, 1.8)], printed: nada }, antigua, "es"), languageOf({ arts: [parece(false, 1.8)], printed: { ...nada, language: "en" } }, antigua, "es")], ["es", "en"]);
ok("una edición que solo salió en inglés no está en español", languageOf({ arts: [parece(false, 1.8)], printed: nada }, inglesa, "es"), "en");
ok("si se parece claramente a la inglesa, es inglesa", languageOf({ arts: [parece(false, 0.1)], printed: nada }, antigua, "es"), "en");
ok("la línea del tipo", ["Criatura-Elfo", "lnstantdneo", "lnvocar Angel", "Creature-Elf", "Instant", "SummonEvilBye", "Basic Land-Forest", "Artefacto", "", "4*"].map((t) => tongue([t])), ["es", "es", "es", "en", "en", "en", "en", "es", null, null]);
const edicion = (near: number[], border: Border, language: string | null = null, usual?: string) => { const all = [blanca, negra, inglesa], r = decide({ arts: [{ sim: near[0], es: false, lead: 1.8, ids: all.map((c) => c.id), near }], printed: { ...nada, language }, border }, new Map(all.map((c) => [c.id, c])), [], { spanish: new Set(["4ed", "4bb"]), old: () => true, usual }); return r.kind === "sure" ? r.card.id : r.kind === "doubt" ? r.options.map((c) => c.id).join(" ") : r.kind; };
ok("el color del borde separa las reediciones", [edicion([0.8, 0.79, 0.79], "white"), edicion([0.8, 0.79, 0.79], "black"), edicion([0.8, 0.79, 0.79], "black", "es"), edicion([0.8, 0.79, 0.79], null, "es")], ["4ed", "4bb leb", "4bb", "4ed 4bb"]);
ok("una en español sin imagen no se descarta porque su texto sea otro", edicion([0.8, 0.62, 0.66], null), "4ed 4bb");
ok("si no se sabe el idioma, delante las que salieron en el de la app", [edicion([0.79, 0.79, 0.8], null, null, "en"), edicion([0.79, 0.79, 0.8], null, null, "es")], ["4ed 4bb leb", "4ed 4bb leb"]);
const alreves = (usual: string) => { const all = [inglesa, blanca, negra], r = decide({ arts: [{ sim: 0.8, es: false, lead: 1.8, ids: all.map((c) => c.id), near: [0.8, 0.79, 0.79] }], printed: nada }, new Map(all.map((c) => [c.id, c])), [], { spanish: new Set(["4ed", "4bb"]), usual }); return r.kind === "doubt" ? r.options.map((c) => c.id).join(" ") : r.kind; };
ok("aunque otra se parezca un poco más", [alreves("en"), alreves("es")], ["leb 4ed 4bb", "4ed 4bb leb"]);
console.log(`Escáner: ${n} comprobaciones correctas.`);
