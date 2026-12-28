import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/grenze/latin-ext-500.css";
import "@fontsource/grenze/latin-500.css";
import "@fontsource/grenze/latin-ext-600.css";
import "@fontsource/grenze/latin-600.css";
import "@fontsource/alegreya-sans/latin-ext-400.css";
import "@fontsource/alegreya-sans/latin-400.css";
import "@fontsource/alegreya-sans/latin-ext-500.css";
import "@fontsource/alegreya-sans/latin-500.css";
import "@fontsource/alegreya-sans/latin-ext-700.css";
import "@fontsource/alegreya-sans/latin-700.css";
import "./styles/app.css";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// Al llegar una versión nueva, la app se recarga sola si se acaba de abrir. Si ya la estás usando, espera a la próxima vez.
if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
  let reloaded = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloaded || performance.now() > 15_000) return;
    reloaded = true;
    window.location.reload();
  });
}
