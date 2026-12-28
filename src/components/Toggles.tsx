import { useStore } from "../lib/store";
import { IconFilter, IconGrid, IconList } from "./ui";
import { Segmented } from "./Segmented";

export function VersionToggle() {
  const { prefs, setPrefs } = useStore();
  return <Segmented label="Qué versiones cuentan" value={prefs.baseOnly ? "base" : "all"} onChange={(v) => setPrefs({ baseOnly: v === "base" })}
    options={[{ id: "base", label: "Colección base" }, { id: "all", label: "Con versiones" }]} />;
}

export function ViewToggle() {
  const { prefs, setPrefs } = useStore();
  return <Segmented label="Vista" value={prefs.view} onChange={(view) => setPrefs({ view })}
    options={[{ id: "grid", label: <IconGrid size={18} />, title: "Imágenes" }, { id: "list", label: <IconList size={18} />, title: "Lista" }]} />;
}

export function FilterButton({ open, active, onClick }: { open: boolean; active: number; onClick: () => void }) {
  return <button type="button" className={`btn filter-btn ${active ? "on" : ""}`} aria-expanded={open} onClick={onClick}><IconFilter size={18} /><span>Filtrar{active ? ` (${active})` : ""}</span></button>;
}
