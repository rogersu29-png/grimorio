# Motor del creador de mazos

Es el programa que hizo la conversación del juego (`claude/base-de-cartas.md`), sin dependencias. Sale de sus archivos `.ts` quitando los tipos: aquí no se edita a mano.

- `forja.js`: crea un mazo de Commander, propone comandantes, entiende lo que se escribe y prueba manos.
- `optimizar.js`: propone cambios en un mazo que ya existe y, si se le pide, lo lleva a un nivel de mesa. `aparte`: cuántas cartas del mazo no están en la base.
- `combos.js`: busca combos dentro de un mazo y los que están a una carta.
- `nivel.js`: mide el nivel de mesa, del 1 al 10, y el oficial que le toca, del 1 al 5.
- `a-medida.js`: un mazo nuevo de principio a fin, con el nivel que se pida.

Las cartas que cuentan para las normas oficiales van en `apoyo.dat` (`rules`), con los demás datos. Son las del 14 de diciembre de 2026 y Wizards las cambia cada pocos meses.

La app lo usa desde `../forger.ts`. Los datos se preparan con `scripts/creador.mjs`.
