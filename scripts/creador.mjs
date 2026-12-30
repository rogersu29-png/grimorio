// Prepara lo que se descarga para crear mazos. Uso: node scripts/creador.mjs CARPETA
// CARPETA lleva cartas.json, vocabulario.json, precons.json, combos.json, normas.json y resumenes.json (salen de la base de cartas analizadas)
// y claves.json: [[primeros 12 caracteres de oracle_id, precio en céntimos, nombre], …] de la tabla «staples».
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
const from = process.argv[2], out = "public/creador", read = (f) => JSON.parse(readFileSync(`${from}/${f}.json`, "utf8")), files = {};
mkdirSync(out, { recursive: true });
const put = (name, data, raw) => { const b = Buffer.isBuffer(data) ? data : gzipSync(JSON.stringify(data), { level: 9 }); writeFileSync(`${out}/${name}`, b); files[name] = { bytes: b.length, hash: createHash("sha256").update(b).digest("hex").slice(0, 12) }; if (raw) files[name].raw = true; };
const cards = read("cartas"), vocabulary = read("vocabulario"), keys = new Map(read("claves").map(([k, , name]) => [name, k]));
const key = (n) => keys.get(n) ?? keys.get(`${n} // ${n}`), lost = cards.filter((c) => !key(c[1])).map((c) => c[1]);
put("cartas.dat", cards);
put("apoyo.dat", { vocabulary, precons: read("precons"), combos: read("combos"), rules: read("normas") });
put("textos.dat", read("resumenes"));
// Seis bytes por carta, en el mismo orden: con ellos se les pone el precio del día. A cero, las que no se han encontrado.
put("claves.dat", Buffer.concat(cards.map((c) => Buffer.from(key(c[1]) ?? "000000000000", "hex"))), true);
writeFileSync("src/lib/forge/pack.json", `${JSON.stringify({ day: vocabulary.hecho, cards: cards.length, files }, null, 1)}\n`);
console.log(`Creador: ${cards.length} cartas, ${Math.round(Object.values(files).reduce((n, f) => n + f.bytes, 0) / 1e5) / 10} MB.`, lost.length ? `Sin clave: ${lost.join(", ")}` : "");
