// Dibuja la caja de mazo en perspectiva: node scripts/caja.mjs
// Deja en src/assets la forma (caja-forma.svg, el cuero sin la ventana de la ilustración) y la luz, los filetes y la sombra (caja.svg), que van encima del color del cuero.
import { mkdirSync, writeFileSync } from "node:fs";

// Medidas de la caja: ancho, alto y fondo; por dónde cierra la tapa y cuánto sobresale.
const W = 100, H = 86, D = 56, LID = 58, OVER = 1.6;
// Punto de vista: girada para que se vea el lado izquierdo y desde un poco arriba. Las verticales no se inclinan.
const TURN = (24 * Math.PI) / 180, FAR = 400, EYE = 172;
const view = (u, v, w) => { const z = FAR + u * Math.sin(TURN) + w * Math.cos(TURN); return [(u * Math.cos(TURN) - w * Math.sin(TURN)) / z, (EYE - v) / z]; };
const ends = [[-OVER, H, -OVER], [W + OVER, H, -OVER], [-OVER, H, D + OVER], [W + OVER, H, D + OVER], [0, 0, 0], [W, 0, 0], [0, 0, D]].map((p) => view(...p));
const x0 = Math.min(...ends.map((p) => p[0])), x1 = Math.max(...ends.map((p) => p[0])), y0 = Math.min(...ends.map((p) => p[1])), y1 = Math.max(...ends.map((p) => p[1]));
const PAD = 5, SIZE = 200, scale = (SIZE - PAD * 2) / (x1 - x0), TALL = Math.round((y1 - y0) * scale + PAD * 2 + 6);
const at = (u, v, w) => { const [x, y] = view(u, v, w); return [PAD + (x - x0) * scale, PAD + (y - y0) * scale]; };
const f = (n) => String(Math.round(n * 100) / 100);
/** Un trazo escrito en las medidas de una cara, puesto en su sitio. */
const on = (face) => (d) => d.replace(/(-?[\d.]+)[ ,]+(-?[\d.]+)/g, (_, a, b) => at(...face(+a, +b)).map(f).join(" "));
const front = on((a, b) => [a, b, 0]), side = on((a, b) => [0, b, a]);
const lid = on((a, b) => [a, b, -OVER]), lidSide = on((a, b) => [-OVER, b, a]), top = on((a, b) => [a, H, b]);

// La lengüeta baja en el centro de la tapa y la muesca se abre arriba.
const L = -OVER, R = W + OVER;
const flap = `L 70 ${LID} C 64 ${LID} 63 ${LID - 8.5} 55 ${LID - 9} L 45 ${LID - 9} C 37 ${LID - 8.5} 36 ${LID} 30 ${LID}`;
const lidFront = `M ${L} ${H} L ${R} ${H} L ${R} ${LID} ${flap} L ${L} ${LID} Z`;
const under = `L 70 ${LID - .4} C 64 ${LID - .4} 63 ${LID - 9} 55 ${LID - 9.4} L 45 ${LID - 9.4} C 37 ${LID - 9} 36 ${LID - .4} 30 ${LID - .4}`;
const windowPath = front(`M 8 8 L 92 8 L 92 ${LID} ${flap} L 8 ${LID} Z`);
const outline = [front(`M 0 0 L ${W} 0 L ${W} ${LID} L 0 ${LID} Z`), side(`M 0 0 L ${D} 0 L ${D} ${LID} L 0 ${LID} Z`), lid(lidFront), lidSide(`M ${L} ${H} L ${D + OVER} ${H} L ${D + OVER} ${LID} L ${L} ${LID} Z`), top(`M ${L} ${L} L ${R} ${L} L ${R} ${D + OVER} L ${L} ${D + OVER} Z`)];

/** Marco de esquinas entrantes, con un rombo en cada una. */
const frame = (a, b, c, d, r) => `M ${a + r} ${b} L ${c - r} ${b} C ${c - r} ${b + r * .55} ${c - r * .55} ${b + r} ${c} ${b + r} L ${c} ${d - r} C ${c - r * .55} ${d - r} ${c - r} ${d - r * .55} ${c - r} ${d} L ${a + r} ${d} C ${a + r} ${d - r * .55} ${a + r * .55} ${d - r} ${a} ${d - r} L ${a} ${b + r} C ${a + r * .55} ${b + r} ${a + r} ${b + r * .55} ${a + r} ${b} Z`;
const gem = (a, b, s) => `M ${a - s} ${b} L ${a} ${b - s} L ${a + s} ${b} L ${a} ${b + s} Z`;
const corners = (a, b, c, d, s) => [gem(a, b, s), gem(c, b, s), gem(a, d, s), gem(c, d, s)].join(" ");
const T = LID + 4.6, B = H - 4.4, r = 4;
// El filete de la tapa rodea la muesca por arriba y sigue la lengüeta por abajo.
const lidLine = `M ${4 + r} ${T} L 29 ${T} C 37.5 ${T} 37 ${T - 8.6} 46 ${T - 8.8} L 54 ${T - 8.8} C 63 ${T - 8.6} 62.5 ${T} 71 ${T} L ${96 - r} ${T} C ${96 - r} ${T + r * .55} ${96 - r * .55} ${T + r} 96 ${T + r} L 96 ${B - r} C ${96 - r * .55} ${B - r} ${96 - r} ${B - r * .55} ${96 - r} ${B} L 68 ${B} C 63 ${B} 63 ${B - 9} 50 ${B - 9} C 37 ${B - 9} 37 ${B} 32 ${B} L ${4 + r} ${B} C ${4 + r} ${B - r * .55} ${4 + r * .55} ${B - r} 4 ${B - r} L 4 ${T + r} C ${4 + r * .55} ${T + r} ${4 + r} ${T + r * .55} ${4 + r} ${T} Z`;
const notch = `M 37 ${H} C 38 ${H - 10} 62 ${H - 10} 63 ${H} Z`;

const [fx, fy] = at(0, 0, 0), [bx] = at(W, 0, 0), [sx] = at(0, 0, D), [lx, ly] = at(L, H, L), [rx, ry] = at(R, H, L), [, fl] = at(0, LID, 0);
const line = (d, w, c, o = 1, more = "") => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"${o === 1 ? "" : ` opacity="${o}"`}${more}/>`;
const grad = (id, [ax, ay, bx2, by], stops) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f(ax)}" y1="${f(ay)}" x2="${f(bx2)}" y2="${f(by)}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a === 1 ? "" : ` stop-opacity="${a}"`}/>`).join("")}</linearGradient>`;
const BLACK = "#000", WHITE = "#fff";
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${TALL}"><defs>
${grad("oro", [sx, 0, bx, TALL], [[0, "#8f6b22"], [.22, "#d9b355"], [.4, "#fbeab4"], [.55, "#d1a743"], [.8, "#9c7526"], [1, "#d9b355"]])}
${grad("techo", [lx, ly, rx, ry - 30], [[0, WHITE, .2], [.6, WHITE, .12], [1, WHITE, .05]])}
${grad("tapa", [0, ly, 0, fl + 14], [[0, WHITE, .15], [.14, WHITE, .07], [.5, WHITE, .01], [1, BLACK, .26]])}
${grad("lado", [fx, 0, sx, 0], [[0, BLACK, .22], [1, BLACK, .55]])}
${grad("frente", [0, fl, 0, fy], [[0, BLACK, .3], [.25, BLACK, .1], [1, BLACK, .36]])}
${grad("sombra", [0, fl - 2, 0, fl + 26], [[0, BLACK, .85], [.45, BLACK, .4], [1, BLACK, 0]])}
${grad("brillo", [fx, fl, bx - 30, fy], [[0, WHITE, .2], [.3, WHITE, .05], [.31, WHITE, 0], [1, WHITE, 0]])}
<radialGradient id="suelo"><stop offset="0" stop-color="#000" stop-opacity=".62"/><stop offset=".6" stop-color="#000" stop-opacity=".3"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
<clipPath id="v"><path d="${windowPath}"/></clipPath><clipPath id="c"><path d="${outline[0]}"/></clipPath><clipPath id="s"><path d="${outline[1]}"/></clipPath></defs>
<path fill="url(#suelo)" d="M ${f(sx - 4)} ${f(at(0, 0, D)[1] - 4)} C ${f(sx + 10)} ${f(fy + 4)} ${f(fx - 6)} ${TALL} ${f(fx + 8)} ${f(TALL)} L ${f(bx + 4)} ${f(at(W, 0, 0)[1] + 6)} L ${f(bx + 4)} ${f(at(W, 0, 0)[1] - 14)} L ${f(fx)} ${f(fy - 18)} Z" opacity=".9"/>
<path fill="url(#lado)" d="${outline[1]}"/><path fill="url(#frente)" fill-rule="evenodd" d="${outline[0]} ${windowPath}"/>
<g clip-path="url(#v)"><path fill="url(#brillo)" d="${windowPath}"/>${line(windowPath, 4, BLACK, .3)}${line(windowPath, 1.6, BLACK, .45)}</g>
<g clip-path="url(#c)">${[14, 9, 5, 2].map((w) => line(front(`M ${R} ${LID} ${under} L ${L} ${LID}`), w, BLACK, .2)).join("")}</g>
<g clip-path="url(#s)">${[12, 7, 3].map((w) => line(side(`M 0 ${LID} L ${D} ${LID}`), w, BLACK, .24)).join("")}</g>
${line(front(`M 8 ${LID} L 8 8 L 92 8 L 92 ${LID}`), .9, "url(#oro)")}
${line(front(`M 4 ${LID} L 4 8 C 6.2 8 8 6.2 8 4 L 92 4 C 92 6.2 93.8 8 96 8 L 96 ${LID}`), .75, "url(#oro)", .95)}<path fill="url(#oro)" d="${front(`${gem(4.6, 4.6, 1.5)} ${gem(95.4, 4.6, 1.5)}`)}"/>
${line(side(frame(6, 5, D - 6, LID + 8, 4)), .75, "url(#oro)", .7, ' clip-path="url(#s)"')}
${line(front(`M 0 0 L 0 ${LID}`), .8, WHITE, .2)}${line(front(`M 0 0 L ${W} 0`), .9, BLACK, .5)}
<path fill="url(#lado)" d="${outline[3]}"/><path fill="url(#tapa)" d="${outline[2]}"/><path fill="url(#techo)" d="${outline[4]}"/>
${line(lidSide(frame(5, T, D - 5, B, 4)), .75, "url(#oro)", .8)}
<path fill="#050506" d="${lid(notch)}"/><path fill="#000" opacity=".5" d="${top(`M 37 ${L} C 42 7 58 7 63 ${L} Z`)}"/>${line(lid(`M 37 ${H} C 38 ${H - 10} 62 ${H - 10} 63 ${H}`), .9, WHITE, .3)}
${line(lid(lidLine), .95, "url(#oro)")}<path fill="url(#oro)" d="${lid(corners(5, T + 1, 95, B - 1, 1.5))}"/>
${line(lid(`M ${L} ${H} L 37 ${H} M 63 ${H} L ${R} ${H}`), .8, WHITE, .42)}${line(lid(`M ${L} ${H} L ${L} ${LID}`), .8, WHITE, .26)}${line(lidSide(`M ${L} ${H} L ${D + OVER} ${H}`), .6, WHITE, .24)}
${line(lid(`M ${R} ${LID + .5} ${flap.replaceAll(String(LID - 9), String(LID - 8.4))} L ${L} ${LID + .5}`), .7, WHITE, .16)}
</svg>`;
// Cada cara va en su propio trazo: juntas en uno, donde se pisan quedaría un hueco.
const shape = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${TALL}"><path fill-rule="evenodd" d="${outline[0]} ${windowPath}"/>${outline.slice(1).map((d) => `<path d="${d}"/>`).join("")}</svg>`;

mkdirSync("src/assets", { recursive: true });
const tidy = (s) => s.replace(/\n/g, "");
writeFileSync("src/assets/caja.svg", tidy(svg));
writeFileSync("src/assets/caja-forma.svg", tidy(shape));
// Lo que necesita la hoja de estilos: el alto del dibujo y dónde poner la ilustración para que llene la ventana sin asomar por debajo.
// Se inclina como el borde de abajo, desde su esquina izquierda; por arriba la tapa tapa lo que sobra.
const [bl, br, tl, tr] = [[8, 8], [92, 8], [8, LID], [92, LID]].map(([a, b]) => at(a, b, 0)), slope = (br[1] - bl[1]) / (br[0] - bl[0]), out = 1.5;
const from = Math.min(tl[1], tr[1] - (tr[0] - tl[0]) * slope) - out, to = bl[1] + out, pc = (n, of) => f(n / of * 100);
const mid = at(50, (LID + H) / 2 - 5, L);
console.log(`dibujo ${SIZE} / ${TALL}; ilustración: left ${pc(bl[0] - out, SIZE)}%, width ${pc(br[0] - bl[0] + out * 2, SIZE)}%, top ${pc(from - out * slope, TALL)}%, height ${pc(to - from, TALL)}%, skewY(${f(Math.atan(slope) * 180 / Math.PI)}deg); centro de la tapa ${pc(mid[0], SIZE)}% ${pc(mid[1], TALL)}%`);
