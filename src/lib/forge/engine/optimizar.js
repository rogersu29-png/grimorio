// Optimiza un mazo de Commander que ya existe: busca errores, ajusta las tierras y propone cambios, del que más mejora al que menos.
// Usa las mismas cuentas que el creador (forja.ts), así que los dos opinan igual sobre una carta.
import { abrir, arranque, aporta, buscarEjes, casilla, Cuenta, CURVA, cuantasTierras, cuantos, ejeCaro, leerLista, letras, METAS, porque, probada, sueltas, USOS, USO_ES } from "./forja.js";
import { aUnaCarta, buscarCombos, SUAVES } from "./combos.js";
import { empujar, LIMITES, medidor, medir, puntos } from "./nivel.js";
void abrir;
const CABEZA = /^(?:\/\/\s*)?(commanders?|comandantes?|deck|mainboard|main|mazo|sideboard|banquillo|maybeboard|considering|tokens?|fichas|companion|compa[ñn]ero)\b[^a-z0-9]*\d*[^a-z0-9]*$/i;
/** Lee una lista pegada de cualquier programa. El banquillo, las fichas y las dudosas no cuentan. */
export function leerMazo(m, texto, elegido) {
    const grupos = { jefe: [], mazo: [] };
    let donde = "mazo";
    for (const l of texto.replace(/\r/g, "").split("\n")) {
        const t = l.trim();
        if (!t) {
            if (donde === "jefe" && grupos.jefe.length)
                donde = "mazo";
            continue;
        }
        const h = CABEZA.exec(t);
        if (h) {
            donde = /^com(m|an)/i.test(h[1]) ? "jefe" : /^(deck|main|mazo)/i.test(h[1]) ? "mazo" : "fuera";
            continue;
        }
        if (donde === "fuera")
            continue;
        if (/\*CMDR\*|\[Commander/i.test(t))
            grupos.jefe.push(t);
        else
            grupos[donde].push(t);
    }
    const a = leerLista(m, grupos.jefe.join("\n")), b = leerLista(m, grupos.mazo.join("\n")), cartas = new Map(b.cartas), perdidas = [...a.perdidas, ...b.perdidas];
    let jefes = [...a.cartas.keys()].slice(0, 2);
    for (const i of [...a.cartas.keys()].slice(2))
        cartas.set(i, (cartas.get(i) ?? 0) + 1);
    const lideres = [...b.cartas.keys()].filter((i) => m.cartas[i].lider);
    // Sin marcar: la que cubre los colores de casi todo el mazo. A igualdad, la primera o la última de la lista, que es donde la ponen los programas.
    const orden = [...b.cartas.keys()], cubre = (i) => { let n = 0, t = 0; for (const [j, k] of b.cartas)
        if (j !== i) {
            t += k;
            if ((m.cartas[j].ident & ~m.cartas[i].ident) === 0)
                n += k;
        } return t ? n / t : 0; };
    const nota = lideres.map((i) => { const c = cubre(i), p = orden.indexOf(i); return { i, x: c * 10 - cuantos(m.cartas[i].ident) * 0.15 + (p === 0 ? 1 : p === orden.length - 1 ? 0.6 : 0) + m.cartas[i].fama * 0.2 }; }).sort((x, y) => y.x - x.x);
    if (!jefes.length && nota.length) {
        jefes = [nota[0].i];
        const n = (cartas.get(nota[0].i) ?? 1) - 1;
        if (n > 0)
            cartas.set(nota[0].i, n);
        else
            cartas.delete(nota[0].i);
    }
    for (const i of jefes)
        if (a.cartas.has(i))
            cartas.delete(i);
    // Si la persona elige otro comandante, el que había vuelve al mazo.
    if (elegido != null && !jefes.includes(elegido) && cartas.has(elegido)) {
        for (const i of jefes)
            cartas.set(i, (cartas.get(i) ?? 0) + 1);
        jefes = [elegido];
        const n = cartas.get(elegido) - 1;
        if (n > 0)
            cartas.set(elegido, n);
        else
            cartas.delete(elegido);
    }
    return { jefes, posibles: [...new Set([...a.cartas.keys(), ...nota.map((x) => x.i)])].filter((i) => !jefes.includes(i)).slice(0, 12), cartas, perdidas, total: jefes.length + [...cartas.values()].reduce((x, y) => x + y, 0) };
}
/** Cartas que admiten un número concreto de copias. */
const COPIAS = { "Seven Dwarves": 7, "Nazgûl": 9 };
const maxCopias = (c) => (c.basica || c.varias ? 99 : COPIAS[c.nombre] ?? 1);
/** Por debajo de esto, un cambio no compensa ni la molestia. */
export const UMBRAL = 0.55;
const eur = (c) => `${(c / 100).toFixed(2).replace(".", ",")} €`;
/** Las tierras de un mazo, como conjunto: que lleguen los colores que piden las cartas, sin entrar giradas. */
class Tierras {
    f = [0, 0, 0, 0, 0];
    n = 0;
    basicas = 0;
    suelto = 0;
    objetivo;
    ident;
    nc;
    ejes;
    min;
    guardado;
    constructor(ident, simbolos, cuantas, ejes, guardado) {
        this.guardado = guardado;
        this.ident = ident;
        this.nc = cuantos(ident);
        this.ejes = ejes;
        const tot = simbolos.reduce((a, b) => a + b, 0) || 1;
        this.min = [0, 14, 8, 6, 5, 5][this.nc];
        // Con dos colores a medias, unas 25 fuentes de cada uno; con cinco, unas 18. En la línea de las tablas de Karsten.
        this.objetivo = simbolos.map((s, k) => (ident & (1 << k) ? cuantas * (this.nc === 1 ? 0.84 : 0.35 + 0.65 * (s / tot)) : 0));
    }
    da(c) { return c.aMedias ? 0.75 : 1; }
    propio(c) { if (c.basica)
        return 0; const ya = this.guardado.get(c.i); if (ya !== undefined)
        return ya; let v = c.fama * 1.1 - (c.girada ? 0.5 : 0) + Math.min(0.5, c.usos.reduce((a, b) => a + b, 0) * 0.2) - (this.nc === 1 && cuantos(c.colores) >= 3 ? 0.9 : 0); for (const e of this.ejes)
        v += aporta(c, e) * e.fuerza * 0.2; if (c.mana > 1)
        v += 0.35; this.guardado.set(c.i, v); return v; }
    mover(c, s) { this.n += s; if (c.basica)
        this.basicas += s; this.suelto += s * this.propio(c); for (let k = 0; k < 5; k++)
        if (this.ident & c.colores & (1 << k))
            this.f[k] += s * this.da(c); }
    valor(sale, entra) {
        let v = this.suelto - (sale ? this.propio(sale) : 0) + (entra ? this.propio(entra) : 0);
        const b = this.basicas - (sale?.basica ? 1 : 0) + (entra?.basica ? 1 : 0);
        if (b < this.min)
            v -= (this.min - b) * 0.5;
        for (let k = 0; k < 5; k++)
            if (this.ident & (1 << k)) {
                let f = this.f[k];
                if (sale && sale.colores & (1 << k))
                    f -= this.da(sale);
                if (entra && entra.colores & (1 << k))
                    f += this.da(entra);
                const x = Math.max(0, 1 - f / Math.max(1, this.objetivo[k]));
                v -= 30 * x ** 1.5;
            }
        return v;
    }
}
/** Cuánto pesa el encaje. Ajustado con la mitad de los preconstruidos y comprobado con la otra mitad (medir-optimizar.ts). */
export const ENCAJE = { dan: 0.4, buscan: 0.4, mejor: 0.45, tope: 4 };
/** Como los del creador, pero aquí manda más lo que el mazo ya hace y menos lo que pide solo el comandante. */
export const PESAN = { eje: 0.9, fama: 4.1, uso: 1.4, curva: 0.25, cruce: 0.7 };
/** Lo que cada carta se parece a lo que ya hace el mazo: temas que lleva mucho más de lo normal en sus colores. */
export function encaje(m, jefes, mazo, w = ENCAJE) {
    const NT = m.datos.temas.length, ident = jefes.reduce((n, i) => n | m.cartas[i].ident, 0), bd = new Float64Array(NT), bb = new Float64Array(NT), dd = new Float64Array(NT), db = new Float64Array(NT), sal = new Float64Array(m.cartas.length);
    let W = 0;
    const cuenta = (l, a, x) => { for (const [t, k] of l)
        if (k >= 2)
            a[t] += x; }, dentro = new Set(mazo.filter((i) => !m.cartas[i].tierra));
    for (const c of m.cartas)
        if (!c.tierra && (c.ident & ~ident) === 0) {
            W += c.fama;
            cuenta(c.da, bd, c.fama);
            cuenta(c.busca, bb, c.fama);
        }
    for (const i of dentro) {
        cuenta(m.cartas[i].da, dd, 1);
        cuenta(m.cartas[i].busca, db, 1);
    }
    for (const j of jefes) {
        cuenta(m.cartas[j].da, dd, 3);
        cuenta(m.cartas[j].busca, db, 3);
    }
    const n = dentro.size + 3 * jefes.length, sube = (x, b) => Math.log((x + 0.01 * n + 0.5) / n / (b / Math.max(1, W) + 0.01 + 0.5 / n));
    for (const c of m.cartas) {
        if (c.tierra || (c.ident & ~ident) !== 0)
            continue;
        const yo = dentro.has(c.i) ? 1 : 0;
        let a = 0, b = 0, mj = 0;
        for (const [t, k] of c.da)
            if (k >= 2) {
                const v = sube(dd[t] - yo, bd[t]);
                a += v;
                mj = Math.max(mj, v, sube(db[t], bb[t]));
            }
        for (const [t, k] of c.busca)
            if (k >= 2) {
                const v = sube(db[t] - yo, bb[t]);
                b += v;
                mj = Math.max(mj, v, sube(dd[t], bd[t]));
            }
        sal[c.i] = Math.max(-w.tope, Math.min(w.tope, w.dan * a + w.buscan * b + w.mejor * mj));
    }
    return sal;
}
const VACIO = { manos: 0, buena: 0, turno: 0, puntual: 0, atascada: 0, gastado: 0 };
/** Optimiza sin crear combos de dos cartas sin querer: si aparece uno, esa carta no entra y se busca otra. */
export function optimizar(m, e, pesos = PESAN, conEncaje = ENCAJE) {
    if (e.normas && e.nivel)
        return alNivel(m, e, pesos, conEncaje);
    return sinQuerer(m, e, pesos, conEncaje, 0, false);
}
/** Prueba cuánto hay que empujar hacia cartas más fuertes o más flojas para caer en el nivel pedido. */
function alNivel(m, e, pesos, conEncaje) {
    const meta = e.nivel, va = (mu, prisa) => sinQuerer(m, e, pesos, conEncaje, mu, prisa), f = (r) => r.nivel.fuerza, r0 = va(0, true);
    if (Math.abs(f(r0) - meta) <= 0.45)
        return va(0, false);
    // Al bajar se empuja fuerte y se para en cuanto llega: los cambios justos. Al subir se busca el empuje, porque cada cambio también mejora el mazo.
    if (f(r0) > meta) {
        const de = (r) => Math.abs(f(r) - meta);
        let mu = 0, dif = de(r0);
        for (const x of [-45, -90, -12, -4]) {
            const d = de(va(x, true));
            if (d < dif - 1e-9) {
                dif = d;
                mu = x;
            }
            if (dif <= 0.45)
                break;
        }
        return va(mu, false);
    }
    // De alta potencia para arriba se suele ganar con un combo corto: si no lleva ninguno, se le busca uno que quepa.
    if (meta >= 8 && e.combos && !e.sinCombos && !r0.combos.some((c) => c.dos && c.gana)) {
        const par = parPara(m, e, e.combos);
        if (par) {
            const con = { ...e, par, meter: [...new Set([...(e.meter ?? []), ...par.filter((i) => !e.cartas.has(i))])] }, r = sinQuerer(m, con, pesos, conEncaje, 0, true);
            if (f(r) > f(r0) && par.every((i) => r.final.some((x) => x.carta === i) || e.jefes.includes(i))) {
                e = con;
                if (Math.abs(f(r) - meta) <= 0.45)
                    return va(0, false);
                if (f(r) > meta)
                    return va(-20, false);
            }
        }
    }
    let a = 0, b = 45, mejor = 0, dif = Math.abs(f(r0) - meta);
    for (let k = 0; k < 6; k++) {
        const x = k === 0 ? b : (a + b) / 2, r = va(x, true), d = Math.abs(f(r) - meta);
        if (d < dif - 1e-9) {
            dif = d;
            mejor = x;
        }
        if (d <= 0.25)
            break;
        if (k === 0) {
            if (f(r) < meta)
                break;
            continue;
        }
        if (f(r) < meta)
            a = x;
        else
            b = x;
    }
    return va(mejor, false);
}
/** El combo de dos cartas que gana y mejor le cuadra al mazo: barato de maná, de su color y dentro de lo que se quiere gastar. */
export function parPara(m, e, rec) {
    const C = (i) => m.cartas[i], ident = e.jefes.reduce((n, i) => n | C(i).ident, 0), hay = new Set([...e.cartas.keys(), ...e.jefes]), no = new Set(e.no ?? []), of = new Set(Object.values(e.normas.oficial).flat()), evitar = (e.evitar ?? []).map((x) => m.papel.get(x)), techo = e.presupuesto == null ? Infinity : e.presupuesto * 0.45, mia = (i) => hay.has(i) || (e.coleccion?.get(i) ?? 0) > 0;
    const vale = (i) => hay.has(i) || (!no.has(i) && !(C(i).ident & ~ident) && (mia(i) || (!e.soloMias && C(i).precio >= 0 && C(i).precio <= Math.min(techo, e.precioMax ?? Infinity))) && !evitar.some((p) => p !== undefined && (C(i).papeles.get(p) ?? 0) >= 2)), cuesta = (i) => (mia(i) ? 0 : C(i).precio);
    let mejor = null, mj = -Infinity;
    for (const x of rec.recetas) {
        if (x.piezas.length !== 2 || !rec.da[x.da][1] || SUAVES.has(x.da))
            continue;
        const [a, b] = x.piezas.map((p) => p.filter(vale));
        for (const i of a)
            for (const j of b) {
                if (i === j)
                    continue;
                const mv = [i, j].reduce((n, k) => n + (e.jefes.includes(k) ? 0 : C(k).mv), 0), pr = cuesta(i) + cuesta(j);
                if (mv > 9 || pr > techo)
                    continue;
                const v = 2 * [i, j].filter((k) => hay.has(k)).length + C(i).fama + C(j).fama - mv / 6 - pr / 12000 - (x.pide ? 0.4 : 0) - (x.da === "bicho" ? 0.7 : 0) - 0.15 * [i, j].filter((k) => of.has(k) && !hay.has(k)).length;
                if (v > mj) {
                    mj = v;
                    mejor = [i, j];
                }
            }
    }
    return mejor;
}
function sinQuerer(m, e, pesos, conEncaje, mu, prisa) {
    let r = unaVez(m, e, pesos, conEncaje, mu, prisa);
    if (!e.combos)
        return r;
    const no = [...(e.no ?? [])], metidas = new Set(e.meter ?? []);
    for (let k = 0; k < 6; k++) {
        const malas = r.combos.filter((c) => c.nuevo && (e.sinCombos || c.dos)).map((c) => c.cartas.find((i) => !e.cartas.has(i) && !e.jefes.includes(i) && !metidas.has(i))).filter((i) => i !== undefined);
        if (!malas.length)
            break;
        no.push(...malas);
        r = unaVez(m, { ...e, no }, pesos, conEncaje, mu, prisa);
    }
    return r;
}
/** «mu» empuja hacia cartas fuertes (más) o flojas (menos); «prisa» se salta las partidas de prueba. */
function unaVez(m, e, pesos, conEncaje, mu, prisa) {
    const est = e.estilo ?? "equilibrado", jefe = m.cartas[e.jefes[0]], ident = e.jefes.reduce((n, i) => n | m.cartas[i].ident, 0), nc = cuantos(ident), col = e.coleccion ?? new Map(), T = 100 - e.jefes.length - (e.aparte ?? 0), fallos = [], avisos = [];
    const C = (i) => m.cartas[i], meter = new Set((e.meter ?? []).filter((i) => (C(i).ident & ~ident) === 0 && !e.jefes.includes(i) && !e.cartas.has(i))), clavadas = new Set([...(e.proteger ?? []), ...meter, ...(e.par ?? [])]), no = new Set([...(e.no ?? []), ...e.jefes]), evitar = (e.evitar ?? []).map((x) => m.papel.get(x)).filter((x) => x !== undefined);
    const mia = (i) => C(i).basica || (col.get(i) ?? 0) > 0, precio = (c) => (mia(c.i) ? 0 : c.precio), bolsa = e.presupuesto == null ? Infinity : Math.max(0, e.presupuesto);
    const baja = !!(e.normas && e.nivel) && medir(medidor(m, e.normas), e.jefes, e.cartas, []).fuerza > e.nivel;
    // --- lo que está mal de entrada
    const original = new Map(e.cartas), fuera = [];
    for (const [i, n] of original) {
        const c = C(i);
        if (c.ident & ~ident)
            for (let k = 0; k < n; k++)
                fuera.push({ i, por: "No es de los colores de tu comandante" });
        else if (n > maxCopias(c))
            for (let k = maxCopias(c); k < n; k++)
                fuera.push({ i, por: maxCopias(c) === 1 ? "En Commander solo puede ir una copia" : `Solo pueden ir ${maxCopias(c)} copias` });
    }
    const nombres = (l) => l.slice(0, 4).map((i) => C(i).es).join(", ") + (l.length > 4 ? ` y ${l.length - 4} más` : "");
    // Nivel pedido: fuera lo que sus normas no admiten. Si es para bajar, nada de compras caras.
    const med = e.normas ? medidor(m, e.normas) : null, lim = med && e.nivel ? LIMITES[Math.ceil(e.nivel / 2)] : null, of = (i) => med.grupo.has(i), mana = (i) => med.grupo.get(i) === "mana";
    if (med && lim) {
        const hay = [...original.keys()].filter((i) => !(C(i).ident & ~ident)), flojo = (a, b) => Number(clavadas.has(a)) - Number(clavadas.has(b)) || C(a).fama - C(b).fama, echa = (l, cuantas, por) => { for (const i of l.sort(flojo).slice(0, Math.max(0, cuantas))) {
            if (clavadas.has(i)) {
                avisos.push(`${C(i).es} no cabe en el nivel ${e.nivel}, pero la has marcado para quedarse.`);
                continue;
            }
            if (!fuera.some((x) => x.i === i)) {
                fuera.push({ i, por });
                no.add(i);
            }
        } }, quedan = (f) => hay.filter((i) => f(i) && !no.has(i)), ya = (f) => e.jefes.filter(f).length;
        if (!lim.tierras)
            echa(quedan((i) => med.sinTierras.has(i)), 99, "Deja a la mesa sin tierras, y a ese nivel no se admite");
        echa(quedan(mana), quedan(mana).length + ya(mana) - lim.mana, "Es maná rápido de la lista oficial");
        echa(quedan(of), quedan(of).length + ya(of) - lim.of, lim.of ? `A ese nivel solo caben ${lim.of} de la lista oficial` : "Está en la lista oficial de las que cambian la partida");
        echa(quedan((i) => med.turnos.has(i)), quedan((i) => med.turnos.has(i)).length - lim.turnos, "Con dos cartas de turno extra ya se sube de nivel");
        const echadas = [...new Set(fuera.map((x) => x.i))].filter((i) => no.has(i));
        if (echadas.length)
            fallos.push(`Para el nivel ${e.nivel} sobra${echadas.length > 1 ? "n" : ""} ${nombres(echadas)}.`);
    }
    // Combos: los que lleva se cuidan, o se rompen si no quiere ninguno.
    const conJefes = (h) => new Set([...h.keys(), ...e.jefes]), limpias = new Map([...original].filter(([i]) => !(C(i).ident & ~ident))), pesa = (i) => (e.jefes.includes(i) ? 9 : 0) + (clavadas.has(i) ? 4 : 0) + C(i).fama;
    for (const x of fuera)
        if (no.has(x.i))
            limpias.delete(x.i);
    const romper = (c) => e.sinCombos || (lim !== null && !lim.dos && (c.dos || c.da === "turnos"));
    let antesCombos = e.combos ? buscarCombos(e.combos, conJefes(limpias), pesa) : [];
    const respetados = antesCombos.filter((c) => !romper(c));
    if (e.combos)
        antesCombos = antesCombos.filter(romper);
    if (e.combos)
        for (let k = 0; k < 12 && antesCombos.length; k++) {
            const c = antesCombos[0], q = c.cartas.filter((i) => !e.jefes.includes(i) && !clavadas.has(i)).sort((a, b) => (c.otras[c.cartas.indexOf(a)].length - c.otras[c.cartas.indexOf(b)].length) || C(a).fama - C(b).fama)[0];
            if (q === undefined) {
                avisos.push(`No puedo romper el combo de ${c.cartas.map((i) => C(i).es).join(" y ")}: esas cartas están marcadas para quedarse.`);
                antesCombos = antesCombos.slice(1);
                continue;
            }
            fuera.push({ i: q, por: `Hace combo con ${c.cartas.filter((i) => i !== q).map((i) => C(i).es).join(" y ")}` });
            fallos.push(`Lleva un combo${e.sinCombos ? "" : " de dos cartas"}: ${c.cartas.map((i) => C(i).es).join(" + ")}.`);
            limpias.delete(q);
            no.add(q);
            antesCombos = buscarCombos(e.combos, conJefes(limpias), pesa).filter(romper);
        }
    antesCombos = respetados;
    for (const c of antesCombos)
        for (const i of c.cartas)
            clavadas.add(i);
    const mal = [...new Set(fuera.map((x) => x.i))].filter((i) => C(i).ident & ~ident || original.get(i) > maxCopias(C(i))), deColor = mal.filter((i) => C(i).ident & ~ident), repes = mal.filter((i) => !(C(i).ident & ~ident));
    if (deColor.length)
        fallos.push(`${deColor.length === 1 ? "Una carta no es" : `${deColor.length} cartas no son`} de los colores del comandante: ${nombres(deColor)}.`);
    if (repes.length)
        fallos.push(`${repes.length === 1 ? "Hay una carta repetida" : `Hay ${repes.length} cartas repetidas`}: ${nombres(repes)}.`);
    if (!jefe.lider)
        fallos.push(`${jefe.es} no puede ser tu comandante.`);
    const quitar = (map, i) => { const n = (map.get(i) ?? 0) - 1; if (n > 0)
        map.set(i, n);
    else
        map.delete(i); };
    const sano = new Map(original);
    for (const x of fuera)
        quitar(sano, x.i);
    const suma = (x) => [...x.values()].reduce((a, b) => a + b, 0), trae = suma(original), van = trae + e.jefes.length + (e.aparte ?? 0); /* «aparte»: cartas del mazo que esta base no conoce; ocupan su sitio y no se tocan */
    if (van !== 100)
        fallos.push(van > 100 ? `Tiene ${van} cartas: sobran ${van - 100}.` : `Tiene ${van} cartas: faltan ${100 - van}.`);
    // --- de qué va y con qué se mide
    const lista0 = [...sano.keys()], ejes = elegirEjes(m, e.jefes, lista0, e.temas), metas = USOS.map((u, k) => { const x = METAS[est][u].slice(); if (e.jefes.some((j) => C(j).usos[k] >= 1))
        x[0] = Math.max(0, x[0] - 1); return x; });
    const D = ejes.map((x) => Float32Array.from(m.cartas, (c) => ((c.da.get(x.tema) ?? 0) / 3) * probada(c, pesos.cruce))), B = ejes.map((x) => Float32Array.from(m.cartas, (c) => ((c.busca.get(x.tema) ?? 0) / 3) * probada(c, pesos.cruce)));
    const abarata = (jefe.papeles.get(m.papel.get("abarata")) ?? 0) >= 2 || [...jefe.busca].some(([t, w]) => m.datos.temas[t] === "coste_alto" && w >= 2) || ejeCaro(m, ident, ejes), tT = m.tema.get("tierras") ?? -1, deTierras = ejes.some((x) => x.clave === "tierras") || lista0.filter((i) => !C(i).tierra && Math.max(C(i).da.get(tT) ?? 0, C(i).busca.get(tT) ?? 0) >= 2).length >= 9;
    const simbolosDe = (h) => { const s = [0, 0, 0, 0, 0]; for (const [i, n] of h)
        if (!C(i).tierra)
            C(i).simbolos.forEach((x, k) => { s[k] += x * n; }); for (const j of e.jefes)
        C(j).simbolos.forEach((x, k) => { s[k] += x * 2; }); return s; };
    /** Cuántas tierras conviene, según lo que cuestan las cartas. Las que son carta y tierra a la vez cuentan media. */
    const conviene = (h) => { let s = 0, n = 0, b = 0, media = 0; for (const [i, k] of h) {
        const c = C(i);
        if (c.tierra)
            continue;
        s += c.mv * k;
        n += k;
        if (c.mv <= 2 && (c.usos[0] >= 1 || c.usos[1] >= 0.5))
            b += k;
        if (c.dorsoTierra)
            media += k / 2;
    } return Math.round(cuantasTierras(n ? s / n : 3, b, est) + (deTierras ? 2 : 0) - media); };
    const nTierras = (h) => { let n = 0; for (const [i, k] of h)
        if (C(i).tierra)
            n += k; return n; };
    const fuerte = mu ? empujar(med, ident, mu) : null, objetivo = conviene(sano), hueco = T - objetivo, parece = encaje(m, e.jefes, lista0, conEncaje), extra = parece.map((v, i) => v + (!C(i).tierra && C(i).mv <= 2 && C(i).usos[0] >= 1 ? 0.6 : 0) + (meter.has(i) ? 60 : 0) + (fuerte ? fuerte.extra[i] : 0));
    const guardado = new Map([...meter].filter((i) => C(i).tierra).map((i) => [i, 60])), montar = (h, gasto = 0) => { const s = { cu: new Cuenta(ejes, est, pesos, metas, hueco, nc >= 3 ? 0.18 : nc === 2 ? 0.07 : 0, nc ? 2.5 : 0, D, B), ti: new Tierras(ident, simbolosDe(h), Math.max(nTierras(h), objetivo - 2), ejes, guardado), hay: new Map(h), gasto }; s.cu.extra = extra; s.cu.empuje = fuerte?.empuje ?? null; if (abarata)
        s.cu.pesadas = 0.5; for (const [i, n] of h)
        for (let k = 0; k < n; k++)
            (C(i).tierra ? s.ti : s.cu).mover(C(i), 1); return s; };
    const cuesta = (i) => (original.has(i) ? 0 : Math.max(0, precio(C(i))));
    const mete = (s, i) => { (C(i).tierra ? s.ti : s.cu).mover(C(i), 1); if ((s.hay.get(i) ?? 0) === 0)
        s.gasto += cuesta(i); s.hay.set(i, (s.hay.get(i) ?? 0) + 1); }, saca = (s, i) => { (C(i).tierra ? s.ti : s.cu).mover(C(i), -1); quitar(s.hay, i); if (!s.hay.has(i))
        s.gasto -= cuesta(i); };
    // --- con qué se puede cambiar
    const vale = (c) => (c.ident & ~ident) === 0 && !no.has(c.i) && !evitar.some((x) => (c.papeles.get(x) ?? 0) >= 2), pagable = (c) => mia(c.i) || (!e.soloMias && c.precio >= 0 && c.precio <= bolsa && (e.precioMax == null || c.precio <= e.precioMax));
    const suelta = sueltas(m, ejes, pesos), peso = (c) => suelta[c.i] + extra[c.i] + c.usos.reduce((a, b) => a + b, 0) * 0.5, orden = m.cartas.filter((c) => !c.tierra && vale(c) && pagable(c)).sort((a, b) => peso(b) - peso(a)), eleg = new Set(orden.slice(0, 900));
    USOS.forEach((_, k) => { let n = 0; for (const c of orden)
        if (c.usos[k] >= 0.5 && n++ < 90)
            eleg.add(c); });
    {
        let n = 0;
        if (bolsa < Infinity)
            for (const c of orden)
                if (c.precio <= Math.max(25, bolsa / 40) && n++ < 500)
                    eleg.add(c);
    }
    for (const i of [...sano.keys(), ...meter])
        if (!C(i).tierra)
            eleg.add(C(i));
    const cartas = [...eleg], tierras = [...new Set([...m.cartas.filter((c) => c.tierra && vale(c) && (c.basica ? m.basicas.includes(c.i) && c.ident & ident : pagable(c) && c.fama > 0.1)), ...[...lista0, ...meter].map(C).filter((c) => c.tierra)])];
    if (!nc) {
        const w = m.cartas.find((c) => c.nombre === "Wastes");
        if (w)
            tierras.push(w);
    }
    // Hay cartas muy fuertes que fuera de su mazo no hacen nada: esas no se recomiendan.
    const cuentaTipo = (t) => { let x = 0; const re = m.papel.get("reanima"); for (const [i, k] of limpias) {
        const c = C(i);
        if (t === "reanima" ? (c.papeles.get(re) ?? 0) >= 2 : t === "leyenda" ? /Legendary (Creature|Planeswalker)/.test(c.tipo) && c.mv <= 3 : t === "artenca" ? /Artifact|Enchantment/.test(c.tipo) : t === "hechizo" ? /Instant|Sorcery/.test(c.tipo) : t === "criatura" ? /Creature/.test(c.tipo) : t === "artefacto" ? /Artifact/.test(c.tipo) : /Enchantment/.test(c.tipo))
            x += k;
    } return x; };
    const noRinden = new Set();
    if (e.normas)
        for (const [i, [t, x]] of Object.entries(e.normas.piden))
            if (!meter.has(+i) && !original.has(+i) && !(C(+i).ident & ~ident) && (t === "combo" || (t === "leyenda" && e.jefes.some((j) => C(j).mv <= 3) ? false : cuentaTipo(t) < x)))
                noRinden.add(+i);
    const cabeNivel = (s, c) => { if (noRinden.has(c.i))
        return false; if (!med || !lim)
        return true; if (!lim.tierras && med.sinTierras.has(c.i))
        return false; if (of(c.i)) {
        if (!lim.of || (mana(c.i) && !lim.mana))
            return false;
        let a = e.jefes.filter(of).length, b = e.jefes.filter(mana).length;
        for (const i of s.hay.keys())
            if (of(i)) {
                a++;
                if (mana(i))
                    b++;
            }
        if (a >= lim.of || (mana(c.i) && b >= lim.mana))
            return false;
    } if (med.turnos.has(c.i) && lim.turnos < 9) {
        let t = 0;
        for (const i of s.hay.keys())
            if (med.turnos.has(i))
                t++;
        if (t >= lim.turnos)
            return false;
    } return true; };
    const cabe = (s, c) => cabeNivel(s, c) && (s.hay.get(c.i) ?? 0) < Math.max(sano.get(c.i) ?? 0, c.basica ? 99 : 1) && s.gasto + (s.hay.has(c.i) ? 0 : cuesta(c.i)) <= bolsa;
    const mejorEntrar = (s, deTierra, lambda) => { let q = null, mj = -Infinity; const base = deTierra ? s.ti.valor() : 0; for (const c of deTierra ? tierras : cartas) {
        if (!cabe(s, c))
            continue;
        const v = (deTierra ? s.ti.valor(undefined, c) - base : s.cu.cambio(c)) - lambda * cuesta(c.i);
        if (v > mj) {
            mj = v;
            q = c.i;
        }
    } return q; };
    const peorSalir = (s, deTierra) => { let q = null, mj = -Infinity; const base = deTierra ? s.ti.valor() : 0; for (const i of s.hay.keys()) {
        const c = C(i);
        if (c.tierra !== deTierra || clavadas.has(i))
            continue;
        const v = deTierra ? s.ti.valor(c) - base : s.cu.cambio(c, -1);
        if (v > mj) {
            mj = v;
            q = i;
        }
    } return q; };
    // Lo que el nivel obliga a quitar cuenta dentro de las cartas que se pueden cambiar.
    const pedidos = e.cambios ?? 10, tope = lim ? Math.max(0, pedidos - new Set(fuera.map((x) => x.i)).size) : pedidos;
    /** Hace todo el trabajo cobrando «lambda» por céntimo: se prueba con varios precios y gana el mejor mazo. */
    const trabajar = (lambda) => {
        const s = montar(sano);
        let n = suma(s.hay), flojo = false;
        // 1. Que tenga las cartas que tiene que tener, con las tierras que le convienen.
        while (n > T) {
            const q = peorSalir(s, nTierras(s.hay) > objetivo) ?? peorSalir(s, nTierras(s.hay) <= objetivo);
            if (q === null)
                break;
            saca(s, q);
            n--;
        }
        while (n < T) {
            const q = mejorEntrar(s, nTierras(s.hay) < objetivo, lambda) ?? mejorEntrar(s, true, lambda);
            if (q === null)
                break;
            mete(s, q);
            n++;
        }
        const arreglado = new Map(s.hay), nuevas = () => { let k = 0; for (const [i, c] of s.hay)
            k += Math.max(0, c - (arreglado.get(i) ?? 0)); return k; };
        // 2. Tierras de más o de menos. Una arriba o abajo no se nota.
        for (let k = 0; k < tope; k++) {
            const o = conviene(s.hay), d = nTierras(s.hay) - o;
            if (d >= -1 && d <= (deTierras ? 4 : 2))
                break;
            const x = peorSalir(s, d > 0);
            if (x === null)
                break;
            saca(s, x);
            const y = mejorEntrar(s, d < 0, lambda);
            if (y === null) {
                mete(s, x);
                break;
            }
            mete(s, y);
        }
        // 3. Cambio a cambio: siempre el que más suma. Lo ya cambiado se puede volver a cambiar.
        const suma0 = (h) => medir(med, e.jefes, h, []).fuerza, resto = mu < 0 ? medir(med, e.jefes, arreglado, e.combos ? buscarCombos(e.combos, conJefes(arreglado), pesa) : []).fuerza - suma0(arreglado) : 0;
        for (let k = 0; k < tope + 30; k++) {
            if (mu < 0 && suma0(s.hay) + resto <= e.nivel + 0.38)
                break;
            const van = nuevas(), base = s.ti.valor();
            let mj = 0, par = null;
            const extra = (i, signo) => { const h = s.hay.get(i) ?? 0, a = arreglado.get(i) ?? 0; return signo > 0 ? (h >= a ? 1 : 0) : h > a ? -1 : 0; };
            const mira = (x, y, v) => { const mas = extra(x, -1) + extra(y, 1); if (van + mas > tope)
                return; const g = v - lambda * (cuesta(y) - (s.hay.get(x) === 1 ? cuesta(x) : 0)); if (g < (mas > 0 ? UMBRAL : 0.08))
                return; if (g > mj) {
                mj = g;
                par = [x, y];
            } };
            const salen = [...s.hay.keys()].filter((i) => !C(i).tierra && !clavadas.has(i)).map((i) => ({ i, x: s.cu.cambio(C(i), -1) + lambda * cuesta(i) })).sort((a, b) => b.x - a.x).slice(0, 16);
            const entran = cartas.filter((c) => cabe(s, c)).map((c) => ({ c, x: s.cu.cambio(c) - lambda * cuesta(c.i) })).sort((a, b) => b.x - a.x).slice(0, 110);
            for (const { i } of salen) {
                const q = s.cu.cambio(C(i), -1);
                s.cu.mover(C(i), -1);
                for (const { c } of entran)
                    if (c.i !== i)
                        mira(i, c.i, q + s.cu.cambio(c));
                s.cu.mover(C(i), 1);
            }
            const lt = [...s.hay.keys()].filter((i) => C(i).tierra && !clavadas.has(i)).map((i) => ({ i, x: s.ti.valor(C(i)) })).sort((a, b) => b.x - a.x).slice(0, 9).map((x) => x.i), et = tierras.filter((c) => cabe(s, c)).map((c) => ({ c, x: s.ti.valor(undefined, c) - lambda * cuesta(c.i) })).sort((a, b) => b.x - a.x).slice(0, 14).map((x) => x.c);
            for (const x of lt)
                for (const c of et)
                    if (c.i !== x)
                        mira(x, c.i, s.ti.valor(C(x), c) - base);
            if (!par) {
                flojo = true;
                break;
            }
            saca(s, par[0]);
            mete(s, par[1]);
        }
        return { s, arreglado, flojo: flojo && nuevas() < tope, v: s.cu.valor() + s.ti.valor() };
    };
    const pruebas = (bolsa === Infinity ? [baja ? 0.004 : 0.00012] : bolsa === 0 ? [0] : prisa ? [0.0004, 0.0025] : [0.0001, 0.0004, 0.001, 0.0025, 0.006, 0.015]).map(trabajar), r = pruebas.reduce((a, b) => (b.v > a.v + 1e-9 ? b : a));
    const combosFin = e.combos ? buscarCombos(e.combos, conJefes(r.s.hay), pesa) : [];
    for (const i of meter)
        if (!r.s.hay.has(i))
            avisos.push(`No me llega para meter ${C(i).es}${tope ? "" : ": no me dejas cambiar ninguna carta"}.`);
    // --- ponerlo en orden: primero lo obligado, luego lo que más mejora
    const cambios = [];
    let gastado = 0;
    const s = montar(original.size ? sano : new Map());
    const apuntar = (clase, sale, entra, gana, porqueSale, porqueEntra) => { const p = entra === null ? 0 : cuesta(entra); gastado += p; cambios.push({ clase, sale, entra, precio: entra !== null && !mia(entra) && C(entra).precio < 0 ? -1 : p, suma: gastado, mia: entra !== null && (mia(entra) || original.has(entra)), gana, porqueSale, porqueEntra, uso: entra === null ? null : C(entra).tierra ? "tierra" : porque(m, C(entra), ejes, jefe).uso }); };
    const resta = (a, b) => { const l = []; for (const [i, n] of a)
        for (let k = b.get(i) ?? 0; k < n; k++)
            l.push(i); return l; };
    const porEntra = (c) => {
        if (meter.has(c.i)) {
            const k = combosFin.find((x) => x.cartas.includes(c.i));
            return k ? `Completa un combo con ${k.cartas.filter((i) => i !== c.i).map((i) => C(i).es).join(" y ")}` : "La has pedido tú";
        }
        if (mu > 0 && med.grupo.has(c.i))
            return "Está en la lista oficial de las que cambian la partida";
        if (c.tierra) {
            const x = letras(c.colores & ident);
            return c.basica ? "Hace falta más maná de ese color" : `${x.length > 1 ? `Da ${x.length} de tus colores` : x ? "Da tu color" : "Es una tierra que además ayuda"}${c.girada ? "" : c.aMedias ? "" : " y no entra girada"}`;
        }
        const p = porque(m, c, ejes, jefe), l = p.motivos.slice(0, 2);
        for (let k = 0; k < USOS.length; k++)
            if (c.usos[k] >= 0.7 && s.cu.usos[k] < metas[k][0] - 0.4) {
                l.unshift(`Vas corto en ${{ rampa: "maná extra", robo: "robar cartas", quita: "quitar amenazas", barrido: "limpiar la mesa", protege: "proteger lo tuyo", recupera: "recuperar del cementerio", remate: "cartas para rematar" }[USOS[k]]}`);
                break;
            }
        const corto = l[0]?.startsWith("Vas corto");
        return l.filter((x) => !corto || !Object.values(USO_ES).includes(x)).slice(0, 2).join(". ") || (parece[c.i] > 0.5 ? "Encaja con lo que ya hace tu mazo" : c.fama > 0.35 ? "Muy jugada en estos colores" : "Rinde más que la que sale");
    };
    const porSale = (c, entra) => {
        if (mu < 0 && !c.tierra && !entra?.tierra && puntos(med, c, ident) >= 0.1)
            return `Pesa mucho para el nivel ${e.nivel}`;
        if (c.tierra) {
            if (entra && !entra.tierra)
                return `Llevas ${nTierras(s.hay)} tierras y te basta con ${conviene(s.hay)}`;
            if (!(c.colores & ident) && nc)
                return "No da maná de tus colores";
            if (c.girada)
                return "Entra girada";
            return c.basica ? "Ya tienes de sobra de ese color" : "Aporta poco en este mazo";
        }
        if (entra?.tierra)
            return `Llevas ${nTierras(s.hay)} tierras y convienen ${conviene(s.hay)}`;
        const l = [], sirve = ejes.reduce((n, x) => n + aporta(c, x), 0);
        for (let k = 0; k < USOS.length; k++)
            if (c.usos[k] >= 0.7 && s.cu.usos[k] > metas[k][1]) {
                l.push(`Ya llevas ${Math.round(s.cu.usos[k])} para ${USO_ES[USOS[k]].toLowerCase()}`);
                break;
            }
        const q = casilla(c.mv);
        if (c.mv >= 5 && s.cu.curva[q] > (CURVA[est][q] * hueco) / 60)
            l.push(`Cuesta ${c.mv} y ya llevas ${s.cu.curva[q]} de ese coste`);
        if (ejes.length && sirve < 0.35 && parece[c.i] < 0.6)
            l.push("No tiene que ver con tus temas");
        if (parece[c.i] < -0.3 && !l.some((x) => x.startsWith("No tiene")))
            l.push("Se parece poco al resto del mazo");
        if (c.fama < 0.3)
            l.push("Se juega poco");
        if (!l.length && c.usos.every((x) => x < 0.5))
            l.push("No cubre nada que te falte");
        return l.slice(0, 2).join(". ") || "Es de las que menos aportan aquí";
    };
    const ganaPar = (x, y) => { let v = 0; if (x !== null) {
        if (C(x).tierra)
            v += s.ti.valor(C(x), y !== null && C(y).tierra ? C(y) : undefined) - s.ti.valor();
        else
            v += s.cu.cambio(C(x), -1);
    } if (y !== null) {
        if (C(y).tierra) {
            if (x === null || !C(x).tierra)
                v += s.ti.valor(undefined, C(y)) - s.ti.valor();
        }
        else if (x !== null && !C(x).tierra) {
            s.cu.mover(C(x), -1);
            v += s.cu.cambio(C(y));
            s.cu.mover(C(x), 1);
        }
        else
            v += s.cu.cambio(C(y));
    } return v; };
    // Arreglos: cada carta que no puede estar se cambia por una de las que entran a la fuerza. Lo que entra es lo del mazo final, para no comprar nada dos veces.
    {
        const meten = resta(r.s.hay, sano), quitan = resta(sano, r.s.hay), hacen = T - suma(sano), eligeE = (x) => { let q = -1, mj = -Infinity; meten.forEach((y, k) => { const v = ganaPar(null, y) + (x !== null && C(x).tierra === C(y).tierra ? 3 : 0) + (C(y).tierra && nTierras(s.hay) < objetivo ? 1 : 0); if (v > mj) {
            mj = v;
            q = k;
        } }); return q < 0 ? null : meten.splice(q, 1)[0]; };
        let faltan = hacen;
        const fila = fuera.slice();
        while (fila.length || faltan > 0) {
            const x = fila.shift(), y = faltan > 0 ? eligeE(x?.i ?? null) : null;
            if (!x && y === null)
                break;
            faltan--;
            const pe = y === null ? "" : porEntra(C(y)), g = y === null ? 0 : ganaPar(null, y);
            apuntar("arreglo", x?.i ?? null, y, g, x?.por ?? "", pe || "Falta una carta");
            if (y !== null)
                mete(s, y);
        }
        for (let k = 0; k < -hacen; k++) {
            let q = -1, mj = -Infinity;
            quitan.forEach((x, j) => { const v = ganaPar(x, null); if (v > mj) {
                mj = v;
                q = j;
            } });
            if (q < 0)
                break;
            const [x] = quitan.splice(q, 1);
            apuntar("arreglo", x, null, mj, porSale(C(x), null), "");
            saca(s, x);
        }
        const tie = (l) => l.filter((i) => C(i).tierra).length;
        while (quitan.length && meten.length) {
            // Las que cambian el número de tierras van delante: es lo que más partidas pierde.
            const dif = tie(meten) - tie(quitan);
            let mj = -Infinity, a = 0, b = 0;
            quitan.forEach((x, j) => meten.forEach((y, k) => { const X = C(x), Y = C(y); if (dif > 0 ? X.tierra || !Y.tierra : dif < 0 ? !X.tierra || Y.tierra : X.tierra !== Y.tierra)
                return; const v = ganaPar(x, y) + (X.usos.some((u, q) => u >= 0.7 && Y.usos[q] >= 0.7) ? 0.25 : 0); if (v > mj) {
                mj = v;
                a = j;
                b = k;
            } }));
            if (mj === -Infinity)
                break;
            const x = quitan[a], y = meten[b], X = C(x), Y = C(y), g = ganaPar(x, y);
            quitan.splice(a, 1);
            meten.splice(b, 1);
            apuntar(X.tierra !== Y.tierra ? "tierras" : X.tierra ? "tierra" : "carta", x, y, g, porSale(X, Y), porEntra(Y));
            saca(s, x);
            mete(s, y);
        }
    }
    // --- antes y después
    const foto = (h, sinArreglar) => {
        const q = montar(h), usos = {}, curva = [0, 0, 0, 0, 0, 0], fuentes = [0, 0, 0, 0, 0];
        let mv = 0, n = 0, total = 0, giradas = 0;
        USOS.forEach((u, k) => { usos[u] = Math.round(q.cu.usos[k] * 10) / 10; });
        for (const [i, k] of h) {
            const c = C(i);
            if (!c.tierra) {
                mv += c.mv * k;
                n += k;
                curva[casilla(c.mv)] += k;
            }
            else {
                if (c.girada)
                    giradas += k;
                for (let x = 0; x < 5; x++)
                    if (c.colores & ident & (1 << x))
                        fuentes[x] += k;
            }
            if (!c.basica)
                total += Math.max(0, c.precio) * k;
        }
        return { cartas: suma(sinArreglar ?? h) + e.jefes.length, tierras: nTierras(h), usos, curva, medio: n ? mv / n : 0, fuentes, giradas, valor: q.cu.valor() + q.ti.valor(), total, arranque: prisa ? VACIO : arranque(m, comoMazo(h), 4000, 97) };
    };
    const comoMazo = (h) => ({ comandante: e.jefes[0], cartas: [...h].map(([i, n]) => ({ carta: i, copias: n, uso: C(i).tierra ? "tierra" : "otra" })) });
    const fin = r.s, final = e.jefes.map((j) => ({ carta: j, copias: 1, mia: true, uso: "comandante", motivos: ejes.map((x) => x.nombre), valor: 0 }));
    for (const [i, n] of fin.hay) {
        const c = C(i);
        if (c.tierra) {
            const x = letras(c.colores & ident);
            final.push({ carta: i, copias: n, mia: mia(i) || original.has(i), uso: "tierra", motivos: c.basica ? [] : [x.length > 1 ? `Da ${x.length} de tus colores` : x ? "Da tu color" : "Tierra con ayuda propia"], valor: 0 });
        }
        else
            final.push({ carta: i, copias: n, mia: mia(i) || original.has(i), ...porque(m, c, ejes, jefe), valor: -fin.cu.cambio(c, -1) });
    }
    const flojas = [...fin.hay.keys()].filter((i) => !C(i).tierra && original.has(i)).sort((a, b) => fin.cu.cambio(C(b), -1) - fin.cu.cambio(C(a), -1)).slice(0, 5);
    if (!ejes.length)
        avisos.push("No veo un tema claro. Si eliges uno, los cambios irán mejor dirigidos.");
    const nFin = suma(fin.hay);
    if (nFin < T)
        avisos.push(`Con esas condiciones no llego a 100 cartas: faltan ${T - nFin}.`);
    if (nFin > T)
        avisos.push(`Sobran ${nFin - T} cartas y todas están marcadas para no tocarlas.`);
    if (e.jefes.length > 1)
        avisos.push("Las partidas de prueba solo cuentan con el primero de los dos comandantes.");
    const sin = cambios.filter((x) => x.precio < 0).length;
    if (sin)
        avisos.push(`${sin} ${sin === 1 ? "carta no tiene" : "cartas no tienen"} precio.`);
    if (bolsa < Infinity && r.s.gasto > bolsa)
        avisos.push(`Me paso de ${eur(bolsa)}.`);
    const nivel = (h) => (med ? medir(med, e.jefes, h, e.combos ? buscarCombos(e.combos, conJefes(h), pesa) : []) : null), nivelFin = nivel(fin.hay);
    if (e.par && e.par.every((i) => fin.hay.has(i) || e.jefes.includes(i)))
        avisos.push(`A nivel ${e.nivel} se suele ganar con un combo corto, así que he buscado uno barato: ${e.par.map((i) => C(i).es).join(" + ")}. Si no quieres combos, pídelo sin ellos.`);
    if (e.nivel && nivelFin && !prisa && nivelFin.nivel !== e.nivel)
        avisos.push(`Con ${pedidos === 1 ? "un cambio" : `${pedidos} cambios`}${bolsa < Infinity ? ` y ${eur(bolsa)}` : ""} se queda en el nivel ${nivelFin.nivel}. Para llegar al ${e.nivel}, deja cambiar más cartas${bolsa < Infinity && nivelFin.nivel < e.nivel ? " o gasta más" : ""}.`);
    return { nivelAntes: nivel(original), nivel: nivelFin, jefes: e.jefes, ejes, metas: Object.fromEntries(USOS.map((u, k) => [u, metas[k]])), objetivo: conviene(fin.hay), fallos, cambios, antes: foto(sano, original), despues: foto(fin.hay), final, flojas, listo: r.flojo, avisos, gasto: gastado,
        combos: combosFin.map((c) => ({ ...c, nuevo: !antesCombos.some((a) => a.nombre === c.nombre) && !c.cartas.every((i) => original.has(i) || e.jefes.includes(i)) })),
        casi: e.combos && !e.sinCombos ? aUnaCarta(m, e.combos, conJefes(fin.hay), (i) => (C(i).ident & ~ident) === 0 && !no.has(i) && (mia(i) || (!e.soloMias && C(i).precio >= 0 && (e.precioMax == null || C(i).precio <= e.precioMax) && C(i).precio <= bolsa)), (i) => Math.max(0, precio(C(i))), mia) : [] };
}
/** De qué va el mazo: los temas de los comandantes, pesados por lo que el mazo lleva de cada uno. Un tema que el comandante admite y el mazo no toca casi no cuenta. */
export function elegirEjes(m, jefes, mazo, pedidos = []) {
    const s = new Map(), l0 = mazo.filter((i) => !m.cartas[i].tierra), falta = Math.max(1, l0.length / 62);
    for (const j of jefes)
        for (const x of buscarEjes(m, j, pedidos, 9, mazo)) {
            const y = s.get(x.tema);
            if (!y || x.fuerza > y.fuerza)
                s.set(x.tema, { ...x });
        }
    for (const x of s.values()) {
        if (x.pedido) {
            x.fuerza *= 1.6;
            continue;
        }
        let d = 0, b = 0;
        for (const i of l0) {
            if ((m.cartas[i].da.get(x.tema) ?? 0) >= 2)
                d++;
            if ((m.cartas[i].busca.get(x.tema) ?? 0) >= 2)
                b++;
        }
        const loDa = jefes.some((j) => (m.cartas[j].da.get(x.tema) ?? 0) >= 2);
        x.fuerza *= 0.15 + 0.85 * Math.min(1.25, (loDa ? d * 0.6 + b : d + b * 0.3) / (12 * falta));
    }
    const l = [...s.values()].sort((a, b) => Number(b.pedido) - Number(a.pedido) || b.fuerza - a.fuerza).slice(0, Math.max(3, pedidos.length)), fuertes = l.filter((x) => x.pedido || x.fuerza >= l[0].fuerza * 0.3), suma = fuertes.reduce((n, x) => n + x.fuerza, 0) || 1;
    for (const x of fuertes)
        x.fuerza = (x.fuerza / suma) * Math.min(3, 1.2 + fuertes.length * 0.6);
    return fuertes;
}
/** Lista para copiar en cualquier programa. */
export const listaFinal = (m, x, es = false) => { const n = (i) => (es ? m.cartas[i].es : m.cartas[i].nombre); return ["Commander", ...x.jefes.map((i) => `1 ${n(i)}`), "", "Deck", ...x.final.filter((p) => p.uso !== "comandante").map((p) => `${p.copias} ${n(p.carta)}`)].join("\n"); };
