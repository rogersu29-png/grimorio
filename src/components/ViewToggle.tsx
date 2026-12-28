import { useStore } from "../lib/store";
import { IconGrid, IconList } from "./ui";

export function ViewToggle() {
  const { prefs, setPrefs } = useStore();
  return (
    <div className="tab-strip" role="group" aria-label="Vista">
      <button type="button" className={`tab-chip ${prefs.view === "grid" ? "active" : ""}`} aria-label="Imágenes" aria-pressed={prefs.view === "grid"} onClick={() => setPrefs({ view: "grid" })}><IconGrid size={16} /></button>
      <button type="button" className={`tab-chip ${prefs.view === "list" ? "active" : ""}`} aria-label="Lista" aria-pressed={prefs.view === "list"} onClick={() => setPrefs({ view: "list" })}><IconList size={16} /></button>
    </div>
  );
}
