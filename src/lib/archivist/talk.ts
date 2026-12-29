import type { Answer } from "./answer";

/** Una pregunta y su respuesta. La conversación se queda en este dispositivo: a la base de datos solo van los cambios. */
export interface Exchange { id: string; q: string; a: Answer | null; error?: string }
const PREFIX = "grimorio_archivista_", KEEP = 30;

export function loadTalk(user: string): Exchange[] {
  try {
    // Lo que se quedó a medias al cerrar no tiene respuesta.
    return (JSON.parse(localStorage.getItem(PREFIX + user) ?? "[]") as Exchange[]).filter((x) => x.a || x.error);
  } catch {
    return [];
  }
}
export function saveTalk(user: string, talk: Exchange[]) {
  try {
    if (talk.length) localStorage.setItem(PREFIX + user, JSON.stringify(talk.slice(-KEEP)));
    else localStorage.removeItem(PREFIX + user);
  } catch {
    // Sin sitio o sin permiso para guardar: la conversación dura hasta que se cierre.
  }
}
/** Al cerrar sesión no queda nada en el dispositivo. */
export function forgetTalks() {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k);
  } catch {
    // Nada que borrar.
  }
}
