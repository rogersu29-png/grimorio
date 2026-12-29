// node --experimental-strip-types supabase/functions/sync-cardmarket/sane.test.ts
import assert from "node:assert/strict";
import { sane } from "./sane.ts";

assert.equal(sane(2, 1756, 2852), 1756, "Counterspell de Secret Lair: a 0,02 € no lo vende nadie");
assert.equal(sane(2, 39, 2409), 39, "una venta suelta no infla la media: manda la menor");
assert.equal(sane(844, 700, 800), 844, "un precio normal no se toca");
assert.equal(sane(100, 499, 499), 100, "justo por debajo de cinco veces, tampoco");
assert.equal(sane(2, 4, 3), 2, "las de céntimos se quedan como están");
assert.equal(sane(2, 0, 900), 2, "sin oferta no hay con qué comprobar");
assert.equal(sane(2, 900, 0), 2, "sin media, tampoco");
assert.equal(sane(0, 900, 900), 0, "sin tendencia sigue sin precio");
console.log("precios: todo correcto");
