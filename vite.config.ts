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
        background_color: "#0f1115",
        theme_color: "#0f1115",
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
            urlPattern: ({ url }) => url.hostname.endsWith("scryfall.io"),
            handler: "CacheFirst",
            options: { cacheName: "imagenes", expiration: { maxEntries: 4000, maxAgeSeconds: 60 * 86400, purgeOnQuotaError: true }, cacheableResponse: { statuses: [0, 200] } }
          },
          {
            urlPattern: ({ url, request }) => url.pathname.startsWith("/rest/v1/") && request.method === "GET",
            handler: "NetworkFirst",
            options: { cacheName: "datos", expiration: { maxEntries: 400 } }
          }
        ]
      }
    })
  ]
});
