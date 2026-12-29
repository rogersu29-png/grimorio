// Prueba suelta del juego en una sola página: npx vite build -c vite.juego.config.ts. No cambia nada de la app.
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const out = "dist-juego";
export default defineConfig({
  base: "./", publicDir: false,
  build: { outDir: out, emptyOutDir: true, assetsInlineLimit: 1e8, cssCodeSplit: false, modulePreload: false, rolldownOptions: { input: "juego.html", output: { entryFileNames: "a.js", assetFileNames: "a[extname]" } } },
  plugins: [react(), {
    name: "una-sola-pagina",
    closeBundle() {
      const js = readFileSync(`${out}/a.js`, "utf8").replaceAll("</script", "<\\/script"), css = readFileSync(`${out}/a.css`, "utf8");
      const html = readFileSync(`${out}/juego.html`, "utf8").replace(/<script[^>]*src="[^"]*"[^>]*><\/script>/, "").replace(/<link[^>]*rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`).replace("</body>", () => `<script type="module">${js}</script></body>`);
      writeFileSync(`${out}/index.html`, html);
      for (const f of ["a.js", "a.css", "juego.html"]) rmSync(`${out}/${f}`);
    },
  }],
});
