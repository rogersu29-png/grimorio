import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { useStore } from "../lib/store";
import { cn } from "../lib/cn";
import { Button } from "./ui/button";
import { Segmented, SearchInput } from "./ui/fields";
import { Panel } from "./ui/panel";

/** Buscador y filtros. Está en el mismo sitio en todas las pantallas y no se pierde al bajar. */
export function FilterBar({ q, onQ, label, active, result, onReset, children }: {
  q: string; onQ: (v: string) => void; label: string; active: number; result: string; onReset: () => void; children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="sticky top-0 z-20 -mx-4 flex gap-2 bg-background px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 md:mx-0 md:px-0">
      <SearchInput label={label} value={q} onValue={onQ} />
      <Button variant="outline" className={cn("bg-card px-3 sm:px-4", active > 0 && "border-primary")} aria-label={active ? `Filtros, ${active} activos` : "Filtros"} aria-expanded={open} onClick={() => setOpen(true)}>
        <SlidersHorizontal size={18} strokeWidth={1.75} /><span className="hidden sm:inline">Filtros</span>
        {active > 0 && <span className="grid size-5 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{active}</span>}
      </Button>
      {open && (
        <Panel title="Filtros" onClose={() => setOpen(false)} footer={<>
          <Button variant="outline" className="flex-1" disabled={active === 0} onClick={onReset}>Quitar filtros</Button>
          <Button className="flex-1" onClick={() => window.history.back()}>{result}</Button>
        </>}>
          <div className="flex flex-col gap-6">{children}</div>
        </Panel>
      )}
    </div>
  );
}

export function VersionField() {
  const { prefs, setPrefs } = useStore();
  return (
    <div className="flex flex-col gap-2 text-sm text-muted-foreground">Qué cartas cuentan para completarla
      <Segmented label="Qué cartas cuentan" value={prefs.baseOnly ? "base" : "all"} onValue={(v) => setPrefs({ baseOnly: v === "base" })}
        options={[{ id: "base", label: "Colección base" }, { id: "all", label: "Y versiones" }]} />
    </div>
  );
}

export function ViewField() {
  const { prefs, setPrefs } = useStore();
  return (
    <div className="flex flex-col gap-2 text-sm text-muted-foreground">Ver las cartas como
      <Segmented label="Ver las cartas como" value={prefs.view} onValue={(view) => setPrefs({ view })} options={[{ id: "grid", label: "Imágenes" }, { id: "list", label: "Lista" }]} />
    </div>
  );
}
