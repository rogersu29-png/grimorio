// node --experimental-strip-types supabase/functions/sync-torneos/nivel.test.ts
import assert from "node:assert/strict";
import { RULES, bigByName, formatOf, levelOf, read, unique, worthReading, type Source } from "./nivel.ts";
let n = 0;
const ok = (what: string, a: unknown, b: unknown = true) => { n++; assert.deepEqual(a, b, what); };
const M = "Tournaments/mtgo.com_limited_data/2026/12/27/", L = "Tournaments/melee.gg/2026/11/13/";

ok("un Challenge de 32 se lee", worthReading(`${M}modern-challenge-32-2026-12-2712863277.json`)); ok("uno de 64, también", worthReading(`${M}modern-challenge-64-2026-12-2712863277.json`));
ok("uno de 16 no", worthReading(`${M}modern-challenge-16-2026-12-2712863277.json`), false); ok("una liga no", worthReading(`${M}modern-league-2026-12-2711337.json`), false); ok("una repesca no", worthReading(`${M}modern-last-chance-2026-12-2712863277.json`), false);
ok("un clasificatorio sí", worthReading(`${M}legacy-rc-super-qualifier-2026-12-2712863240.json`)); ok("de las demás webs, todos", worthReading(`${L}cualquiera-1.json`));
const twice = ["challenge-32-2026-12-1312863277", "challenge-32-2026-12-2712863277", "challenge-32-2026-12-2712863278"].map((x) => `${M}modern-${x}.json`);
ok("un torneo publicado con dos fechas se lee una vez, con la de su carpeta", [unique(twice), unique([...twice].reverse())], [[twice[1], twice[2]], [twice[2], twice[1]]]);
ok("los de las demás webs no se juntan", unique([`${L}copa-506008-2026-11-26.json`, `${L}liga-506008-2026-11-26.json`]).length, 2);
ok("por el nombre: el mundial", bigByName("world-championship-32-in-atlanta-usa-standard-471980.json")); ok("por el nombre: un clasificatorio para el regional no", bigByName("regional-championship-qualifier-modern-422008.json"), false);

ok("mundial", levelOf(L, "World Championship 32 in Atlanta, USA", 127), 3); ok("Pro Tour", levelOf(L, "Pro Tour Edge of Eternities in Atlanta, USA", 300), 3);
ok("lo que solo lleva «Pro Tour» en el nombre no lo es", [levelOf(L, "Championship Pro Tour TripleH", 16), levelOf(L, "SUN 9AM - Pro Tour Competitor Second Chance PTQ", 149)], [0, 2]);
ok("repesca", levelOf(L, "LCQ - Modern - SCG CON Los Angeles - Friday - 1:00 pm", 128), 0);
ok("regional", levelOf(L, "Ultimate Guard European Magic Series - Regional Championship Ghent 2026", 900), 3); ok("clasificatorio de tienda para el regional", levelOf(L, "Regional Championship Qualifier at Family Game Knight", 30), 0);
ok("por tamaño", [levelOf(L, "Torneo", 250), levelOf(L, "Torneo", 70), levelOf(L, "Torneo", 40)], [3, 2, 0]); ok("previa del Eternal Weekend", levelOf(L, "FNM Road to Lucca Eternal Weekend 2026", 70), 2);
ok("Commander a cuatro, aunque sea pequeño", [levelOf(L, "cEDH $5K Commander Celebration", 33), levelOf(L, "cEDH de tienda", 16)], [2, 0]);
ok("MTGO", [levelOf(M, "Legacy RC Super Qualifier", 32), levelOf(M, "Modern Challenge 32", 32), levelOf(M, "Modern Challenge 32", 9)], [2, 1, 0]);

const deck = (Result: string, Player = "Ana"): Source["Decks"][0] => ({ Player, Result, AnchorUri: `https://x.es/${Result}`, Mainboard: [{ Count: 3, CardName: "Island" }, { Count: 2, CardName: "Island" }, { Count: 4, CardName: "Brainstorm" }], Sideboard: [{ Count: 1, CardName: "Aragorn, King of Gondor" }] });
const cup = (Formats: string, size: number, Name = "Copa"): Source => ({ Tournament: { Date: "2026-11-01T18:00:00+00:00", Name, Uri: "https://x.es/", Formats }, Decks: ["9th Place", "2st Place", "1st Place", "1st Place", "5-0", "8th Place"].map((r) => deck(r, "leo30#6mueda")), Standings: Array(size).fill(0) });
const big = read(`${L}copa.json`, cup("Modern", 80)); assert(typeof big === "object");
ok("los ocho primeros, en orden y sin repetir puesto", big.decks.map((d) => d.place), [1, 2, 8]); ok("suma las líneas de la misma carta", big.decks[0].main, [["Island", 5], ["Brainstorm", 4]]); ok("quita el código del jugador", big.decks[0].player, "leo30"); ok("con qué reglas se leyó", big.rules, RULES); ok("el día", big.held, "2026-11-01"); ok("banquillo", big.decks[0].side.length === 1 && !big.decks[0].chief.length);
const duel = read(`${L}copa.json`, cup("Duel Commander", 80)); assert(typeof duel === "object"); ok("en Duel Commander, el banquillo es el comandante", duel.decks[0].chief, [["Aragorn, King of Gondor", 1]]);
const four = cup("Commander", 80, "cEDH $5K"); four.Decks[1].Sideboard = [...four.Decks[1].Sideboard, ...four.Decks[1].Sideboard, ...four.Decks[1].Sideboard]; const table = read(`${L}copa.json`, four); assert(typeof table === "object"); ok("en Commander, quien trae banquillo de verdad no vale: no se sabe cuál es su comandante", table.decks.map((d) => d.place), [1, 8]);
ok("sin formato, el del nombre del archivo", [formatOf("a/pro-tour-phyrexia-pioneer-14111-2023-02-17.json"), formatOf("a/x-duel-commander-1.json"), formatOf("a/pro-tour-modern-horizons-3-105258-2024-06-28.json"), formatOf("a/copa-1.json")], ["Pioneer", "Duel Commander", "Modern", null]);
const old = cup("", 80); delete old.Tournament.Formats; ok("y así entra", typeof read(`${L}copa-legacy-9.json`, old), "object"); ok("si tampoco lo dice, se aparta", read(`${L}copa-9.json`, old), "sin formato");
ok("pequeño", read(`${L}copa.json`, cup("Modern", 20)), "20 jugadores"); ok("formato que no se sigue", read(`${L}copa.json`, cup("Premodern", 80)), "formato Premodern");
const chal = read(`${M}modern-challenge-32.json`, cup("Modern", 32, "Modern Challenge 32")); ok("de un Challenge, los cuatro primeros", typeof chal === "object" && chal.level === 1 && chal.decks.map((d) => d.place).join() === "1,2");
console.log(`torneos: ${n} comprobaciones correctas`);
