import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/cormorant/wght.css";
import "@fontsource-variable/geist/wght.css";
import "./index.css";
import { App } from "./App";
import { Crash } from "./components/Crash";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Crash><App /></Crash>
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
