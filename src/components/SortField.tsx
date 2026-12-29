import type { Card } from "../lib/api";
import { displayName } from "../lib/cards";
import { Segmented, SelectField } from "./ui/fields";

export type Dir = "up" | "down";
export interface SortOption { code: string; label: string; up: string; down: string; /** Sentido al elegirla. */ start?: Dir }

export const SORTS = {
  number: { code: "number", label: "Número", up: "Del 1 en adelante", down: "Del último al 1" },
  name: { code: "name", label: "Nombre", up: "De la A a la Z", down: "De la Z a la A" },
  price: { code: "price", label: "Precio", up: "Más baratas", down: "Más caras", start: "down" },
  mana: { code: "mana", label: "Coste de maná", up: "De menos a más", down: "De más a menos" }
} satisfies Record<string, SortOption>;

/** Por qué ordenar y en qué sentido. */
export function SortField({ options, sort, dir, onSort }: { options: SortOption[]; sort: string; dir: Dir; onSort: (sort: string, dir: Dir) => void }) {
  const o = options.find((x) => x.code === sort) ?? options[0];
  return (
    <div className="sort flex flex-col gap-2">
      <SelectField label="Ordenar por" value={o.code} onValue={(c) => onSort(c, options.find((x) => x.code === c)?.start ?? "up")} options={options} />
      <Segmented label="Sentido" value={dir} onValue={(d) => onSort(o.code, d)} options={[{ id: "up", label: o.up }, { id: "down", label: o.down }]} />
    </div>
  );
}

const byNumber = (a: Card, b: Card) => a.sort_key.localeCompare(b.sort_key) || a.id.localeCompare(b.id);
/** Comparadores de cartas. Las que no tienen precio van siempre al final. */
export function compareCards(sort: string, dir: Dir, lang: string, price: (c: Card) => number | null): (a: Card, b: Card) => number {
  const s = dir === "up" ? 1 : -1;
  if (sort === "name") return (a, b) => s * displayName(a, lang).localeCompare(displayName(b, lang), "es") || byNumber(a, b);
  if (sort === "mana") return (a, b) => s * ((a.cmc ?? 0) - (b.cmc ?? 0)) || byNumber(a, b);
  if (sort === "price") return (a, b) => {
    const x = price(a), y = price(b);
    return x === null || y === null ? Number(x === null) - Number(y === null) || byNumber(a, b) : s * (x - y) || byNumber(a, b);
  };
  return (a, b) => s * byNumber(a, b);
}
