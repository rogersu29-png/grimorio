// Muestra navegable de la app en una sola página, con datos e ilustraciones inventados: npx vite build -c vite.muestra.config.ts
// Sirve para enseñar una rama antes de publicarla. No cambia nada de la app ni habla con la base de datos.
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const out = "dist-muestra";
export default defineConfig({
  base: "./", publicDir: false,
  build: { outDir: out, emptyOutDir: true, assetsInlineLimit: 1e8, cssCodeSplit: false, modulePreload: false, chunkSizeWarningLimit: 1e5, rolldownOptions: { output: { entryFileNames: "a.js", assetFileNames: "a[extname]", codeSplitting: false } } },
  plugins: [
    { name: "muestra", enforce: "pre",
      // El escáner necesita cámara y modelos que no caben aquí.
      resolveId: (id) => (id.endsWith("/views/ScanView") ? `${import.meta.dirname}/pruebas/muestra/SinEscaner.tsx` : null),
      transformIndexHtml: { order: "pre", handler: (html) => html.replace("/src/main.tsx", "/pruebas/muestra/inicio.ts").replace("<title>Grimorio</title>", '<title>Grimorio, muestra para revisar</title><meta name="claude:search" content="Muestra navegable de una app para coleccionar cartas: colección, ficha de cada carta, mercado, mazos y pantalla de apariencia. Datos e ilustraciones de ejemplo, sobre fondo pizarra con acento dorado." />').replace(/<link rel="(icon|apple-touch-icon)"[^>]*>/g, "").replace('<div id="root">', '<p style="margin:0;padding:6px 16px;background:var(--muted);color:var(--foreground);font:13px/18px system-ui;text-align:center">Muestra con cartas, precios e ilustraciones de ejemplo</p>\n    <div id="root">') } },
    react(), tailwindcss(),
    { name: "una-sola-pagina", closeBundle() {
      const js = readFileSync(`${out}/a.js`, "utf8").replaceAll("</script", "<\\/script"), css = readFileSync(`${out}/a.css`, "utf8");
      writeFileSync(`${out}/index.html`, readFileSync(`${out}/index.html`, "utf8").replace(/<script[^>]*src="[^"]*"[^>]*><\/script>/, "").replace(/<link[^>]*rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`).replace("</body>", () => `<script type="module">${js}</script></body>`));
      for (const f of ["a.js", "a.css"]) rmSync(`${out}/${f}`);
    } }
  ]
});
