import { useState } from "react";
import { Minus, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteItem, editCopies, errorText, type Card, type Finish, type Item, type ItemPatch } from "../lib/api";
import { isNew } from "../lib/outbox";
import { useStore } from "../lib/store";
import { conditionLabel, displayName, eur, finishLabel, langLabel, num, priceFor, variation, missingSince } from "../lib/cards";
import { CARD_CONDITIONS, CARD_LANGUAGES } from "../lib/mtg";
import { Change } from "./Change";
import { CardImage } from "./CardList";
import { NumberedName } from "./Mana";
import { useOwn } from "./Own";
import { Button } from "./ui/button";
import { Field, Input, Segmented, SelectField } from "./ui/fields";

export interface Copy { key: string; item: Item; n: number; of: number }

/** De cada carta se guarda la copia de más valor: esto deja solo las que sobran. */
function spares(copies: Copy[]): Copy[] {
  const keep = new Map<string, Copy>(), worth = (c: Copy) => priceFor(c.item.card, c.item.finish) ?? 0, seen = new Map<string, number>();
  for (const c of copies) { const k = keep.get(c.item.card_id); if (!k || worth(c) > worth(k)) keep.set(c.item.card_id, c); }
  return copies.filter((c) => keep.get(c.item.card_id) !== c).map((c) => { const n = (seen.get(c.item.card_id) ?? 0) + 1; seen.set(c.item.card_id, n); return { ...c, n, of: c.of - 1 }; });
}

/** Una entrada por copia física. «n de m» cuenta las copias de la misma impresión. */
export function eachCopy(items: Item[]): Copy[] {
  const total = new Map<string, number>(), seen = new Map<string, number>();
  for (const i of items) total.set(i.card_id, (total.get(i.card_id) ?? 0) + i.quantity);
  return items.flatMap((item) => Array.from({ length: item.quantity }, (_, k) => {
    const n = (seen.get(item.card_id) ?? 0) + 1;
    seen.set(item.card_id, n);
    return { key: `${item.id}-${k}`, item, n, of: total.get(item.card_id)! };
  }));
}

export function CopiesToggle() {
  const { prefs, setPrefs } = useStore();
  return <Segmented className="copies-toggle mb-2 sm:max-w-sm" label="Cómo ver las copias" value={prefs.copies} onValue={(copies) => setPrefs({ copies })} options={[{ id: "group", label: "Agrupadas" }, { id: "single", label: "Copia a copia" }]} />;
}

function useRun(cardId: string) {
  const { apply } = useStore();
  const [busy, setBusy] = useState(false);
  const run = async (job: () => Promise<unknown>) => {
    setBusy(true);
    const ok = await apply(cardId, job);
    setBusy(false);
    return ok;
  };
  return { busy, run };
}

const finishes = (i: Item) => [...new Set([...i.card.finishes, i.finish])].map((f) => ({ code: f, label: finishLabel(f) }));

/** Formulario con botón: nada cambia hasta guardar. «count» limita el cambio a esas copias. */
function CopyForm({ item, count, onDone }: { item: Item; count?: number; onDone: () => void }) {
  const { busy, run } = useRun(item.card_id);
  const [f, setF] = useState({ finish: item.finish as string, language: item.language, condition: item.condition, price: item.purchase_price?.toString() ?? "", location: item.location ?? "", notes: item.notes ?? "" });
  const upd = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const save = async () => {
    const next: Required<ItemPatch> = { finish: f.finish as Finish, language: f.language, condition: f.condition, purchase_price: f.price === "" ? null : Number(f.price), location: f.location.trim() || null, notes: f.notes.trim() || null };
    // Solo lo que se ha tocado: si en otro dispositivo se cambió otro dato de esta copia, se conserva.
    const patch = Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== item[k as keyof ItemPatch])) as ItemPatch;
    if (!Object.keys(patch).length || (await run(() => editCopies(item.id, patch, count)))) onDone();
  };
  return (
    <form className="copy-form grid grid-cols-2 gap-4 py-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <SelectField label="Acabado" value={f.finish} options={finishes(item)} onValue={(finish) => upd({ finish })} />
      <SelectField label="Idioma" value={f.language} options={CARD_LANGUAGES} onValue={(language) => upd({ language })} />
      <SelectField label="Estado" value={f.condition} options={CARD_CONDITIONS} onValue={(condition) => upd({ condition })} />
      <Field label="Te costó (€ por copia)"><Input className="text-foreground" type="number" min={0} step="0.01" inputMode="decimal" value={f.price} onChange={(e) => upd({ price: e.target.value })} /></Field>
      <Field label="Dónde está"><Input className="text-foreground" maxLength={200} placeholder="Caja 2" value={f.location} onChange={(e) => upd({ location: e.target.value })} /></Field>
      <Field label="Notas"><Input className="text-foreground" maxLength={2000} value={f.notes} onChange={(e) => upd({ notes: e.target.value })} /></Field>
      <div className="col-span-2 flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={busy}>{count === 1 ? "Guardar esta copia" : "Guardar"}</Button>
        <Button variant="ghost" onClick={onDone}>Cancelar</Button>
        {!count && <Button variant="destructive" className="ml-auto" disabled={busy} onClick={() => void run(() => deleteItem(item.id))}><Trash2 size={18} strokeWidth={1.75} />Quitar todas</Button>}
      </div>
    </form>
  );
}

const about = (i: Item) => `${finishLabel(i.finish)}, ${langLabel(i.language).toLowerCase()}`;
const extra = (i: Item, hidden: boolean) => [conditionLabel(i.condition), i.location, i.purchase_price !== null && !hidden && `costó ${eur(i.purchase_price)}`, i.notes].filter(Boolean).join(", ");

/** Copias iguales en una sola línea, con contador. */
export function CopyLine({ item }: { item: Item }) {
  const { changeLine } = useStore(), { hidden } = useOwn();
  const [open, setOpen] = useState(false);
  const step = (d: number) => void changeLine(item, d);
  return (
    <li className="copy border-b py-2 last:border-0">
      <div className="flex items-center gap-1">
        <span className="min-w-0 flex-1"><span className="block font-medium">{about(item)}</span><span className="block text-sm text-muted-foreground">{extra(item, hidden)}</span></span>
        <Button variant="ghost" size="icon" aria-label="Editar estas copias" disabled={isNew(item)} aria-expanded={open} onClick={() => setOpen(!open)}><Pencil size={18} strokeWidth={1.75} /></Button>
        <Button variant="secondary" size="icon" aria-label="Quitar una" onClick={() => step(-1)}><Minus size={18} strokeWidth={1.75} /></Button>
        <b className="w-8 text-center font-semibold">{num(item.quantity)}</b>
        <Button variant="secondary" size="icon" aria-label="Añadir una" onClick={() => step(1)}><Plus size={18} strokeWidth={1.75} /></Button>
      </div>
      {open && <CopyForm item={item} onDone={() => setOpen(false)} />}
    </li>
  );
}

/** Una sola copia física. Con «onOpen» lleva también la carta, para las listas. */
export function SingleCopy({ item, n, of, word = "Copia", onOpen }: Omit<Copy, "key"> & { word?: string; onOpen?: (c: Card) => void }) {
  const { prefs, refs, setMap, changeLine } = useStore(), own = useOwn();
  const [open, setOpen] = useState(false);
  const name = displayName(item.card, prefs.language);
  return (
    <li className="single border-b py-2 last:border-0">
      <div className="flex items-center gap-2 sm:gap-4">
        {onOpen && <button type="button" className="w-12 shrink-0 rounded-[4.75%/3.4%]" aria-label={`Ver ${name}`} onClick={() => onOpen(item.card)}><CardImage card={item.card} lang={prefs.language} size="small" /></button>}
        <span className="min-w-0 flex-1 text-sm">
          {onOpen && <span className="block truncate text-base font-medium"><NumberedName card={item.card} /></span>}
          <span className="block"><span className="text-muted-foreground">{word} {n} de {of}{onOpen && `, ${setMap.get(item.card.set_code)?.name ?? item.card.set_code}`}</span></span>
          <span className="block">{about(item)}, <span className="text-muted-foreground">{extra(item, own.hidden).replace(/^./, (c) => c.toLowerCase())}</span></span>
        </span>
        <span className="flex shrink-0 flex-col items-end text-sm font-medium">{own.eur(priceFor(item.card, item.finish))}<Change own v={variation(item.card, item.finish, refs.get(item.card_id))} old={missingSince(item.card, item.finish)} /></span>
        <span className="flex shrink-0">
          <Button variant="ghost" size="icon" className="w-9 sm:w-11" aria-label={`Editar la copia ${n} de ${name}`} disabled={isNew(item)} aria-expanded={open} onClick={() => setOpen(!open)}><Pencil size={18} strokeWidth={1.75} /></Button>
          <Button variant="ghost" size="icon" className="w-9 sm:w-11" aria-label={`Quitar la copia ${n} de ${name}`} onClick={() => void changeLine(item, -1)}><Trash2 size={18} strokeWidth={1.75} /></Button>
        </span>
      </div>
      {open && <CopyForm item={item} count={1} onDone={() => setOpen(false)} />}
    </li>
  );
}

export function SingleList({ items, spare, onOpen }: { items: Item[]; /** Solo las repetidas, sin la que se guarda. */ spare?: boolean; onOpen: (c: Card) => void }) {
  const [limit, setLimit] = useState(100);
  const copies = eachCopy(items), list = spare ? spares(copies) : copies;
  return (
    <>
      <ul>{list.slice(0, limit).map(({ key, ...c }) => <SingleCopy key={key} {...c} word={spare ? "Repetida" : "Copia"} onOpen={onOpen} />)}</ul>
      {list.length > limit && <Button variant="outline" className="mx-auto flex" onClick={() => setLimit(limit + 200)}>Mostrar más ({num(list.length - limit)} restantes)</Button>}
    </>
  );
}
