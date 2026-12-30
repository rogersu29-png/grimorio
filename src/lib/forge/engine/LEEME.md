# Motor del creador de mazos

`forja.js`, `optimizar.js` y `combos.js` son el programa que hizo la conversación del juego (`claude/base-de-cartas.md`), sin dependencias. Aquí solo se ha añadido `aparte` en `optimizar`: cuántas cartas del mazo no están en la base; y los avisos de «no se llena el mazo» y «anda corto» se han escrito en una sola frase.

- `forja.js`: crea un mazo de Commander, propone comandantes, entiende lo que se escribe y prueba manos.
- `optimizar.js`: propone cambios en un mazo que ya existe.
- `combos.js`: busca combos dentro de un mazo y los que están a una carta.

La app lo usa desde `../forger.ts`. Los datos se preparan con `scripts/creador.mjs`.
