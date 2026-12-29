import { lazy, type ComponentType } from "react";

const TRIED = "grimorio_recarga";
/**
 * Una pantalla que se carga aparte para que la app abra antes. Al publicar una versión nueva, sus archivos cambian de nombre:
 * si la app estaba abierta y ya no encuentra el suyo, se recarga una vez.
 */
export function later<C extends ComponentType<any>>(load: () => Promise<{ default: C }>) {
  type Page = { default: C };
  const get = (): Promise<Page> => load().then((m) => { sessionStorage.removeItem(TRIED); return m; }).catch((e: unknown): Promise<Page> => {
    if (!navigator.onLine || sessionStorage.getItem(TRIED)) throw e;
    sessionStorage.setItem(TRIED, "1");
    window.location.reload();
    return new Promise<never>(() => undefined);
  });
  // Se trae en un rato libre: cuando se abra, ya estará.
  window.addEventListener("load", () => setTimeout(() => void load().catch(() => undefined), 3000), { once: true });
  return lazy(get);
}
