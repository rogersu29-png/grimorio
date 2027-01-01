import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  base: "./",
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "Grimorio — Colección de Magic",
        short_name: "Grimorio",
        description: "Tu colección de Magic: lo que tienes, lo que te falta y cuánto vale.",
        lang: "es",
        start_url: "./",
        scope: "./",
        display: "standalone",
        background_color: "#0c0f14",
        theme_color: "#0c0f14",
        // Al mantener pulsado el icono en el móvil: derecho a la cámara.
        shortcuts: [
          { name: "Caja: qué me falta", short_name: "Caja", url: "./#/escanear/caja", icons: [{ src: "icon-192.png", sizes: "192x192", type: "image/png" }] },
          { name: "Escanear cartas", short_name: "Escáner", url: "./#/escanear", icons: [{ src: "icon-192.png", sizes: "192x192", type: "image/png" }] }
        ],
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
        ]
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        runtimeCaching: [
          {
            // Los símbolos de las expansiones se usan como plantilla y el navegador exige la respuesta completa: las guardadas antes como simple imagen no le valen.
            urlPattern: ({ url }) => url.hostname === "svgs.scryfall.io" && url.pathname.startsWith("/sets/"),
            handler: "CacheFirst",
            options: { cacheName: "simbolos", expiration: { maxEntries: 1500, maxAgeSeconds: 60 * 86400, purgeOnQuotaError: true }, cacheableResponse: { statuses: [200] } }
          },
          {
            urlPattern: ({ url }) => url.hostname.endsWith("scryfall.io"),
            handler: "CacheFirst",
            options: { cacheName: "imagenes", expiration: { maxEntries: 4000, maxAgeSeconds: 60 * 86400, purgeOnQuotaError: true }, cacheableResponse: { statuses: [0, 200] } }
          },
          {
            // Solo lo que es común a todos. Colección, mazos y seguimiento los guarda la propia app: aquí, una respuesta vieja podría pisar un cambio.
            urlPattern: ({ url, request }) => request.method === "GET" && /^\/rest\/v1\/(sets|cards|oracles|card_quotes|market_movers|news|events|sync_state|price_readings|rpc\/(card_history|search_cards|search_deck_cards))$/.test(url.pathname),
            handler: "NetworkFirst",
            options: { cacheName: "datos", networkTimeoutSeconds: 5, expiration: { maxEntries: 400 } }
          }
        ]
      }
    })
  ]
});
