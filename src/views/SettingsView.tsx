import { useEffect, useState } from "react";
import { supabase } from "../lib/api";
import { useStore } from "../lib/store";
import { num } from "../lib/cards";
import { RoomHeader } from "../components/RoomHeader";
import type { AccentTheme } from "../lib/uiPrefs";

interface InstallEvent extends Event { prompt: () => Promise<void> }
let installEvent: InstallEvent | null = null;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvent = e as InstallEvent; window.dispatchEvent(new Event("grimorio-install")); });

export function SettingsView({ email }: { email: string }) {
  const { prefs, setPrefs, sets, sync } = useStore();
  const [canInstall, setCanInstall] = useState(installEvent !== null);
  useEffect(() => {
    const f = () => setCanInstall(true);
    window.addEventListener("grimorio-install", f);
    return () => window.removeEventListener("grimorio-install", f);
  }, []);
  const ready = sets.filter((s) => s.cards_synced_at).length;
  const logout = async () => {
    await caches?.delete("datos").catch(() => undefined);
    await supabase.auth.signOut({ scope: "local" });
  };
  return (
    <div className="stack">
      <RoomHeader room="system" />
      <section className="panel form">
        <label className="field">Idioma de las cartas
          <select value={prefs.language} onChange={(e) => setPrefs({ language: e.target.value as "es" | "en" })}><option value="es">Español cuando exista</option><option value="en">Inglés</option></select>
        </label>
        <label className="field">Color de la app
          <select value={prefs.theme} onChange={(e) => setPrefs({ theme: e.target.value as AccentTheme })}><option value="obsidian-brass">Cuero y oro</option><option value="emerald-archive">Bosque</option><option value="slate-tome">Pizarra</option></select>
        </label>
        <label className="check"><input type="checkbox" checked={prefs.effects} onChange={(e) => setPrefs({ effects: e.target.checked })} /> Animaciones</label>
      </section>
      <section className="panel">
        <h2>Instalar en este dispositivo</h2>
        {window.matchMedia("(display-mode: standalone)").matches ? <p className="quiet">Ya la estás usando instalada.</p>
          : canInstall ? <button type="button" className="btn primary" onClick={() => void installEvent?.prompt()}>Instalar Grimorio</button>
          : <p className="quiet">Abre el menú de Chrome y elige «Instalar» o «Añadir a pantalla de inicio».</p>}
      </section>
      <section className="panel">
        <h2>Catálogo y precios</h2>
        <p>{num(ready)} de {num(sets.length)} expansiones descargadas.</p>
        <p className="quiet">Se actualiza solo, una vez al día. Última descarga: {sync?.last_run_at ? new Date(sync.last_run_at).toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short" }) : "pendiente"}.</p>
        {sync?.last_error && <p className="quiet">Último aviso: {sync.last_error}</p>}
      </section>
      <section className="panel between"><span>{email}</span><button type="button" className="btn" onClick={() => void logout()}>Cerrar sesión</button></section>
    </div>
  );
}
