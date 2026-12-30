// Nivel de mesa. Del 1 al 10, cómo juega el mazo: cada nivel oficial de Commander (1 a 5) partido en dos.
// Aparte, el nivel oficial más bajo que lo admite: una sola carta puede subirlo aunque el mazo siga jugando igual.
import { conTope, cuantos } from "./forja.js";
export const NOMBRES = ["Temático", "De paseo", "De tienda", "De tienda afinado", "Mejorado", "Fuerte", "Muy fuerte", "Alta potencia", "Casi de torneo", "De torneo"];
export const OFICIALES = ["Exhibition", "Battlecruiser", "Clash", "High-Power", "Unlimited"];
/** Lo que pesa cada cosa. Ajustado con 11 mazos medios de cada nivel y 181 preconstruidos (../nivel). */
export const FUERZA = { base: 0.12, rapido: 0.02, busca: 0.066, responde: 0.066, roba: 0.167, jugada: 0.103, cara: 0.0025, oficial: 0.077, oficialMana: 0.057, doble: 0.036, girada: 0.024, combo: 0.34, comboRapido: 0.6 };
/** Hasta dónde cuenta cada parte: un poco más de lo que lleva un mazo de torneo. */
export const TOPE = { rapido: 30, busca: 10, responde: 17.5, roba: 7.5 };
const CON = ["rapido", "busca", "responde", "roba"];
/** Lo que admite cada nivel oficial. */
export const LIMITES = [null, { of: 0, mana: 0, dos: false, turnos: 1, tierras: false }, { of: 0, mana: 0, dos: false, turnos: 1, tierras: false }, { of: 3, mana: 0, dos: false, turnos: 1, tierras: false }, { of: 6, mana: 3, dos: true, turnos: 99, tierras: false }, { of: 99, mana: 99, dos: true, turnos: 99, tierras: true }];
export function medidor(m, n) { const g = new Map(); for (const [k, l] of Object.entries(n.oficial))
    for (const i of l)
        g.set(i, k); return { m, grupo: g, gratis: new Set(n.gratis), sinTierras: new Set(n.sinTierras), turnos: new Set(n.turnos), tutor: m.papel.get("tutor"), responde: ["anula", "elimina_criatura", "elimina_otro", "rebote"].map((x) => m.papel.get(x)) }; }
/** Lo que aporta una carta a cada parte de la fuerza, sin pesar. */
function aporte(q, c, ident) {
    const mv = q.gratis.has(c.i) ? Math.min(c.mv, 1) : c.mv, por = (a, b, d, e) => (mv <= 1 ? a : mv === 2 ? b : mv === 3 ? d : e);
    if (c.tierra)
        return { rapido: 0, busca: 0, responde: 0, roba: 0, jugada: 0, tierras: c.basica ? 0 : (cuantos(ident) >= 2 && cuantos(c.colores & ident) >= 2 && !c.girada ? FUERZA.doble : 0) - (c.girada ? FUERZA.girada : 0) };
    return { rapido: c.usos[0] >= 0.5 ? (mv === 0 ? 2 : por(1.6, 1, 0.4, 0.1)) * (c.usos[0] >= 1 ? 1 : 0.6) * (c.mana > 1 && mv <= 2 ? 1.5 : 1) : 0, busca: (c.papeles.get(q.tutor) ?? 0) >= 2 ? por(1.4, 1.2, 0.8, 0.4) : 0, responde: q.responde.some((p) => (c.papeles.get(p) ?? 0) >= 2) ? (q.gratis.has(c.i) ? 2 : por(1.4, 1, 0.5, 0.2)) : 0, roba: c.usos[1] >= 1 ? por(1, 1, 0.7, 0.35) : 0, jugada: c.fama, tierras: 0 };
}
/** Los puntos de fuerza que suma una carta. */
export function puntos(q, c, ident) { const a = aporte(q, c, ident), g = q.grupo.get(c.i), F = FUERZA; return a.rapido * F.rapido + a.busca * F.busca + a.responde * F.responde + a.roba * F.roba + a.jugada * F.jugada + a.tierras + (c.tierra ? 0 : -(c.mv - 3) * F.cara) + (g ? F.oficial + (g === "mana" ? F.oficialMana : 0) : 0); }
/** Empuja un mazo hacia arriba (mu > 0) o hacia abajo. Hacia arriba no cuentan las que nadie juega. */
export function empujar(q, ident, mu) {
    const n = q.m.cartas.length, partes = CON.map(() => new Float32Array(n)), extra = new Float64Array(n), F = FUERZA;
    for (const c of q.m.cartas) {
        if (c.tierra || c.ident & ~ident)
            continue;
        const f = mu > 0 ? Math.max(0, Math.min(1, (c.fama - 0.05) / 0.25)) : 1;
        if (!f)
            continue;
        const a = aporte(q, c, ident), g = q.grupo.get(c.i);
        CON.forEach((k, j) => { partes[j][c.i] = a[k] * f; });
        extra[c.i] = mu * f * (a.jugada * F.jugada - (c.mv - 3) * F.cara + (g ? F.oficial + (g === "mana" ? F.oficialMana : 0) : 0));
    }
    return { extra, empuje: { partes, pesos: CON.map((k) => mu * F[k]), topes: CON.map((k) => TOPE[k]) } };
}
/** Referencias para las barras: [mazo de tienda, mazo de torneo]. */
const REF = { rapido: [9.4, 26], busca: [0, 9], responde: [4.8, 15.5], roba: [4, 6.5], jugada: [0.28, 0.45], tierras: [-0.02, 0.62] };
export function medir(q, jefes, mazo, combos) {
    const { m } = q, C = (i) => m.cartas[i], ident = jefes.reduce((n, i) => n | C(i).ident, 0), suma = { rapido: 0, busca: 0, responde: 0, roba: 0, jugada: 0, tierras: 0 };
    let fuerza = FUERZA.base, n = 0, total = 0;
    const suben = [], oficiales = [], turnos = [], sin = [];
    // El comandante no puntúa, pero sí cuenta para las normas.
    for (const [i, k] of [...[...mazo].map(([i, k]) => [i, k, 1]), ...jefes.map((i) => [i, 1, 0])]) {
        const c = C(i);
        if (q.grupo.has(i))
            oficiales.push({ carta: i, grupo: q.grupo.get(i) });
        if (q.turnos.has(i))
            turnos.push(i);
        if (q.sinTierras.has(i))
            sin.push(i);
        if (mazo.has(i) && !jefes.includes(i)) {
            const a = aporte(q, c, ident), p = puntos(q, c, ident);
            for (const x in a)
                suma[x] += a[x] * k;
            fuerza += p * k;
            total += k;
            if (!c.tierra)
                n += k;
            if (!c.basica)
                suben.push({ carta: i, puntos: p });
        }
    }
    if (cuantos(ident) < 2) {
        suma.tierras += 9 * FUERZA.doble;
        fuerza += 9 * FUERZA.doble;
    }
    if (total && total < 90)
        fuerza = FUERZA.base + ((fuerza - FUERZA.base) * 99) / total; // un mazo a medias se mide como si estuviera entero
    const dos = combos.filter((c) => c.dos), tres = combos.filter((c) => !c.dos && c.cartas.length > 2);
    fuerza += FUERZA.combo * (Math.min(2, dos.length) + 0.4 * Math.min(2, tres.length));
    // Pasado el tope de cada parte, lo de más casi no cuenta.
    for (const k of CON) {
        const x = total && total < 90 ? (suma[k] * 99) / total : suma[k];
        fuerza -= FUERZA[k] * (x - conTope(x, TOPE[k]));
    }
    // Un combo barato que gana o da maná sin fin pesa bastante más, y más aún si se puede ir a buscar.
    const barato = dos.filter((c) => (c.gana || c.da === "mana") && c.cartas.reduce((x, i, k) => x + Math.min(...[i, ...(c.otras[k] ?? [])].map((j) => (jefes.includes(j) ? 0 : C(j).mv))), 0) <= 8), repuesto = barato.reduce((x, c) => x + c.otras.flat().length, 0);
    if (barato.length)
        fuerza += FUERZA.comboRapido * Math.min(2, barato.length) + 0.05 * Math.min(8, suma.busca) + 0.12 * Math.min(4, repuesto);
    const normas = [], pon = (minimo, texto, cartas) => normas.push({ minimo, texto, cartas }), mana = oficiales.filter((x) => x.grupo === "mana").map((x) => x.carta), of = oficiales.map((x) => x.carta), pl = (k, a, b) => (k === 1 ? a : `${k} ${b}`);
    if (of.length)
        pon(of.length > 6 ? 5 : of.length > 3 ? 4 : 3, `Lleva ${pl(of.length, "una carta", "cartas")} de la lista oficial de las que cambian la partida`, of);
    if (mana.length)
        pon(mana.length > 3 ? 5 : 4, `Lleva ${pl(mana.length, "una carta", "cartas")} de maná rápido de la lista oficial`, mana);
    if (dos.length)
        pon(4, `Lleva ${pl(dos.length, "un combo", "combos")} de dos cartas`, [...new Set(dos.flatMap((c) => c.cartas))]);
    if (turnos.length > 1 || combos.some((c) => c.da === "turnos"))
        pon(4, "Puede jugar varios turnos seguidos", turnos.length ? turnos : combos.find((c) => c.da === "turnos").cartas);
    if (sin.length)
        pon(5, "Puede dejar a la mesa sin tierras", sin);
    normas.sort((a, b) => b.minimo - a.minimo);
    const minimo = normas[0]?.minimo ?? 1, f = Math.max(1, Math.min(10, fuerza)), nivel = Math.round(f);
    const partes = Object.keys(suma).map((x) => { const dato = x === "jugada" ? suma[x] / Math.max(1, n) : total && total < 90 ? (suma[x] * 99) / total : suma[x], [a, b] = REF[x]; return { clave: x, dato, nota: Math.max(0.3, Math.min(10, 3 + ((dato - a) / (b - a)) * 6.5)) }; });
    return { nivel, fuerza: f, minimo, oficial: Math.max(minimo, Math.ceil(nivel / 2)), normas, partes, suben: suben.sort((a, b) => b.puntos - a.puntos).slice(0, 8), oficiales };
}
