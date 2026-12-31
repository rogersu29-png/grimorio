import { useState } from "react";
import { ToggleGroup } from "radix-ui";
import { SlidersHorizontal } from "lucide-react";
import { rarityColor } from "../lib/cards";
import { RARITY_LABEL_MAP } from "../lib/mtg";
import { useStore } from "../lib/store";
import { cn } from "../lib/cn";
import { Button } from "./ui/button";
import { Segmented, SearchInput } from "./ui/fields";
import { Panel } from "./ui/panel";
import { Symbol } from "./Mana";

/** Buscador y filtros. Está en el mismo sitio en todas las pantallas y no se pierde al bajar. */
export function FilterBar({ q, onQ, label, autoFocus, active, result, onReset, extra, children }: {
  q: string; onQ: (v: string) => void; label: string; /** Solo con ratón: en el móvil abriría el teclado. */ autoFocus?: boolean; active: number; result: string; onReset: () => void; extra?: React.ReactNode; children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="sticky top-0 z-20 -mx-4 flex gap-2 bg-background/80 px-4 backdrop-blur-xl pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 md:-mx-8 md:px-8">
      <SearchInput label={label} value={q} onValue={onQ} autoFocus={autoFocus && window.matchMedia("(hover: hover)").matches} />
      {extra}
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

const MANA = [["W", "Blanco"], ["U", "Azul"], ["B", "Negro"], ["R", "Rojo"], ["G", "Verde"], ["C", "Incoloro"]].map(([id, label]) => ({ id, label, color: `var(--ink-${id.toLowerCase()})`, mark: null }));
const RARITIES = [["common", "C"], ["uncommon", "I"], ["rare", "R"], ["mythic", "M"]].map(([id, mark]) => ({ id, label: RARITY_LABEL_MAP[id], color: rarityColor(id), mark }));

/** Botones redondos de selección múltiple. Sin «mark» llevan el símbolo de maná, siempre encendido: al marcarlo crece y se le pone un aro. */
function Dots({ label, value, onValue, items }: { label: string; value: string[]; onValue: (v: string[]) => void; items: { id: string; label: string; color: string; mark: string | null }[] }) {
  return (
    <ToggleGroup.Root type="multiple" aria-label={label} value={value} onValueChange={onValue} className="flex min-w-0 grow-(--n) sm:grow-0" style={{ "--n": items.length } as React.CSSProperties}>
      {items.map((o) => (
        <ToggleGroup.Item key={o.id} value={o.id} aria-label={o.label} title={o.label} className="group grid h-11 min-w-0 flex-1 place-items-center rounded-full sm:w-10 sm:flex-none" style={{ "--dot": o.color } as React.CSSProperties}>
          {o.mark
            ? <span className="grid size-7 place-items-center rounded-full border border-border text-xs font-semibold text-(--dot) transition-[background-color,border-color,color,box-shadow,scale] group-hover:border-(--dot) group-active:scale-90 group-data-[state=on]:border-(--dot) group-data-[state=on]:bg-(--dot) group-data-[state=on]:text-background group-data-[state=on]:shadow-[0_0_12px_-2px_var(--dot)] sm:size-8">{o.mark}</span>
            : <span className="grid size-7 place-items-center rounded-full border-2 border-transparent text-[1.375rem] leading-none shadow-[0_0_12px_-3px_var(--dot)] transition-[border-color,box-shadow,scale] group-hover:shadow-[0_0_16px_-1px_var(--dot)] group-active:scale-90 group-data-[state=on]:scale-112 group-data-[state=on]:border-(--dot) group-data-[state=on]:shadow-[0_0_18px_0_var(--dot)] sm:size-8" aria-hidden="true"><Symbol code={o.id} className="block" /></span>}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}

/** Solo los colores, para dentro de un panel de filtros. */
export const ColorField = ({ value, onValue }: { value: string[]; onValue: (v: string[]) => void }) => (
  <div className="flex flex-col gap-2 text-sm text-muted-foreground">Color<div className="-mx-1 flex"><Dots label="Color" value={value} onValue={onValue} items={MANA} /></div></div>
);

/** Solo las rarezas, para dentro de un panel de filtros. */
export const RarityField = ({ value, onValue }: { value: string[]; onValue: (v: string[]) => void }) => (
  <div className="flex flex-col gap-2 text-sm text-muted-foreground">Rareza<div className="-mx-1 flex"><Dots label="Rareza" value={value} onValue={onValue} items={RARITIES} /></div></div>
);

/** Colores de maná y rareza. Se pueden marcar varios; sin marcar ninguno, salen todos. */
export function PickBar({ colors, rarities, onColors, onRarities }: { colors: string[]; rarities: string[]; onColors: (v: string[]) => void; onRarities: (v: string[]) => void }) {
  return (
    <div className="picks -mx-1 flex items-center gap-2 sm:gap-4">
      <Dots label="Color" value={colors} onValue={onColors} items={MANA} />
      <span className="h-5 w-px shrink-0 bg-border" aria-hidden="true" />
      <Dots label="Rareza" value={rarities} onValue={onRarities} items={RARITIES} />
    </div>
  );
}
