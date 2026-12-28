import { useStore } from "../lib/store";

export function VersionToggle() {
  const { prefs, setPrefs } = useStore();
  return (
    <div className="tab-strip" role="group" aria-label="Qué versiones cuentan">
      <button type="button" className={`tab-chip ${prefs.baseOnly ? "active" : ""}`} aria-pressed={prefs.baseOnly} onClick={() => setPrefs({ baseOnly: true })}>Colección base</button>
      <button type="button" className={`tab-chip ${!prefs.baseOnly ? "active" : ""}`} aria-pressed={!prefs.baseOnly} onClick={() => setPrefs({ baseOnly: false })}>Con versiones</button>
    </div>
  );
}
