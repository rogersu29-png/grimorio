/** No cuentan como combo de dos cartas en las normas de mesa: no ganan ni hacen bucle. */
export const SUAVES = new Set(["muro", "escudo", "tierras", "limpia", "casi", "uno"]);
/** Una carta distinta para cada pieza, si se puede. Las listas van de mejor a peor. */
function repartir(listas, k = 0, usadas = []) {
    if (k === listas.length)
        return usadas;
    for (const i of listas[k])
        if (!usadas.includes(i)) {
            const r = repartir(listas, k + 1, [...usadas, i]);
            if (r)
                return r;
        }
    return null;
}
const contiene = (a, b) => b.every((x) => a.includes(x));
/** Los combos completos que hay en un conjunto de cartas (comandantes incluidos). «pesa» dice qué carta conviene más para un papel que hacen varias. */
export function buscarCombos(r, hay, pesa = () => 0) {
    const sal = [];
    for (const x of r.recetas) {
        const l = x.piezas.map((p) => p.filter((i) => hay.has(i)));
        if (l.some((p) => !p.length))
            continue;
        // Primero se reparte la pieza con menos opciones, para no dejarla sin carta.
        const orden = l.map((_, k) => k).sort((a, b) => l[a].length - l[b].length), rep = repartir(orden.map((k) => l[k].slice().sort((a, b) => pesa(b) - pesa(a))));
        if (!rep)
            continue;
        const cartas = [];
        orden.forEach((k, j) => { cartas[k] = rep[j]; });
        const [texto, g] = r.da[x.da];
        sal.push({ nombre: x.nombre, da: x.da, texto, gana: !!g, cartas, otras: l.map((p, k) => p.filter((i) => i !== cartas[k] && !cartas.includes(i))), como: x.como, pide: x.pide, remata: (r.paga[x.da] ?? []).filter((i) => hay.has(i) && !cartas.includes(i)), dos: cartas.length === 2 && !SUAVES.has(x.da) });
    }
    // Si un combo ya está dentro de otro más corto que da lo mismo o gana, sobra el largo.
    return sal.filter((a) => !sal.some((b) => b !== a && b.cartas.length < a.cartas.length && contiene(a.cartas, b.cartas) && (b.gana || b.da === a.da))).sort((a, b) => Number(b.gana) - Number(a.gana) || a.cartas.length - b.cartas.length);
}
/** Los que están a una sola carta. «puede» dice si esa carta vale para este mazo; «nota», cuánto interesa. */
export function aUnaCarta(m, r, hay, puede, precio, mia, tope = 6) {
    const sal = [], fama = (i) => m.cartas[i].fama;
    for (const x of r.recetas) {
        const l = x.piezas.map((p) => p.filter((i) => hay.has(i)).sort((a, b) => fama(b) - fama(a)));
        if (repartir(l))
            continue;
        for (let k = 0; k < l.length; k++) {
            const resto = l.filter((_, j) => j !== k);
            const rep = repartir(resto);
            if (!rep)
                continue;
            const falta = x.piezas[k].filter((i) => !hay.has(i) && puede(i)).map((i) => ({ carta: i, precio: precio(i), mia: mia(i) })).sort((a, b) => Number(b.mia) - Number(a.mia) || fama(b.carta) - Math.max(0, b.precio) / 4000 - (fama(a.carta) - Math.max(0, a.precio) / 4000)).slice(0, 3);
            if (!falta.length)
                continue;
            const cartas = rep.slice();
            cartas.splice(k, 0, falta[0].carta);
            const [texto, g] = r.da[x.da], c = falta[0];
            sal.push({ nombre: x.nombre, da: x.da, texto, gana: !!g, cartas, falta, como: x.como, pide: x.pide, dos: cartas.length === 2 && !SUAVES.has(x.da), nota: (g ? 1 : 0.4) + ((r.paga[x.da] ?? []).some((i) => hay.has(i)) ? 0.5 : 0) + fama(c.carta) + (c.mia ? 0.8 : -Math.max(0, c.precio) / 3000) - (cartas.length - 2) * 0.15 - (x.pide ? 0.2 : 0) - (SUAVES.has(x.da) ? 0.6 : 0) });
            break;
        }
    }
    const vistas = new Set();
    return sal.sort((a, b) => b.nota - a.nota).filter((x) => { if (vistas.has(x.falta[0].carta))
        return false; vistas.add(x.falta[0].carta); return true; }).slice(0, tope).map(({ nota, ...x }) => (void nota, x));
}
