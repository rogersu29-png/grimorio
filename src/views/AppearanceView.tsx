import { useEffect, useMemo, useState } from "react";
import { Check, ChevronLeft } from "lucide-react";
import { ToggleGroup } from "radix-ui";
import { CardList } from "../components/CardList";
import { ViewField } from "../components/FilterBar";
import { EyeButton, useOwn } from "../components/Own";
import { CardsSkeleton } from "../components/ui/display";
import { Segmented, SwitchField } from "../components/ui/fields";
import type { Card } from "../lib/api";
import { copiesOf, itemValue } from "../lib/cards";
import { fetchMovers, useLoaded } from "../lib/portal";
import { useStore } from "../lib/store";
import { PALETTES, type CardSize, type Palette } from "../lib/uiPrefs";

const SIZES: { id: CardSize; label: string }[] = [{ id: "s", label: "Pequeñas" }, { id: "m", label: "Medianas" }, { id: "l", label: "Grandes" }];
const DATA = [["showName", "Nombre"], ["showPrice", "Precio"], ["showCopies", "Copias"]] as const;
const touch = !window.matchMedia("(hover: hover)").matches;

export function Swatch({ id }: { id: Palette }) {
  const p = PALETTES.find((x) => x.id === id)!;
  return <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-input" style={{ background: p.colors[0] }} aria-hidden="true"><i className="size-3 rounded-full" style={{ background: p.colors[2] }} /></span>;
}

/** Cartas por fila que caben ahora mismo: las mismas de CARD_GRID. La vista previa enseña justo una fila. */
const STEPS = [640, 768, 1024, 1280, 1536], COLUMNS: Record<CardSize, number[]> = { s: [4, 6, 5, 7, 9, 12], m: [3, 4, 4, 5, 7, 9], l: [2, 3, 3, 4, 5, 7] };
function useColumns(size: CardSize) {
  const [width, setWidth] = useState(window.innerWidth);
  useEffect(() => {
    const f = () => setWidth(window.innerWidth);
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  return COLUMNS[size][STEPS.filter((s) => width >= s).length];
}

/** Con las últimas cartas añadidas. Si no llegan para una fila, se completa con las del Portal. */
function Preview() {
  const { items, byCard, prefs } = useStore(), own = useOwn(), columns = useColumns(prefs.cardSize), n = prefs.view === "list" ? 3 : columns;
  const mine = useMemo(() => [...new Map([...items].sort((a, b) => b.created_at.localeCompare(a.created_at)).map((i) => [i.card_id, i.card])).values()].slice(0, 12), [items]);
  const { data, error } = useLoaded(fetchMovers), more = (data ?? []).map((m) => m.card as Card).filter((c) => !byCard.has(c.id));
  const cards = [...mine, ...more].slice(0, n), total = items.reduce((v, i) => v + itemValue(i), 0);
  return (
    <section aria-label="Vista previa" className="preview glass flex flex-col gap-4 rounded-xl p-4 md:p-6">
      <div className="-my-2 flex items-center justify-between gap-4"><p className="text-sm text-muted-foreground">Tu colección <span className="ml-1 text-base font-semibold text-foreground">{own.eur(total)}</span></p><EyeButton className="-mr-2" /></div>
      {/* Es una muestra: ni se pulsa ni se lee. */}
      <div inert aria-hidden="true">
        {cards.length ? <CardList cards={cards} copies={(id) => copiesOf(byCard.get(id))} onOpen={() => undefined} lit priceOf={(c) => (byCard.has(c.id) ? byCard.get(c.id)!.reduce((v, i) => v + itemValue(i), 0) : c.eur_min)} />
          : error ? <p className="text-sm text-muted-foreground">Añade una carta y la verás aquí.</p> : <CardsSkeleton size={prefs.cardSize} />}
      </div>
    </section>
  );
}

const Group = ({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) => (
  <section className="flex flex-col gap-3"><h2>{title}</h2>{children}{hint && <p className="text-sm text-muted-foreground">{hint}</p>}</section>
);

export function AppearanceView() {
  const { prefs, setPrefs } = useStore();
  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <a href="#/ajustes" className="-ml-2 inline-flex h-11 items-center gap-1 self-start rounded-md px-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground active:bg-muted"><ChevronLeft size={20} strokeWidth={1.75} />Ajustes</a>
        <h1>Apariencia</h1>
      </header>
      <Preview />
      <div className="grid gap-8 lg:grid-cols-2 lg:gap-x-12">
        <div className="flex min-w-0 flex-col gap-8">
          <Group title="Cartas" hint={prefs.view === "grid" && prefs.cardSize === "s" ? "En pequeño no caben los botones de sumar y quitar: toca la carta para cambiar las copias." : undefined}>
            <ViewField />
            {prefs.view === "grid" && <div className="flex flex-col gap-2 text-sm text-muted-foreground">Tamaño
              <Segmented className="card-size" label="Tamaño de las cartas" value={prefs.cardSize} onValue={(cardSize) => setPrefs({ cardSize })} options={SIZES} /></div>}
            <div className="flex flex-col gap-2 text-sm text-muted-foreground">Qué se ve en cada una
              <ToggleGroup.Root type="multiple" aria-label="Qué se ve en cada carta" className="card-data grid grid-cols-3 gap-2" value={DATA.filter(([k]) => prefs[k]).map(([k]) => k)} onValueChange={(v) => setPrefs(Object.fromEntries(DATA.map(([k]) => [k, v.includes(k)])))}>
                {DATA.map(([k, label]) => (
                  <ToggleGroup.Item key={k} value={k} disabled={k === "showName" && prefs.view === "list"} className="group flex h-11 items-center justify-center gap-2 rounded-md border border-border text-sm font-medium text-muted-foreground transition-colors hover:border-input hover:text-foreground active:bg-muted disabled:pointer-events-none disabled:opacity-50 data-[state=on]:border-primary data-[state=on]:text-foreground">
                    <Check size={16} strokeWidth={2} className="hidden text-primary group-data-[state=on]:block" aria-hidden="true" />{label}
                  </ToggleGroup.Item>))}
              </ToggleGroup.Root></div>
          </Group>
          <Group title="Privacidad" hint="Tapa lo que valen tu colección, tus copias y tus mazos. Los precios de mercado se siguen viendo.">
            <SwitchField label="Ocultar mis importes" checked={prefs.hideAmounts} onChecked={(hideAmounts) => setPrefs({ hideAmounts })} />
          </Group>
        </div>
        <div className="flex min-w-0 flex-col gap-8">
          <fieldset className="palettes">
            <legend className="mb-3 font-semibold">Color</legend>
            <div className="grid grid-cols-2 gap-2">
              {PALETTES.map((p) => (
                <label key={p.id} className="flex h-14 cursor-pointer items-center gap-3 rounded-md border border-border px-3 text-sm font-medium transition-colors hover:border-input active:bg-muted has-checked:border-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
                  <input type="radio" name="paleta" className="sr-only" checked={prefs.theme === p.id} onChange={() => setPrefs({ theme: p.id })} />
                  <Swatch id={p.id} />{p.id === "auto" && !touch ? "Como el PC" : p.name}
                </label>
              ))}
            </div>
          </fieldset>
          <Group title="Movimiento"><SwitchField label="Animaciones" checked={prefs.effects} onChecked={(effects) => setPrefs({ effects })} /></Group>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">Se guarda en este dispositivo: el móvil y el PC pueden ir distintos.</p>
    </div>
  );
}
