// Crea mazos de Commander a partir de la base de cartas. Sin dependencias: sirve igual en la app, en una página o en un programa.
//
// Cómo decide, en corto:
//   1. Mira qué busca y qué da el comandante (o lo que pida la persona) y elige los dos o tres ejes del mazo.
//   2. Puntúa cada carta por lo que aporta a esos ejes, por cuánto se juega y por el uso que cubre (maná, robo, quitar, barrer, proteger, rematar).
//   3. Llena el mazo de una en una, siempre con la que más suma a lo que ya hay: la décima carta de maná vale menos que la segunda.
//   4. Lo rehace muchas veces: quita un puñado, vuelve a llenar, y se queda con el cambio solo si mejora. El presupuesto no se pasa nunca.
//   5. Calcula las tierras, las reparte por colores y prueba manos para ver si arranca.
export const USOS = ["rampa", "robo", "quita", "barrido", "protege", "recupera", "remate"];
export const USO_ES = { rampa: "Acelerar el maná", robo: "Robar cartas", quita: "Quitar amenazas", barrido: "Limpiar la mesa", protege: "Proteger", recupera: "Recuperar del cementerio", remate: "Rematar" };
/** Qué papeles de la base cuentan para cada uso, y cuánto. */
const DE_PAPEL = {
    rampa: { rampa: 1, ritual: 0.5 }, robo: { robo: 1, repone: 0.5, seleccion: 0.5, tutor: 0.5 }, quita: { elimina_criatura: 1, elimina_otro: 1, anula: 1, control_robo: 1, rebote: 0.5, edicto: 0.7 },
    barrido: { barrido: 1 }, protege: { protege: 1 }, recupera: { recupera: 1, reanima: 1 }, remate: { remate: 1, refuerzo_grupo: 1, drenaje: 1, gana: 1, combate_extra: 1 },
};
const BASICA_ES = { Plains: "Llanura", Island: "Isla", Swamp: "Pantano", Mountain: "Montaña", Forest: "Bosque", Wastes: "Páramo" };
/** Temas que se cumplen con ser de ese tipo: un instantáneo cualquiera ya es un hechizo. */
const DE_TIPO = new Set(["hechizos", "artefactos", "encantamientos", "legendarias", "historicas", "fuerza_grande", "criaturas", "no_criatura", "multicolor", "incoloras", "coste_alto", "vehiculos", "sagas"]);
export function abrir(datos) {
    const papel = new Map(datos.papeles.map((p, k) => [p, k])), tema = new Map(datos.temas.map((t, k) => [t, k])), LN = Math.log(33000), dan = new Int32Array(datos.temas.length), buscan = new Int32Array(datos.temas.length);
    const cartas = datos.cartas.map((f, i) => {
        const papeles = new Map(f[13].map((x) => [x >> 2, x & 3])), da = new Map(), busca = new Map(), usos = new Float32Array(USOS.length);
        for (const x of f[14]) {
            const k = x >> 2, w = !(k & 1) && (x & 3) === 1 && DE_TIPO.has(datos.temas[k >> 1]) ? 2 : x & 3;
            ((k & 1) ? busca : da).set(k >> 1, w);
            if (w >= 2 || DE_TIPO.has(datos.temas[k >> 1]))
                (k & 1 ? buscan : dan)[k >> 1]++;
        }
        USOS.forEach((u, k) => { for (const [p, v] of Object.entries(DE_PAPEL[u]))
            if ((papeles.get(papel.get(p)) ?? 0) >= 2)
                usos[k] = Math.max(usos[k], v); });
        const m = f[10], basica = !!(m & 32);
        return { i, id: f[0], nombre: f[1], es: (basica && BASICA_ES[f[1]]) || f[2] || f[1], coste: f[3], mv: f[4], ident: f[5], tipo: f[6], simbolos: f[7], colores: f[8], mana: f[9], tierra: !!(m & 1), girada: !!(m & 2), lider: !!(m & 4), varias: !!(m & 8), dorsoTierra: !!(m & 16), basica: !!(m & 32), aMedias: !!(m & 128), puesto: f[11], precio: f[12], papeles, da, busca, resumen: f[17] ?? "", fama: f[11] ? Math.max(0, 1 - Math.log(f[11]) / LN) : 0, usos };
    });
    const basicas = ["Plains", "Island", "Swamp", "Mountain", "Forest"].map((n) => cartas.findIndex((c) => c.nombre === n));
    return { datos, cartas, tema, papel, basicas, dan, buscan };
}
export const COLORES = "WUBRG";
export const bits = (s) => [...s.toUpperCase()].reduce((n, x) => n | (COLORES.includes(x) ? 1 << COLORES.indexOf(x) : 0), 0);
export const letras = (n) => [...COLORES].filter((_, k) => n & (1 << k)).join("");
export const cuantos = (n) => { let k = 0; for (let x = n; x; x &= x - 1)
    k++; return k; };
export function dado(semilla) { let a = (semilla ^ 0x9e3779b9) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** Metas por estilo: [mínimo sano, tope útil]. Salen de medir 186 preconstruidos y de las proporciones habituales. */
export const METAS = {
    agresivo: { rampa: [8, 11], robo: [8, 11], quita: [6, 9], barrido: [1, 2], protege: [3, 6], recupera: [0, 4], remate: [8, 14] },
    equilibrado: { rampa: [10, 12], robo: [10, 13], quita: [8, 11], barrido: [2, 4], protege: [2, 5], recupera: [1, 5], remate: [7, 12] },
    control: { rampa: [10, 13], robo: [11, 15], quita: [11, 15], barrido: [4, 6], protege: [2, 5], recupera: [1, 5], remate: [4, 8] },
};
/** Reparto por coste (0-1, 2, 3, 4, 5, 6 o más) de cada 60 cartas que no son tierra. */
export const CURVA = { agresivo: [11, 18, 15, 9, 5, 2], equilibrado: [8, 16, 15, 11, 6, 4], control: [8, 17, 14, 10, 6, 5] };
/** Cambio en la curva cuando el mazo va de cartas caras (dragones) o el comandante las abarata. */
const CARO = [-1, -3, -2, 0, 4, 5];
/** Temas que no hacen un mazo por sí solos. */
const NO_EJE = new Set(["delito", "no_criatura", "multicolor", "incoloras", "coste_alto", "fuerza_pequena", "historicas", "girar", "azar", "mana", "biblioteca", "criaturas", "proteccion", "comandante", "mano_llena", "mano_vacia", "perder_vida", "muchos_hechizos", "sacar"]);
/** Lo que casi cualquier carta da de paso: por sí solo no dice de qué va un comandante. */
const DE_PASO = { robar: 0.35, ganar_vida: 0.6, dano_directo: 0.6, exilio: 0.4, llegada: 0.3, descartar: 0.5, cementerio: 0.7, vuelo: 0.3, evasion: 0.3, tesoros: 0.8 };
/** Ajustados con la mitad de los preconstruidos y comprobados con la otra mitad (validar.ts). */
export const PESOS = { eje: 1.4, fama: 3.8, uso: 1.6, curva: 0.5, cruce: 0.7 };
/** Una carta del tema que casi nadie juega suele tener truco: su aportación cuenta menos. */
export const probada = (c, k) => 1 - k + k * 2 * c.fama;
export const casilla = (mv) => (mv <= 1 ? 0 : mv >= 6 ? 5 : mv - 1);
const COMUN = new Set(["tribu:Human", "tribu:Warrior", "tribu:Soldier", "tribu:Noble", "tribu:Advisor", "tribu:Scout", "tribu:Elder", "tribu:God", "tribu:Avatar", "tribu:Horror", "tribu:Beast"]);
/** Los ejes del mazo: lo que el comandante busca o da, y lo que pida la persona. */
export function buscarEjes(m, comandante, pedidos = [], cuantosMax = 3, mazo = []) {
    const c = m.cartas[comandante], sal = new Map(), poner = (t, fuerza, dan, usan, pedido = false) => {
        const clave = m.datos.temas[t], ya = sal.get(t);
        if (!ya)
            sal.set(t, { tema: t, clave, nombre: m.datos.nombresTemas[clave][0], fuerza, dan, usan, pedido, llena: clave.startsWith("tribu:") ? 30 : 20 });
        else {
            ya.fuerza = Math.max(ya.fuerza, fuerza) + 0.12;
            ya.dan = Math.max(ya.dan, dan);
            ya.usan = Math.max(ya.usan, usan);
            ya.pedido ||= pedido;
        }
    };
    const raro = (t) => Math.min(1.5, 0.75 + m.datos.rareza[t] / 40), hay = (t, dan) => (dan ? m.dan : m.buscan)[t];
    const pideTribu = [...c.busca].some(([t, w]) => w >= 2 && m.datos.temas[t].startsWith("tribu:"));
    for (const [t, w] of c.busca) {
        const k = m.datos.temas[t];
        if ((NO_EJE.has(k) && !(w >= 3 && (k === "no_criatura" || k === "coste_alto"))) || w < 2)
            continue;
        const n = hay(t, true);
        if (n >= 10)
            poner(t, (w / 3) * raro(t) * (k === "parpadeo" && w < 3 ? 0.35 : k === "evasion" || k === "vuelo" ? 0.7 : pideTribu && (k === "ataque" || k === "golpear") ? 0.45 : 1), 1, 0.7);
        else if (hay(t, false) >= 25)
            poner(t, (w / 3) * (pideTribu && (k === "ataque" || k === "golpear") ? 0.4 : 0.9), 0.4, 1);
    }
    for (const [t, w] of c.da) {
        const k = m.datos.temas[t], tribu = k.startsWith("tribu:");
        if (tribu && !c.busca.has(t) && pideTribu)
            continue;
        if (NO_EJE.has(k) || (DE_TIPO.has(k) && !c.busca.has(t)) || w < 2 || hay(t, false) < 5)
            continue;
        if (tribu && w === 2 && !c.busca.has(t))
            continue;
        poner(t, (w / 3) * raro(t) * 0.85 * (c.busca.has(t) ? 1 : DE_PASO[k] ?? 1), 0.55, 1);
    }
    // Sin tema claro: su tribu, si hay cartas de sobra que la aprovechen.
    if (!pedidos.length && ![...sal.values()].some((e) => e.fuerza >= 0.55))
        for (const [t] of c.da) {
            const k = m.datos.temas[t];
            if (k.startsWith("tribu:") && !COMUN.has(k) && hay(t, true) >= 45 && hay(t, false) >= 8)
                poner(t, 0.75, 1, 0.9);
        }
    // Si parte de un mazo hecho, cuenta también de qué va ese mazo.
    if (mazo.length) {
        const d = new Float64Array(m.datos.temas.length), b = new Float64Array(d.length);
        for (const i of mazo) {
            const x = m.cartas[i];
            if (x.tierra)
                continue;
            for (const [t, w] of x.da)
                if (w >= 2)
                    d[t]++;
            for (const [t, w] of x.busca)
                if (w >= 2)
                    b[t]++;
        }
        for (let t = 0; t < d.length; t++) {
            const k = m.datos.temas[t];
            if (NO_EJE.has(k) || (DE_PASO[k] ?? 1) < 0.5 || (DE_TIPO.has(k) && b[t] < 8))
                continue;
            const x = Math.min(d[t] / 14, b[t] / 6);
            if (x >= 0.8)
                poner(t, Math.min(1.5, 0.55 + x * 0.4), 1, 0.9);
        }
    }
    for (const k of pedidos) {
        const t = m.tema.get(k);
        if (t !== undefined)
            poner(t, 1.9, 1, 0.9, true);
    }
    const l = [...sal.values()].sort((a, b) => Number(b.pedido) - Number(a.pedido) || b.fuerza - a.fuerza).slice(0, Math.max(cuantosMax, pedidos.length));
    const suma = l.reduce((n, e) => n + e.fuerza, 0) || 1;
    for (const e of l)
        e.fuerza = (e.fuerza / suma) * Math.min(3, 1.2 + l.length * 0.6);
    return l;
}
/** Lo que una carta suma por su cuenta: ejes y cuánto se juega. */
export function sueltas(m, ejes, pesos = PESOS) {
    const v = new Float64Array(m.cartas.length);
    for (const c of m.cartas) {
        let s = pesos.fama * c.fama;
        for (const e of ejes)
            s += pesos.eje * e.fuerza * aporta(c, e) * probada(c, pesos.cruce);
        v[c.i] = s;
    }
    return v;
}
export const aporta = (c, e) => ((c.da.get(e.tema) ?? 0) / 3) * e.dan + ((c.busca.get(e.tema) ?? 0) / 3) * e.usan;
/** Pasado el tope, lo que se añade casi no cuenta: diez cartas de robar ayudan, treinta no. */
export const conTope = (x, t) => (x <= t ? x : t + (x - t) * 0.1);
export class Cuenta {
    /** Un añadido por carta, si quien la usa lo pone (el optimizador: cuánto encaja con el mazo). */ extra = null;
    /** Empuje hacia un nivel de mesa: lo que aporta cada carta a cada parte, con un tope a partir del cual ya casi no suma. */ empuje = null;
    lleva = new Float64Array(4);
    usos = new Float64Array(USOS.length);
    da;
    busca;
    curva = new Float64Array(6);
    suelto = 0;
    n = 0;
    caro = 0;
    ejes;
    est;
    p;
    metas;
    hueco;
    dobles;
    gris = 0; /** Lo que penalizan las caras: menos si el comandante las abarata. */
    pesadas = 1.5;
    D;
    B;
    constructor(ejes, est, p, metas, hueco, dobles, gris, D, B) { this.gris = gris; this.D = D; this.B = B; this.ejes = ejes; this.est = est; this.p = p; this.metas = metas; this.hueco = hueco; this.dobles = dobles; this.da = new Float64Array(ejes.length); this.busca = new Float64Array(ejes.length); }
    /** Rinde menos cuanto más hay: hasta la mínima vale entero, hasta el tope vale poco y después resta. */
    uso(k, x) { const [a, b] = this.metas[k]; return x <= a ? x : x <= b ? a + (x - a) * 0.35 : a + (b - a) * 0.35 - (x - b) * 0.25; }
    lleno(x, tope) { return tope * (1 - Math.exp(-x / tope)); }
    cur(k, x) { const t = ((CURVA[this.est][k] + (this.pesadas < 1 ? CARO[k] : 0)) * this.hueco) / 60; return x <= t ? 0 : -(x - t) * (k >= 4 ? this.pesadas : 1) * (1 + (x - t) * 0.08); }
    valor() {
        let v = this.suelto;
        for (let k = 0; k < USOS.length; k++)
            v += this.p.uso * this.uso(k, this.usos[k]);
        for (let k = 0; k < 6; k++)
            v += this.p.curva * this.cur(k, this.curva[k]);
        this.ejes.forEach((e, k) => { v += this.p.eje * e.fuerza * (e.dan * this.lleno(this.da[k], e.llena) + e.usan * this.lleno(this.busca[k], 12)); });
        if (this.empuje)
            for (let k = 0; k < 4; k++)
                v += this.empuje.pesos[k] * conTope(this.lleva[k], this.empuje.topes[k]);
        return v;
    }
    /** Cuánto cambia el valor al meter (o quitar) una carta. */
    cambio(c, signo = 1) {
        let v = signo * this.propio(c);
        for (let k = 0; k < USOS.length; k++)
            if (c.usos[k])
                v += this.p.uso * (this.uso(k, this.usos[k] + signo * c.usos[k]) - this.uso(k, this.usos[k]));
        const q = casilla(c.mv);
        v += this.p.curva * (this.cur(q, this.curva[q] + signo) - this.cur(q, this.curva[q]));
        for (let k = 0; k < this.ejes.length; k++) {
            const e = this.ejes[k], d = this.D[k][c.i], b = this.B[k][c.i];
            if (d)
                v += this.p.eje * e.fuerza * e.dan * (this.lleno(this.da[k] + signo * d, e.llena) - this.lleno(this.da[k], e.llena));
            if (b)
                v += this.p.eje * e.fuerza * e.usan * (this.lleno(this.busca[k] + signo * b, 12) - this.lleno(this.busca[k], 12));
        }
        const E = this.empuje;
        if (E)
            for (let k = 0; k < 4; k++) {
                const a = E.partes[k][c.i];
                if (a)
                    v += E.pesos[k] * (conTope(this.lleva[k] + signo * a, E.topes[k]) - conTope(this.lleva[k], E.topes[k]));
            }
        return v;
    }
    /** Lo que vale por sí misma, menos lo que pesa pedir muchos símbolos de un color en mazos de varios. */
    propio(c) { let v = this.p.fama * c.fama + (c.dorsoTierra ? 0.3 : 0) - (c.ident && !c.coste.includes("{C}") ? 0 : c.coste.includes("{C}") ? this.gris : 0); if (this.dobles)
        for (const s of c.simbolos)
            if (s >= 2)
                v -= this.dobles * (s - 1); return this.extra ? v + this.extra[c.i] : v; }
    mover(c, signo) { this.suelto += signo * this.propio(c); this.n += signo; for (let k = 0; k < USOS.length; k++)
        this.usos[k] += signo * c.usos[k]; this.curva[casilla(c.mv)] += signo; for (let k = 0; k < this.ejes.length; k++) {
        this.da[k] += signo * this.D[k][c.i];
        this.busca[k] += signo * this.B[k][c.i];
    } if (this.empuje)
        for (let k = 0; k < 4; k++)
            this.lleva[k] += signo * this.empuje.partes[k][c.i]; }
}
// ---------- tierras ----------
/** Cuántas tierras: media de coste y cuánto maná barato lleva (regla de Frank Karsten para mazos de 99). */
export const cuantasTierras = (medio, baratas, est) => Math.round(Math.min(est === "agresivo" ? 37 : 39, Math.max(33, 31.42 + 3.13 * medio - 0.28 * baratas)));
/** Cuánto pide el mazo de cada color, según los símbolos de sus cartas. */
export const necesita = (ident, simbolos) => { const nc = cuantos(ident), tot = simbolos.reduce((a, b) => a + b, 0) || 1; return simbolos.map((s, k) => (ident & (1 << k) ? Math.max(0.55, ((s / tot) * nc) ** 0.7) : 0)); };
/** Lo que vale una tierra en este mazo: colores que hacen falta, si entra girada y si hace algo más. */
export const valorTierra = (ident, nec, ejes, nc = cuantos(ident)) => (c) => { let v = 0; for (let k = 0; k < 5; k++)
    if (ident & c.colores & (1 << k))
        v += nec[k]; if (nc > 1)
    v = v ** 0.8 * (c.aMedias ? (nc >= 4 ? 0.62 : nc === 3 ? 0.7 : 0.85) : 1); const ayuda = c.usos.some((x) => x > 0) || c.papeles.size > 2; if (nc === 1) {
    if (cuantos(c.colores) >= 3)
        return 0;
    v += (ayuda ? c.fama * 0.6 : 0) - (c.girada ? 0.4 : 0) - (c.colores & ident ? 0 : 0.25);
}
else
    v += c.fama * 1.1 - (c.girada ? 0.45 : 0) + Math.min(0.5, c.usos.reduce((a, b) => a + b, 0) * 0.2); for (const e of ejes)
    v += aporta(c, e) * e.fuerza * (c.colores & ident ? 0.3 : 0.12); if (c.mana > 1)
    v += 0.35; return v; };
function ponerTierras(m, p, ejes, cuantas, simbolos, bolsa, vetadas) {
    const ident = m.cartas[p.comandante].ident, nc = cuantos(ident), nec = necesita(ident, simbolos), col = p.coleccion ?? new Map();
    const nieve = false, tope = [36, 9, 17, 23, 27, 30][nc], sinColor = [36, 7, 4, 3, 2, 1][nc];
    void nieve;
    const val = valorTierra(ident, nec, ejes);
    const basica = Math.max(...nec), l = m.cartas.filter((c) => c.tierra && !c.basica && (c.ident & ~ident) === 0 && !vetadas.has(c.i) && (!p.soloMias || col.has(c.i)) && (col.has(c.i) || (c.precio >= 0 && (p.precioMax == null || c.precio <= p.precioMax)))).map((c) => ({ c, v: val(c), g: col.has(c.i) ? 0 : c.precio }));
    // Con poco dinero, cada euro en tierras tiene que rendir.
    const freno = p.presupuesto == null ? 0.00012 : 1.6 / Math.max(300, bolsa);
    for (const x of l)
        x.v -= x.g * freno;
    l.sort((a, b) => b.v - a.v);
    const sal = new Map();
    let gasto = 0, n = 0, grises = 0, giradas = 0;
    for (const s of p.si ?? [])
        if (m.cartas[s].tierra && !sal.has(s)) {
            sal.set(s, 1);
            n++;
            if (!col.has(s))
                gasto += Math.max(0, m.cartas[s].precio);
        }
    for (const { c, v, g } of l) {
        if (n >= Math.min(tope, cuantas - (nc <= 2 ? 8 : nc === 3 ? 6 : 4)))
            break;
        if (sal.has(c.i) || v < basica * (nc === 1 ? 0.95 : 1.02) || gasto + g > bolsa)
            continue;
        const gris = !(c.colores & ident);
        if (gris && grises >= sinColor)
            continue;
        if (c.girada && giradas >= 4 + nc * 2)
            continue;
        sal.set(c.i, 1);
        n++;
        gasto += g;
        if (gris)
            grises++;
        if (c.girada)
            giradas++;
    }
    // Básicas: se reparten para que cada color tenga las fuentes que piden sus símbolos.
    let quedan = cuantas - n;
    const tiene = [0, 0, 0, 0, 0];
    for (const i of sal.keys())
        for (let k = 0; k < 5; k++)
            if (m.cartas[i].colores & (1 << k))
                tiene[k]++;
    if (!nc) {
        const w = m.cartas.findIndex((c) => c.nombre === "Wastes");
        if (w >= 0 && quedan > 0)
            sal.set(w, quedan);
        return { cartas: sal, gasto };
    }
    const pone = [0, 0, 0, 0, 0];
    while (quedan-- > 0) {
        let q = -1, peor = Infinity;
        for (let k = 0; k < 5; k++)
            if (ident & (1 << k)) {
                const x = (tiene[k] + pone[k]) / nec[k];
                if (x < peor) {
                    peor = x;
                    q = k;
                }
            }
        pone[q]++;
    }
    pone.forEach((x, k) => { if (x)
        sal.set(m.basicas[k], x); });
    return { cartas: sal, gasto };
}
// ---------- crear ----------
export function crear(m, p, pesos = PESOS) {
    const est = p.estilo ?? "equilibrado", jefe = m.cartas[p.comandante], ident = jefe.ident, nc = cuantos(ident), rnd = dado(p.semilla ?? 7), col = p.coleccion ?? new Map(), avisos = [];
    const ejes = buscarEjes(m, p.comandante, p.temas, 3, p.parteDe), metas = USOS.map((u) => METAS[est][u].slice());
    // Lo que ya hace el comandante en cada turno descuenta un poco de lo que hay que meter.
    USOS.forEach((_, k) => { if (jefe.usos[k] >= 1)
        metas[k] = [Math.max(0, metas[k][0] - 1), metas[k][1]]; });
    const no = new Set(p.no ?? []);
    no.add(p.comandante);
    const evitar = new Set((p.evitar ?? []).map((x) => m.papel.get(x)).filter((x) => x !== undefined));
    const vale = (c) => (c.ident & ~ident) === 0 && !no.has(c.i) && ![...evitar].some((x) => (c.papeles.get(x) ?? 0) >= 2);
    const mia = (i) => (col.get(i) ?? 0) > 0, precio = (c) => (mia(c.i) ? 0 : c.precio), pagable = (c) => mia(c.i) || (!p.soloMias && c.precio >= 0 && (p.precioMax == null || c.precio <= p.precioMax));
    const fijas = [...new Set(p.si ?? [])].filter((i) => (m.cartas[i].ident & ~ident) === 0 && i !== p.comandante);
    for (const i of p.si ?? [])
        if ((m.cartas[i].ident & ~ident) !== 0)
            avisos.push(`${m.cartas[i].es} no entra: no es de los colores del comandante.`);
    const base = new Set((p.parteDe ?? []).filter((i) => !m.cartas[i].tierra && !no.has(i) && i !== p.comandante));
    const jefeCuesta = mia(p.comandante) || (p.parteDe ?? []).length ? 0 : Math.max(0, jefe.precio), tope = p.presupuesto == null ? Infinity : Math.max(0, p.presupuesto - jefeCuesta), paraTierras = Math.min(tope, tope === Infinity ? Infinity : tope * (0.1 + nc * 0.045));
    let bolsa = tope - (p.parteDe ? 0 : paraTierras);
    if (p.presupuesto != null && jefeCuesta > p.presupuesto)
        avisos.push(`Solo el comandante ya cuesta ${(jefeCuesta / 100).toFixed(2).replace(".", ",")} €, más que el presupuesto.`);
    const suelta = sueltas(m, ejes, pesos), pool = m.cartas.filter((c) => !c.tierra && vale(c) && (pagable(c) || base.has(c.i)));
    // Se trabaja con las mejores en conjunto y las mejores de cada uso: con mil y pico basta y va deprisa.
    const total = (c) => suelta[c.i] + c.usos.reduce((a, b) => a + b, 0) * 0.5 + (p.extra ? p.extra[c.i] : 0) + (p.empuje ? p.empuje.pesos.reduce((s, w, k) => s + w * p.empuje.partes[k][c.i], 0) : 0), orden = pool.slice().sort((a, b) => total(b) - total(a)), elegibles = new Set(orden.slice(0, 900));
    USOS.forEach((_, k) => { let n = 0; for (const c of orden)
        if (c.usos[k] >= 0.5 && n++ < 90)
            elegibles.add(c); });
    if (tope < Infinity) {
        let n = 0;
        for (const c of orden)
            if (c.precio <= Math.max(25, tope / 150) && n++ < 500)
                elegibles.add(c);
    }
    for (const i of base)
        elegibles.add(m.cartas[i]);
    for (const i of fijas)
        if (!m.cartas[i].tierra)
            elegibles.add(m.cartas[i]);
    const lista = [...elegibles], D = ejes.map((e) => Float32Array.from(m.cartas, (c) => ((c.da.get(e.tema) ?? 0) / 3) * probada(c, pesos.cruce))), B = ejes.map((e) => Float32Array.from(m.cartas, (c) => ((c.busca.get(e.tema) ?? 0) / 3) * probada(c, pesos.cruce)));
    const abarata = (jefe.papeles.get(m.papel.get("abarata")) ?? 0) >= 2 || [...jefe.busca].some(([t, w]) => m.datos.temas[t] === "coste_alto" && w >= 2) || ejeCaro(m, ident, ejes);
    let tierras = p.tierras ?? (p.parteDe ? Math.max(30, Math.min(50, 99 - base.size)) : est === "agresivo" ? 36 : 37);
    // Se guarda un pellizco para cada hueco que quede: así el dinero no se acaba a mitad de mazo.
    const reserva = tope === Infinity ? 0 : Math.min(12, bolsa / 130);
    const montar = (cuantasT, lambda, desde, rondas) => {
        const hueco = 99 - cuantasT, cu = new Cuenta(ejes, est, pesos, metas, hueco, nc >= 3 ? 0.18 : nc === 2 ? 0.07 : 0, nc ? 2.5 : 0, D, B), dentro = new Set();
        let gasto = 0;
        if (abarata)
            cu.pesadas = 0.5;
        if (p.extra)
            cu.extra = p.extra;
        if (p.empuje)
            cu.empuje = p.empuje;
        const meter = (c) => { cu.mover(c, 1); dentro.add(c.i); gasto += base.has(c.i) ? 0 : Math.max(0, precio(c)); }, sacar = (c) => { cu.mover(c, -1); dentro.delete(c.i); gasto -= base.has(c.i) ? 0 : Math.max(0, precio(c)); };
        const clavadas = new Set(fijas.filter((i) => !m.cartas[i].tierra));
        for (const i of clavadas)
            if (dentro.size < hueco)
                meter(m.cartas[i]);
        const coste = (c) => (base.has(c.i) ? 0 : precio(c));
        const llenar = (ruido = 0) => { while (dentro.size < hueco) {
            let q = null, mejor = -Infinity;
            for (const c of lista) {
                if (dentro.has(c.i))
                    continue;
                const g = coste(c);
                if (g > 0 && gasto + g + (hueco - dentro.size - 1) * reserva > bolsa)
                    continue;
                const v = cu.cambio(c) - lambda * g + (ruido ? rnd() * ruido : 0);
                if (v > mejor) {
                    mejor = v;
                    q = c;
                }
            }
            if (!q)
                break;
            meter(q);
        } };
        if (desde)
            for (const i of desde)
                if (!dentro.has(i) && dentro.size < hueco)
                    meter(m.cartas[i]);
        const cambiadas = () => { let n = 0; for (const i of dentro)
            if (!base.has(i))
                n++; return n; }, limite = p.cambios ?? Infinity;
        llenar();
        // Quitar un puñado, volver a llenar y quedarse solo con lo que mejora.
        let v = cu.valor() - lambda * gasto, mejor = [...dentro], mejorV = v;
        for (let r = 0; r < rondas; r++) {
            const antes = [...dentro], k = 1 + Math.floor(rnd() * 5), sobran = antes.filter((i) => !clavadas.has(i)).map((i) => ({ i, x: -cu.cambio(m.cartas[i], -1) - lambda * coste(m.cartas[i]) + rnd() * 1.1 })).sort((a, b) => a.x - b.x).slice(0, k);
            for (const s of sobran)
                sacar(m.cartas[s.i]);
            const fuera = new Set(sobran.map((s) => s.i));
            llenar(0.25);
            const w = cu.valor() - lambda * gasto;
            if (w > v + 1e-9 && cambiadas() <= limite) {
                v = w;
                if (w > mejorV) {
                    mejorV = w;
                    mejor = [...dentro];
                }
            }
            else {
                for (const i of [...dentro])
                    if (!antes.includes(i))
                        sacar(m.cartas[i]);
                for (const i of fuera)
                    if (!dentro.has(i))
                        meter(m.cartas[i]);
            }
        }
        for (const i of [...dentro])
            sacar(m.cartas[i]);
        for (const i of mejor)
            meter(m.cartas[i]);
        return { cu, dentro: [...dentro], gasto, hueco };
    };
    const vueltas = p.vueltas ?? 220, desde = p.parteDe ? [...base] : null;
    // Con presupuesto, se busca cuánto hay que «cobrar» por euro para gastarlo sin pasarse.
    let lambda = 0;
    if (tope < Infinity && !p.soloMias) {
        let a = 0, b = 0.08, ok = 0.08;
        for (let k = 0; k < 7; k++) {
            const t = (a + b) / 2, r = montar(tierras, t, desde, 0);
            if (r.gasto <= bolsa * 0.985 && r.dentro.length >= r.hueco) {
                ok = t;
                b = t;
            }
            else
                a = t;
        }
        lambda = ok * 0.6;
    }
    else if (!p.soloMias)
        lambda = 0.00006;
    if (p.parteDe && p.cambios !== undefined)
        lambda = Math.max(lambda, 0);
    let r = montar(tierras, lambda, desde, Math.min(60, vueltas));
    const medida = (l) => { let s = 0, b = 0; for (const i of l) {
        const c = m.cartas[i];
        s += c.mv;
        if (c.mv <= 2 && (c.usos[0] >= 1 || c.usos[1] >= 0.5))
            b++;
    } return { medio: l.length ? s / l.length : 0, baratas: b }; };
    if (p.tierras === undefined && !p.parteDe) {
        const x = medida(r.dentro);
        tierras = cuantasTierras(x.medio, x.baratas, est);
    }
    r = montar(tierras, lambda, p.parteDe ? r.dentro : null, vueltas);
    const pesan = (l) => { const s = [0, 0, 0, 0, 0]; for (const i of [...l, p.comandante])
        m.cartas[i].simbolos.forEach((x, k) => { s[k] += x * (i === p.comandante ? 2 : 1); }); return s; };
    // Lo que las tierras no gastan vuelve a las cartas.
    if (tope < Infinity && !p.parteDe && !p.soloMias) {
        const g = ponerTierras(m, p, ejes, 99 - r.dentro.length, pesan(r.dentro), tope - r.gasto, no).gasto;
        if (tope - g - r.gasto > tope * 0.04) {
            bolsa = tope - g;
            r = montar(tierras, lambda * 0.35, r.dentro, Math.round(vueltas / 2));
        }
    }
    const { cu, dentro, hueco } = r;
    if (dentro.length < hueco)
        avisos.push(p.soloMias ? `Con tus cartas no se llena el mazo: ${dentro.length ? `salen ${dentro.length + 1}` : "solo entra el comandante"} y el resto son tierras básicas.` : `Con ese dinero no se llena el mazo: salen ${dentro.length + 1} cartas y el resto son tierras básicas.`);
    const simbolos = pesan(dentro);
    const nt = 99 - dentro.length, ti = p.parteDe ? { cartas: tierrasDe(m, p, nt, simbolos), gasto: 0 } : ponerTierras(m, p, ejes, nt, simbolos, Math.max(0, tope - r.gasto), new Set([...no]));
    // Lo que no se ha gastado en cartas se puede gastar en tierras, y al revés: por eso la bolsa de tierras se calcula al final.
    // --- explicarlo
    const cartas = [{ carta: p.comandante, copias: 1, mia: mia(p.comandante), uso: "comandante", motivos: ejes.map((e) => e.nombre), valor: 0 }];
    for (const i of dentro)
        cartas.push({ carta: i, copias: 1, mia: mia(i) || base.has(i), ...porque(m, m.cartas[i], ejes, jefe), valor: -cu.cambio(m.cartas[i], -1) });
    for (const [i, n] of ti.cartas) {
        const c = m.cartas[i], x = letras(c.colores & ident);
        cartas.push({ carta: i, copias: n, mia: c.basica || mia(i) || (p.parteDe ?? []).includes(i), uso: "tierra", motivos: c.basica ? [] : [x.length > 1 ? `Da ${x.length} de tus colores` : x ? "Da tu color" : "Tierra con ayuda propia"], valor: c.basica ? 0 : 0.5 + c.fama });
    }
    const curva = [0, 0, 0, 0, 0, 0], fuentes = [0, 0, 0, 0, 0], usos = {}, met = {};
    for (const i of dentro)
        curva[casilla(m.cartas[i].mv)]++;
    for (const x of cartas)
        if (x.uso !== "comandante")
            for (let k = 0; k < 5; k++)
                if (m.cartas[x.carta].colores & (1 << k) && (m.cartas[x.carta].tierra || m.cartas[x.carta].usos[0] >= 1))
                    fuentes[k] += x.copias;
    const cortos = [];
    USOS.forEach((u, k) => { usos[u] = Math.round(cu.usos[k] * 10) / 10; met[u] = metas[k]; if (cu.usos[k] < metas[k][0] * 0.7 && metas[k][0] >= 2)
        cortos.push(`${USO_ES[u].toLowerCase()} (${String(usos[u]).replace(".", ",")} de ${metas[k][0]})`); });
    if (cortos.length)
        avisos.push(`Anda corto en ${[cortos.slice(0, -1).join(", "), cortos.at(-1)].filter(Boolean).join(" y ")}.`);
    let totalP = 0, falta = 0, sin = 0;
    for (const x of cartas) {
        const c = m.cartas[x.carta];
        if (c.precio < 0)
            sin++;
        else {
            totalP += c.precio * (c.basica ? 0 : x.copias);
            if (!x.mia)
                falta += c.precio * x.copias;
        }
    }
    // Qué comprar primero: lo que más suma por euro. Mientras llega, la mejor suplente que ya tenga.
    const faltan = cartas.filter((x) => !x.mia && !m.cartas[x.carta].basica), usadas = new Set(cartas.map((x) => x.carta)), libres = [...col.keys()].filter((i) => !usadas.has(i) && !m.cartas[i].tierra && vale(m.cartas[i])).sort((a, b) => suelta[b] - suelta[a]).slice(0, 400);
    let suma = 0;
    const compra = faltan.sort((a, b) => rinde(m, b) - rinde(m, a)).map((x) => { const c = m.cartas[x.carta]; suma += Math.max(0, c.precio); let s = null, mj = 0.35; if (!c.tierra)
        libres.forEach((i, k) => { if (i < 0)
            return; const y = parecido(m.cartas[i], c, ejes); if (y > mj) {
            mj = y;
            s = k;
        } }); const q = s === null ? null : libres[s]; if (s !== null)
        libres[s] = -1; return { carta: x.carta, precio: c.precio, suma, mientras: q }; });
    const { medio } = medida(dentro);
    if (!ejes.length)
        avisos.push("Este comandante no pide un tema claro. Elige uno para que el mazo tenga dirección.");
    const maz = { comandante: p.comandante, estilo: est, ejes, tienen: ejes.map((e) => [dentro.filter((i) => (m.cartas[i].da.get(e.tema) ?? 0) >= 2).length, dentro.filter((i) => (m.cartas[i].busca.get(e.tema) ?? 0) >= 2).length]), cartas, tierras: nt, usos, metas: met, curva, medio, fuentes, simbolos, total: totalP, falta, sinPrecio: sin, valor: cu.valor(), compra, avisos };
    if (p.parteDe) {
        const antes = new Set(p.parteDe), ahora = new Set(cartas.map((x) => x.carta));
        maz.quitadas = [...antes].filter((i) => !ahora.has(i) && !m.cartas[i].basica && i !== p.comandante);
        maz.puestas = [...ahora].filter((i) => !antes.has(i) && !m.cartas[i].basica && i !== p.comandante);
    }
    return maz;
}
/** ¿Las buenas cartas del tema principal son caras? */
export function ejeCaro(m, ident, ejes) { const e = ejes[0]; if (!e)
    return false; const l = m.cartas.filter((c) => !c.tierra && (c.ident & ~ident) === 0 && (c.da.get(e.tema) ?? 0) >= 2).sort((a, b) => b.fama - a.fama).slice(0, 40); return l.length >= 20 && l.reduce((n, c) => n + c.mv, 0) / l.length >= 4.4; }
const rinde = (m, x) => (x.valor + 0.2) / (Math.max(20, m.cartas[x.carta].precio) + 60);
const parecido = (a, b, ejes) => { let s = 0, t = 0.4; for (let k = 0; k < USOS.length; k++) {
    s += Math.min(a.usos[k], b.usos[k]);
    t += b.usos[k];
} for (const e of ejes) {
    s += Math.min(aporta(a, e), aporta(b, e));
    t += aporta(b, e);
} return s / t - Math.abs(a.mv - b.mv) * 0.04; };
/** Mazo que parte de otro: conserva sus tierras y ajusta las básicas. */
function tierrasDe(m, p, cuantas, simbolos) {
    const sal = new Map();
    let n = 0;
    for (const i of p.parteDe)
        if (m.cartas[i].tierra && !m.cartas[i].basica && !(p.no ?? []).includes(i) && n < cuantas) {
            if (!sal.has(i)) {
                sal.set(i, 1);
                n++;
            }
        }
    const ident = m.cartas[p.comandante].ident;
    if (!ident) {
        sal.set(m.cartas.findIndex((c) => c.nombre === "Wastes"), cuantas - n);
        return sal;
    }
    const tiene = [0, 0, 0, 0, 0];
    for (const i of sal.keys())
        for (let k = 0; k < 5; k++)
            if (m.cartas[i].colores & (1 << k))
                tiene[k]++;
    const tot = simbolos.reduce((a, b) => a + b, 0) || 1, nc = cuantos(ident), pone = [0, 0, 0, 0, 0];
    while (n++ < cuantas) {
        let q = 0, peor = Infinity;
        for (let k = 0; k < 5; k++)
            if (ident & (1 << k)) {
                const x = (tiene[k] + pone[k]) / Math.max(0.55, (simbolos[k] / tot) * nc);
                if (x < peor) {
                    peor = x;
                    q = k;
                }
            }
        pone[q]++;
    }
    pone.forEach((x, k) => { if (x)
        sal.set(m.basicas[k], x); });
    return sal;
}
/** Por qué está cada carta, en una o dos frases cortas. */
export function porque(m, c, ejes, jefe) {
    const mot = [];
    let k = -1;
    for (let j = 0; j < USOS.length; j++)
        if (c.usos[j] > (k < 0 ? 0.6 : c.usos[k]))
            k = j;
    const junta = (l) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} y ${l.at(-1)}` : l[0]), pedidas = [], suyas = [], dan = [], usan = [];
    let fuerte = 0;
    for (const e of ejes) {
        const d = c.da.get(e.tema) ?? 0, b = c.busca.get(e.tema) ?? 0, n = `«${e.nombre.replace(/^Tribu: /, "")}»`;
        if (d >= 2 && (jefe.busca.get(e.tema) ?? 0) >= 2)
            pedidas.push(n);
        else if (b >= 2 && (jefe.da.get(e.tema) ?? 0) >= 2)
            suyas.push(n);
        else if (d >= 2)
            dan.push(n);
        else if (b >= 2)
            usan.push(n);
        fuerte += aporta(c, e) * e.fuerza;
    }
    if (pedidas.length)
        mot.push(`Da ${junta(pedidas)}, lo que pide tu comandante`);
    if (suyas.length)
        mot.push(`Aprovecha ${junta(suyas)} de tu comandante`);
    if (dan.length)
        mot.push(`Da ${junta(dan)}`);
    if (usan.length)
        mot.push(`Aprovecha ${junta(usan)}`);
    if (k >= 0)
        mot.push(USO_ES[USOS[k]]);
    if (!mot.length && c.fama > 0.4)
        mot.push("Muy jugada en estos colores");
    return { uso: k >= 0 && (fuerte < 0.9 || k <= 3) ? USOS[k] : fuerte > 0.25 ? "eje" : k >= 0 ? USOS[k] : "otra", motivos: mot.slice(0, 4) };
}
export function comandantes(m, b, cuantosMax = 12) {
    const pide = (b.temas ?? []).map((t) => m.tema.get(t)).filter((t) => t !== undefined), sal = [];
    for (const c of m.cartas) {
        if (!c.lider || (b.no ?? []).includes(c.i))
            continue;
        if (b.colores != null && (b.justo === false ? (c.ident & ~b.colores) !== 0 : c.ident !== b.colores))
            continue;
        if (b.soloMias && !b.coleccion?.has(c.i))
            continue;
        if (b.precioMax != null && !b.coleccion?.has(c.i) && (c.precio < 0 || c.precio > b.precioMax))
            continue;
        let s = 0, cubre = 0;
        const mot = [];
        for (const t of pide) {
            const d = c.da.get(t) ?? 0, q = c.busca.get(t) ?? 0;
            if (d + q > 0)
                cubre++;
            s += (q >= 3 ? 1.35 : q >= 2 ? 0.8 : q * 0.2) + (d >= 3 ? (q ? 0.3 : 0.75) : d >= 2 ? (q ? 0.15 : 0.35) : 0);
            const n = m.datos.nombresTemas[m.datos.temas[t]][0].replace(/^Tribu: /, "");
            if (q >= 2)
                mot.push(`Aprovecha «${n}»`);
            else if (d >= 2)
                mot.push(`Da «${n}»`);
        }
        if (pide.length && cubre < Math.ceil(pide.length / 2))
            continue;
        const ejes = buscarEjes(m, c.i, b.temas), claros = Math.min(1, ejes.reduce((n, e) => n + e.fuerza, 0) / 2.5);
        let uso = 0;
        if (b.estilo === "agresivo")
            uso = (c.mv <= 4 ? 0.25 : 0) + ((c.busca.get(m.tema.get("ataque") ?? -1) ?? 0) >= 2 ? 0.25 : 0);
        if (b.estilo === "control")
            uso = (c.usos[1] >= 1 ? 0.3 : 0) + (c.usos[2] >= 1 ? 0.2 : 0);
        sal.push({ carta: c.i, nota: (pide.length ? (s / pide.length) * 1.6 : 0) + c.fama * 1.5 + claros * 0.5 + uso - (c.mv > 6 ? 0.2 : 0), ejes, motivos: mot });
    }
    return sal.sort((x, y) => y.nota - x.nota).slice(0, cuantosMax);
}
export const llano = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’']/g, "'");
const PALABRAS = [[/\bfichas?\b|\btokens?\b/, "fichas"], [/\bcontadores?\b/, "contadores"], [/\bcementerio\b|\breanim/, "cementerio"], [/\bartefactos?\b/, "artefactos"], [/\bencantamientos?\b/, "encantamientos"], [/\bequipos?\b|\barmas?\b/, "equipos"], [/\bauras?\b/, "auras"], [/\blandfall\b|\btierras que llegan\b|\bcaida de tierra/, "tierras"], [/\bganar vidas?\b|\bvidas?\b/, "ganar_vida"], [/\bsacrific/, "sacrificio"], [/\bhechizos?\b|\binstantaneos?\b|\bconjuros?\b/, "hechizos"], [/\bparpade|\bblink\b|\bentrar y salir\b/, "parpadeo"], [/\bdescart/, "descartar"], [/\bmoler\b|\bmolino\b|\bvaciar .*biblioteca/, "cementerio"], [/\bveneno\b|\binfect/, "veneno"], [/\btesoros?\b/, "tesoros"], [/\benergia\b/, "energia"], [/\bvehiculos?\b/, "vehiculos"], [/\bplaneswalkers?\b/, "planeswalkers"], [/\bsagas?\b/, "sagas"], [/\brobar (?:muchas )?cartas\b/, "robar"], [/\blegendari/, "legendarias"]];
const TINTAS = [[/\bblanc[oa]s?\b/, 0, "blanco"], [/\bazul(?:es)?\b/, 1, "azul"], [/\bnegr[oa]s?\b/, 2, "negro"], [/\broj[oa]s?\b/, 3, "rojo"], [/\bverdes?\b/, 4, "verde"]];
/** Otras formas de llamar a una tribu. */
const TRIBUS = [[/\bzombis?\b|\bmuertos vivientes\b/, "Zombie"], [/\b(?:goblins?|duendes?)\b/, "Goblin"], [/\bgatos?\b|\bfelinos?\b/, "Cat"], [/\bperros?\b/, "Dog"], [/\btritones\b|\bsirenas?\b/, "Merfolk"], [/\bhumanos?\b/, "Human"], [/\bardillas?\b/, "Squirrel"], [/\bslivers?\b|\bfragmentados?\b/, "Sliver"], [/\blobos?\b/, "Wolf"], [/\bratas?\b/, "Rat"], [/\bconejos?\b/, "Rabbit"], [/\bangeles\b/, "Angel"], [/\bdemonios?\b/, "Demon"], [/\bmagos?\b|\bhechiceros?\b/, "Wizard"], [/\bclerigos?\b/, "Cleric"], [/\bcaballeros?\b/, "Knight"], [/\bninjas?\b/, "Ninja"], [/\bpiratas?\b/, "Pirate"], [/\bdinosaurios?\b/, "Dinosaur"]];
const NO_QUIERO = [[/contrahechiz|contrarrest|anular|counter/, ["anula"], "Sin cartas que anulen"], [/tutor|buscar en la biblioteca/, ["tutor"], "Sin cartas que busquen en la biblioteca"], [/turnos? (?:de mas|extra|adicional)/, ["turno_extra"], "Sin turnos de más"], [/barrid|limpi/, ["barrido"], "Sin cartas que limpien la mesa"], [/robar? (?:criaturas|cosas)|control mental/, ["control_robo"], "Sin robar cosas al rival"], [/frena|stax|impuest|bloquear al rival/, ["freno"], "Sin cartas que frenen a la mesa"], [/moler|molienda/, ["molienda"], "Sin vaciar bibliotecas"], [/veneno|infect/, ["veneno"], "Sin veneno"], [/combos?|infinit/, [], "Sin combos"], [/descart/, ["descarte"], "Sin vaciar manos"]];
/** Lee un texto libre y dice qué ha entendido. Lo que no entiende, lo deja fuera y no se lo inventa. */
export function entender(m, texto) {
    const e = { temas: [], evitar: [], si: [], no: [], frases: [], dudas: [] }, x = ` ${llano(texto)} `;
    if (!texto.trim())
        return e;
    const pon = (t, f) => { if (m.tema.has(t) && !e.temas.includes(t)) {
        e.temas.push(t);
        e.frases.push(f);
    } };
    for (const trozo of x.split(/[.;\n]|,|\bpero\b| y (?=sin |no )/)) {
        const antes = e.frases.length, duda = () => { const t = trozo.trim(); if (e.frases.length === antes && t.length > 3)
            e.dudas.push(t); };
        const niega = /\b(?:sin|no (?:quiero|me gusta|pongas|metas|uses|lleve)|nada de|evita|odio|fuera)\b/.test(trozo), cita = nombrada(m, trozo);
        for (const i of cita) {
            (niega ? e.no : e.si).push(i);
            e.frases.push(`${niega ? "Sin" : "Con"} ${m.cartas[i].es}`);
        }
        if (niega) {
            for (const [r, l, f] of NO_QUIERO)
                if (r.test(trozo) && !cita.length) {
                    e.evitar.push(...l);
                    e.frases.push(f);
                    if (f === "Sin combos")
                        e.sinCombos = true;
                }
            duda();
            continue;
        }
        if (cita.length)
            continue;
        for (const [r, t] of PALABRAS)
            if (r.test(trozo))
                pon(t, `Tema: ${m.datos.nombresTemas[t]?.[0] ?? t}`);
        for (const [r, t] of TRIBUS)
            if (r.test(trozo))
                pon(`tribu:${t}`, `Tribu: ${m.datos.nombresTemas[`tribu:${t}`]?.[0].replace(/^Tribu: /, "") ?? t}`);
        for (const k of m.datos.temas)
            if (k.startsWith("tribu:")) {
                const n = llano(m.datos.nombresTemas[k][0].replace(/^Tribu: /, "")), en = k.slice(6).toLowerCase();
                if (n.length > 2 && new RegExp(`\\b(?:${escapa(n)}(?:s|es)?|${escapa(n.replace(/z$/, ""))}ces|${escapa(en)}s?)\\b`).test(trozo))
                    pon(k, `Tribu: ${m.datos.nombresTemas[k][0].replace(/^Tribu: /, "")}`);
            }
        if (/\bagresiv|\brapid|\batacar\b|\bagro\b/.test(trozo)) {
            e.estilo = "agresivo";
            e.frases.push("Estilo agresivo");
        }
        else if (/\bcontrol/.test(trozo)) {
            e.estilo = "control";
            e.frases.push("Estilo de control");
        }
        for (const [r, k, n] of TINTAS)
            if (r.test(trozo)) {
                e.colores = (e.colores ?? 0) | (1 << k);
                e.frases.push(`Color ${n}`);
            }
        const nv = /\bnivel(?: de mesa)?\s*(\d{1,2})\b/.exec(trozo), alto = /\bcedh\b|\bcompetitiv|\bde torneo\b/.test(trozo);
        if ((nv && Number(nv[1]) >= 1 && Number(nv[1]) <= 10) || alto) {
            e.nivel = nv ? Number(nv[1]) : 10;
            e.frases.push(`Nivel de mesa ${e.nivel}`);
        }
        const una = /(?:ninguna|cada|una sola|cartas?)\D{0,40}?(?:mas de|menos de|maximo|hasta)\s*(\d+(?:[.,]\d+)?)\s*(?:€|eur)/.exec(trozo), tot = /(?:presupuesto|gastar|total|hasta|maximo|menos de)\D{0,15}(\d+(?:[.,]\d+)?)\s*(?:€|eur)/.exec(trozo), eu = (s) => Math.round(Number(s.replace(",", ".")) * 100);
        if (una) {
            e.precioMax = eu(una[1]);
            e.frases.push(`Ninguna carta de más de ${una[1]} €`);
        }
        else if (tot) {
            e.presupuesto = eu(tot[1]);
            e.frases.push(`Hasta ${tot[1]} € en total`);
        }
        duda();
    }
    return e;
}
const escapa = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
let indice = null;
/** Cartas nombradas en un texto, en español o en inglés. Solo nombres de dos palabras o más: con una sola hay demasiadas confusiones. */
function nombrada(m, trozo) {
    if (indice?.m !== m) {
        const por = new Map();
        for (const c of m.cartas)
            for (const n of [c.nombre, c.nombre.split(" // ")[0], c.es, c.es.split(" // ")[0]]) {
                const k = llano(n);
                if (/ /.test(k) && !por.has(k))
                    por.set(k, c.i);
            }
        indice = { m, por };
    }
    const w = trozo.trim().split(/\s+/), sal = [];
    for (let i = 0; i < w.length; i++)
        for (let n = Math.min(8, w.length - i); n >= 2; n--) {
            const q = indice.por.get(w.slice(i, i + n).join(" "));
            if (q !== undefined) {
                sal.push(q);
                i += n - 1;
                break;
            }
        }
    return sal;
}
let nombres = null;
/** Lee una lista pegada («1 Sol Ring», «2x Anillo solar», una por línea). */
export function leerLista(m, texto) {
    if (nombres?.m !== m) {
        const por = new Map();
        for (const c of m.cartas)
            for (const n of [c.nombre, c.nombre.split(" // ")[0], c.es, c.es.split(" // ")[0]]) {
                const k = llano(n);
                if (!por.has(k))
                    por.set(k, c.i);
            }
        nombres = { m, por };
    }
    const cartas = new Map(), perdidas = [];
    for (const l of texto.split("\n")) {
        const t = l.replace(/\([^)]*\).*$|\[[^\]]*\].*$|\*[A-Z]+\*|#.*$/g, "").trim();
        if (!t || /^(?:deck|commander|sideboard|mazo|comandante|banquillo|\/\/.*)$/i.test(t))
            continue;
        const x = /^(\d+)\s*x?\s+(.+)$/i.exec(t) ?? /^()(.+?)\s+x?(\d+)$/i.exec(t), n = x ? Number(x[1] || x[3]) || 1 : 1, k = llano((x ? x[2] : t).replace(/\s*\/+\s*/g, " // ")), i = nombres.por.get(k) ?? nombres.por.get(k.split(" // ")[0]) ?? nombres.por.get(llano(t));
        if (i === undefined)
            perdidas.push(t);
        else
            cartas.set(i, (cartas.get(i) ?? 0) + n);
    }
    return { cartas, perdidas };
}
export function arranque(m, z, manos = 2000, semilla = 11) {
    const rnd = dado(semilla), mazo = [];
    for (const x of z.cartas)
        if (x.uso !== "comandante")
            for (let k = 0; k < x.copias; k++)
                mazo.push(m.cartas[x.carta]);
    const jefe = m.cartas[z.comandante], pide = jefe.simbolos, r = { buena: 0, turno: 0, puntual: 0, atascada: 0, gastado: 0 };
    let salen = 0;
    for (let g = 0; g < manos; g++) {
        let mano = [], cola = [], cambios = 0;
        for (;; cambios++) {
            const b = mazo.slice();
            for (let i = 0; i < 40 && i < b.length - 1; i++) {
                const j = i + Math.floor(rnd() * (b.length - i)), t = b[i];
                b[i] = b[j];
                b[j] = t;
            }
            mano = b.slice(0, 7);
            cola = b.slice(7, 40);
            const t = mano.filter((c) => c.tierra).length;
            if (cambios >= 2 || (t >= 3 && t <= 5) || (t === 2 && mano.some((c) => c.mv <= 2 && c.usos[0] >= 1)))
                break;
        }
        if (!cambios)
            r.buena++;
        let extra = 0, tierras = 0, fuera = 0, posible = 0, usado = 0;
        const col = [0, 0, 0, 0, 0], suma = (c) => { for (let k = 0; k < 5; k++)
            if (c.colores & (1 << k))
                col[k]++; };
        for (let t = 1; t <= 10; t++) {
            const roba = cola.shift();
            if (roba)
                mano.push(roba);
            let q = -1, mj = -1;
            mano.forEach((c, i) => { if (!c.tierra)
                return; let v = 1 + (c.girada ? -0.2 : 0); for (let k = 0; k < 5; k++)
                if (c.colores & (1 << k) && jefe.ident & (1 << k))
                    v += col[k] === 0 ? 2 : col[k] === 1 ? 0.6 : 0.1; if (v > mj) {
                mj = v;
                q = i;
            } });
            let gir = 0;
            if (q >= 0) {
                const [c] = mano.splice(q, 1);
                tierras++;
                suma(c);
                if (c.girada)
                    gir = 1;
            }
            let mana = tierras + extra - gir;
            if (t <= 6)
                posible += mana;
            const puede = (c) => c.mv <= mana && c.simbolos.every((s, k) => col[k] >= Math.ceil(s - 0.5));
            if (!fuera && jefe.mv <= mana && pide.every((s, k) => col[k] >= Math.ceil(s - 0.5))) {
                fuera = t;
                mana -= jefe.mv;
                if (t <= 6)
                    usado += jefe.mv;
            }
            for (let vez = 0; vez < 4; vez++) {
                let i = -1, mv = -1;
                mano.forEach((c, k) => { if (c.tierra || !puede(c))
                    return; const v = (c.usos[0] >= 1 && t <= 5 ? 20 : 0) + c.mv; if (v > mv) {
                    mv = v;
                    i = k;
                } });
                if (i < 0)
                    break;
                const [c] = mano.splice(i, 1);
                mana -= c.mv;
                if (t <= 6)
                    usado += c.mv;
                if (c.usos[0] >= 1) {
                    extra += Math.max(1, c.mana);
                    suma(c);
                }
                if (c.usos[1] >= 1)
                    for (let k = 0; k < 2; k++) {
                        const y = cola.shift();
                        if (y)
                            mano.push(y);
                    }
            }
            if (t === 4 && tierras <= 2)
                r.atascada++;
        }
        if (fuera) {
            salen++;
            r.turno += fuera;
            if (fuera <= Math.max(2, jefe.mv) + 1)
                r.puntual++;
        }
        r.gastado += posible ? Math.min(1, usado / posible) : 0;
    }
    return { manos, buena: r.buena / manos, turno: salen ? r.turno / salen : 0, puntual: r.puntual / manos, atascada: r.atascada / manos, gastado: r.gastado / manos };
}
/** Lista para copiar en cualquier programa. */
export const lista = (m, z, es = false) => [`Commander`, `1 ${es ? m.cartas[z.comandante].es : m.cartas[z.comandante].nombre}`, "", "Deck", ...z.cartas.filter((x) => x.uso !== "comandante").map((x) => `${x.copias} ${es ? m.cartas[x.carta].es : m.cartas[x.carta].nombre}`)].join("\n");
