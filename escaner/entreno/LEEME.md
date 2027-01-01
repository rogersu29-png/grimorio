# Cómo se entrenaron los modelos del escáner

Son dos redes pequeñas, a partir de MobileNetV4, que funcionan dentro del móvil:

- **busca**: encuentra de una vez todas las cartas de una foto y sus cuatro esquinas.
- **ojo**: mira una carta ya recta y da 128 números que la distinguen de las demás, las esquinas corregidas y si está del derecho, del revés o no es una carta.

Ninguna ha visto fotos de verdad: aprenden con fotos inventadas a partir de las imágenes de Scryfall (`vistas.py`, una carta; `escenas.py`, mesas, archivadores y montones), con desenfoque, brillos, sombras, fundas, dedos, etiquetas de precio y cartas gastadas. Las fotos reales solo se usan para comprobar.

## Volver a entrenar

Se hace en las máquinas gratuitas de GitHub, desde una rama que no sea `main`, con esta carpeta copiada en `entreno/` y los `.yml` en `.github/workflows/`:

1. `datos.yml` descarga las imágenes de Scryfall y los fondos de COCO, y las deja en la caché privada de Actions. No se publican.
2. `python entreno/flujo.py ojo ojo 6 12 9` y `python entreno/flujo.py busca busca 6 12 9` escriben los flujos de trabajo: seis máquinas, doce rondas de nueve minutos. En cada ronda cada una entrena por su cuenta y luego se hace la media.
3. Crear `entreno/orden-ojo.json` y `entreno/orden-busca.json` los pone en marcha. Con un sexto número, `flujo.py` sigue desde lo ya aprendido.
4. `indice.yml` (con `entreno/orden-indice.json`) calcula los números de todas las cartas y mide contra ellas con qué parecido hay que fiarse.
5. `python escaner/modelos.py busca.onnx ojo.onnx carpeta` los deja listos para la app. Los archivos van en la rama `escaner-datos`.

Si cambia «ojo», hay que calcular otra vez todo el índice y volver a elegir los umbrales de `src/lib/scan/match.ts`, `live.ts` y `boxReader.ts`.
