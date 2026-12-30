// Un mazo nuevo de principio a fin: lo crea, le quita los combos que nadie ha pedido y, si se pide un nivel de mesa, lo lleva hasta él.
import { crear } from "./forja.js";
import { buscarCombos } from "./combos.js";
import { parPara } from "./optimizar.js";
import { empujar, LIMITES, medidor, medir } from "./nivel.js";
export function aMedida(m, p, rec, normas, nivel = null) {
    const q = medidor(m, normas), C = (i) => m.cartas[i], jefe = p.comandante, ident = C(jefe).ident, L = nivel ? LIMITES[Math.ceil(nivel / 2)] : null, fama = (i) => C(i).fama, tipo = m.papel.get("reanima"), pedidas = new Set([...(p.si ?? []), jefe]);
    const cuenta = (t, l) => l.filter((i) => { const c = C(i); return t === "reanima" ? (c.papeles.get(tipo) ?? 0) >= 2 : t === "leyenda" ? /Legendary (Creature|Planeswalker)/.test(c.tipo) && c.mv <= 3 : t === "artenca" ? /Artifact|Enchantment/.test(c.tipo) : t === "hechizo" ? /Instant|Sorcery/.test(c.tipo) : t === "criatura" ? /Creature/.test(c.tipo) : t === "artefacto" ? /Artifact/.test(c.tipo) : /Enchantment/.test(c.tipo); }).length;
    const veta = new Set(p.no ?? []);
    if (L) {
        if (!L.tierras)
            for (const i of q.sinTierras)
                veta.add(i);
        for (const [i, g] of q.grupo)
            if (!L.of || (g === "mana" && !L.mana))
                veta.add(i);
        for (const i of pedidas)
            veta.delete(i);
    }
    /** Crea y, mientras haya algo que no debe estar, lo veta y vuelve a crear. */
    const hacer = (fuerte, si, vueltas) => {
        const no = new Set(veta), fijas = new Set([...pedidas, ...si]);
        let mazo, combos = [], recorte = 0;
        for (let k = 0; k < 8; k++) {
            mazo = crear(m, { ...p, ...(recorte ? { presupuesto: Math.max(0, p.presupuesto - recorte) } : {}), si: [...(p.si ?? []), ...si], no: [...no], ...fuerte, vueltas: vueltas ?? p.vueltas });
            const l = mazo.cartas.map((x) => x.carta), hay = new Set(l), malas = new Set(), sobra = (x, n) => { for (const i of x.filter((i) => !fijas.has(i)).sort((a, b) => fama(a) - fama(b)).slice(0, Math.max(0, x.length - n)))
                malas.add(i); };
            combos = buscarCombos(rec, hay, fama);
            for (const c of combos)
                if ((c.dos || p.sinCombos) && !c.cartas.every((i) => fijas.has(i))) {
                    const i = c.cartas.filter((x) => !fijas.has(x)).sort((a, b) => fama(a) - fama(b))[0];
                    if (i !== undefined) {
                        malas.add(i);
                        if (nivel)
                            veta.add(i);
                    }
                }
            if (L) {
                sobra(l.filter((i) => q.grupo.get(i) === "mana"), L.mana);
                sobra(l.filter((i) => q.grupo.has(i)), L.of);
                sobra(l.filter((i) => q.turnos.has(i)), L.turnos);
                for (const [i, [t, n]] of Object.entries(normas.piden))
                    if (hay.has(+i) && !fijas.has(+i) && (t === "combo" ? !combos.some((c) => c.cartas.includes(+i)) : !(t === "leyenda" && C(jefe).mv <= 3) && cuenta(t, l) < n)) {
                        malas.add(+i);
                        veta.add(+i);
                    }
            }
            // El combo entra sí o sí: si por eso se pasa de presupuesto, se ahorra en lo demás.
            const pasa = si.length && p.presupuesto != null ? mazo.falta - p.presupuesto : 0;
            if (pasa > 0)
                recorte += pasa + 50;
            if (!malas.size && pasa <= 0)
                break;
            for (const i of malas)
                no.add(i);
        }
        const h = new Map();
        for (const x of mazo.cartas)
            if (x.carta !== jefe)
                h.set(x.carta, (h.get(x.carta) ?? 0) + x.copias);
        return { mazo, combos, nivel: medir(q, [jefe], h, combos) };
    };
    // Con casi todo el mazo ya decidido no hay nada que ajustar: solo se respeta lo que ese nivel no admite.
    if (!nivel || pedidas.size > 45)
        return { ...hacer(undefined, []), par: null };
    const empuje = (mu) => (mu ? empujar(q, ident, mu) : undefined), rapido = (mu, si) => hacer(empuje(mu), si, 12).nivel.fuerza, base = rapido(0, []);
    let si = [], par = null;
    if (nivel >= 8 && base < nivel && !p.sinCombos) {
        par = parPara(m, { jefes: [jefe], cartas: new Map((p.si ?? []).map((i) => [i, 1])), estilo: p.estilo, temas: p.temas, presupuesto: p.presupuesto, precioMax: p.precioMax, coleccion: p.coleccion, soloMias: p.soloMias, no: p.no, evitar: p.evitar, normas }, rec);
        if (par)
            si = par.filter((i) => i !== jefe);
    }
    let a = 0, b = base < nivel ? 45 : -70, mejor = 0, dif = Math.abs(base - nivel);
    if (dif > 0.3)
        for (let k = 0; k < 6; k++) {
            const x = k === 0 ? b : (a + b) / 2, f = rapido(x, si), d = Math.abs(f - nivel);
            if (d < dif) {
                dif = d;
                mejor = x;
            }
            if (d <= 0.28)
                break;
            if (k === 0) {
                if (b > 0 ? f < nivel : f > nivel)
                    break;
                continue;
            }
            if (b > 0 || a > 0 ? f < nivel : f > nivel)
                a = x;
            else
                b = x;
        }
    let r = hacer(empuje(mejor), si);
    for (const y of [0.75, 1.3]) {
        if (Math.abs(r.nivel.fuerza - nivel) <= 0.5 || !mejor)
            break;
        const z = hacer(empuje(mejor * y), si);
        if (Math.abs(z.nivel.fuerza - nivel) < Math.abs(r.nivel.fuerza - nivel))
            r = z;
    }
    if (par && !par.every((i) => i === jefe || r.mazo.cartas.some((x) => x.carta === i)))
        par = null;
    if (par)
        r.mazo.avisos.push(`A nivel ${nivel} se suele ganar con un combo corto, así que lleva uno: ${par.map((i) => C(i).es).join(" + ")}. Si no quieres combos, pídelo sin ellos.`);
    if (r.nivel.nivel !== nivel)
        r.mazo.avisos.push(`Con lo que has pedido se queda en el nivel ${r.nivel.nivel}${r.nivel.nivel < nivel && (p.presupuesto != null || p.precioMax != null) ? ". Con más dinero sube" : r.nivel.nivel > nivel ? ", el más bajo que me sale con este comandante" : p.soloMias ? ", el más alto que me sale con tus cartas" : ", el más alto que me sale con este comandante"}.`);
    return { ...r, par };
}
