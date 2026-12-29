// Prepara la descarga del escáner: el motor comprimido y la lista de archivos con su tamaño y su huella.
// Los modelos y el índice de cartas vienen de la rama «escaner-datos» y se dejan antes en public/escaner.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
// Después de compilar sobra la copia sin comprimir del motor: son 15 MB que la app no usa.
if (process.argv[2] === "limpiar") { for (const f of readdirSync("dist/assets")) if (f.endsWith(".wasm")) rmSync(`dist/assets/${f}`); process.exit(0); }
const dir = "public/escaner", ROW = 184, need = ["bordes.onnx", "ilustracion.onnx", "texto.onnx", "letras.json", "ediciones-es.json", "ejes.bin", "cartas.bin", "cartas-es.bin"];
if (!need.every((f) => existsSync(`${dir}/${f}`))) { console.log("Escáner: sin datos, se publica sin él."); process.exit(0); }
writeFileSync(`${dir}/motor.dat`, gzipSync(readFileSync("node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm"), { level: 9 }));
// Los índices de cartas nuevas van al final: son pequeños y cambian cada semana.
const names = ["motor.dat", ...need, ...readdirSync(dir).filter((f) => /^nuevas.*\.bin$/.test(f)).sort()];
const files = names.map((name) => { const b = readFileSync(`${dir}/${name}`); return { name, bytes: b.length, hash: createHash("sha256").update(b).digest("hex").slice(0, 12) }; }).filter((f) => f.bytes);
writeFileSync(`${dir}/manifest.json`, JSON.stringify({ cards: files.filter((f) => /^(cartas|nuevas).*\.bin$/.test(f.name)).reduce((n, f) => n + f.bytes / ROW, 0), files }));
console.log(`Escáner: ${files.length} archivos, ${Math.round(files.reduce((n, f) => n + f.bytes, 0) / 1e6)} MB.`);
