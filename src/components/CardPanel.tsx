import { useEffect, useState } from "react";
import { ExternalLink, Minus, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Tabs } from "radix-ui";
import { toast } from "sonner";
import { deleteItem, errorText, fetchOracle, fetchPriceHistory, updateItem, type Card, type Finish, type Item, type Oracle, type PricePoint } from "../lib/api";
import { useStore } from "../lib/store";
import { cn } from "../lib/cn";
import { conditionLabel, copiesOf, defaults, displayName, eur, finishLabel, langLabel, num, priceFor } from "../lib/cards";
import { CARD_CONDITIONS, CARD_LANGUAGES, FORMAT_LABELS, LEGALITY_LABELS } from "../lib/mtg";
import { Button } from "./ui/button";
import { ManaPips, Rarity } from "./ui/display";
import { Field, Input, SelectField } from "./ui/fields";
import { Panel } from "./ui/panel";
import { CardImage } from "./CardList";
import { LineChart } from "./LineChart";

const finishes = (list: Finish[]) => list.map((f) => ({ code: f, label: finishLabel(f) }));

function CopyRow({ item }: { item: Item }) {
  const { change, refreshCard } = useStore();
  const [open, setOpen] = useState(false);
  const run = async (job: Promise<void>) => {
    try {
      await job;
      await refreshCard(item.card_id);
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  const save = (patch: Parameters<typeof updateItem>[1]) => void run(updateItem(item.id, patch));
  const step = (d: number) => void change(item.card, d, item.finish, item.language, item.condition);
  const saveText = (key: "location" | "notes") => (e: React.FocusEvent<HTMLInputElement>) => {
    const v = e.target.value.trim() || null;
    if (v !== item[key]) save({ [key]: v });
  };
  return (
    <li className="copy border-b py-2 last:border-0">
      <div className="flex items-center gap-1">
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{finishLabel(item.finish)}, {langLabel(item.language).toLowerCase()}</span>
          <span className="block text-sm text-muted-foreground">{conditionLabel(item.condition)}</span>
        </span>
        <Button variant="ghost" size="icon" aria-label="Editar estas copias" aria-expanded={open} onClick={() => setOpen(!open)}><Pencil size={18} strokeWidth={1.75} /></Button>
        <Button variant="secondary" size="icon" aria-label="Quitar una" onClick={() => step(-1)}><Minus size={18} strokeWidth={1.75} /></Button>
        <b className="w-8 text-center font-semibold">{item.quantity}</b>
        <Button variant="secondary" size="icon" aria-label="Añadir una" onClick={() => step(1)}><Plus size={18} strokeWidth={1.75} /></Button>
      </div>
      {open && (
        <div className="grid grid-cols-2 gap-4 py-4">
          <SelectField label="Acabado" value={item.finish} options={finishes(Array.from(new Set([...item.card.finishes, item.finish])))} onValue={(v) => save({ finish: v as Finish })} />
          <SelectField label="Idioma" value={item.language} options={CARD_LANGUAGES} onValue={(v) => save({ language: v })} />
          <SelectField label="Estado" value={item.condition} options={CARD_CONDITIONS} onValue={(v) => save({ condition: v })} />
          <Field label="Te costó (€ por copia)"><Input className="text-foreground" type="number" min={0} step="0.01" inputMode="decimal" defaultValue={item.purchase_price ?? ""}
            onBlur={(e) => { const v = e.target.value === "" ? null : Number(e.target.value); if (v !== item.purchase_price) save({ purchase_price: v }); }} /></Field>
          <Field label="Dónde está"><Input className="text-foreground" maxLength={200} placeholder="Caja 2" defaultValue={item.location ?? ""} onBlur={saveText("location")} /></Field>
          <Field label="Notas"><Input className="text-foreground" maxLength={2000} defaultValue={item.notes ?? ""} onBlur={saveText("notes")} /></Field>
          <Button variant="destructive" className="col-span-2 justify-self-start" onClick={() => void run(deleteItem(item.id))}><Trash2 size={18} strokeWidth={1.75} />Quitar todas estas copias</Button>
        </div>
      )}
    </li>
  );
}

const TabItem = ({ value, children }: { value: string; children: React.ReactNode }) => (
  <Tabs.Trigger value={value} className="h-11 flex-1 border-b-2 border-transparent px-2 text-sm font-medium text-muted-foreground transition-colors -outline-offset-2 hover:text-foreground active:bg-muted data-[state=active]:border-primary data-[state=active]:text-foreground">{children}</Tabs.Trigger>
);

export function CardPanel({ card, onClose }: { card: Card; onClose: () => void }) {
  const { byCard, change, prefs, setMap } = useStore();
  const mine = byCard.get(card.id) ?? [];
  const d = defaults(card, prefs.language);
  const [face, setFace] = useState<"front" | "back">("front");
  const [big, setBig] = useState(false);
  const [custom, setCustom] = useState(false);
  const [finish, setFinish] = useState<Finish>(d.finish);
  const [language, setLanguage] = useState(d.language);
  const [condition, setCondition] = useState("NM");
  const [oracle, setOracle] = useState<Oracle | null>(null);
  const [history, setHistory] = useState<PricePoint[]>([]);

  useEffect(() => {
    let live = true;
    if (card.oracle_id) fetchOracle(card.oracle_id).then((o) => live && setOracle(o)).catch(() => undefined);
    fetchPriceHistory(card.id).then((h) => live && setHistory(h)).catch(() => undefined);
    return () => { live = false; };
  }, [card]);

  const set = setMap.get(card.set_code);
  const chartKey: "eur" | "eur_foil" = card.finishes.includes("nonfoil") ? "eur" : "eur_foil";
  const points = history.flatMap((h) => (h[chartKey] === null ? [] : [{ day: h.day, value: h[chartKey] as number }]));
  const market = card.cardmarket_id
    ? `https://www.cardmarket.com/es/Magic/Products?idProduct=${card.cardmarket_id}`
    : `https://www.cardmarket.com/es/Magic/Products/Search?searchString=${encodeURIComponent(card.name)}`;
  const legal = oracle ? Object.keys(FORMAT_LABELS).filter((f) => oracle.legalities[f] && oracle.legalities[f] !== "not_legal") : [];
  const copies = copiesOf(mine);

  return (
    <Panel wide title={displayName(card, prefs.language)} description={`${set?.name ?? card.set_code}, número ${card.collector_number}`} onClose={onClose}>
      <div className={cn("grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4 gap-y-6 md:grid-cols-[18rem_minmax(0,1fr)] md:grid-rows-[auto_auto_1fr] md:gap-x-8", big && "grid-cols-1")}>
        <div className="flex flex-col gap-2 md:row-span-3">
          <button type="button" className="rounded-[4.75%/3.4%] md:pointer-events-none" aria-label={big ? "Reducir la imagen" : "Ampliar la imagen"} onClick={() => setBig(!big)}>
            <CardImage card={card} lang={prefs.language} size="large" face={face} />
          </button>
          {card.has_back && <Button variant="outline" className="px-2" onClick={() => setFace(face === "front" ? "back" : "front")}><RefreshCw size={16} strokeWidth={1.75} />Girar</Button>}
        </div>

        <div className="flex min-w-0 flex-col gap-2 text-sm">
          <p className="text-2xl leading-8 font-semibold">{eur(priceFor(card, finish))}</p>
          <p className="text-muted-foreground">{finishLabel(finish)}</p>
          <Rarity rarity={card.rarity} />
          <ManaPips cost={card.mana_cost} />
          <p className="text-muted-foreground">{card.type_line}</p>
        </div>

        <div className="col-span-full flex flex-col gap-4 md:col-span-1 md:col-start-2">
          <Button className="w-full" onClick={() => void change(card, 1, finish, language, condition)}><Plus size={20} strokeWidth={1.75} />Añadir a mi colección</Button>
          {custom ? (
            <div className="grid grid-cols-2 gap-4">
              <SelectField label="Acabado" value={finish} options={finishes(card.finishes)} onValue={(v) => setFinish(v as Finish)} />
              <SelectField label="Idioma" value={language} options={CARD_LANGUAGES} onValue={setLanguage} />
              <SelectField label="Estado" value={condition} options={CARD_CONDITIONS} onValue={setCondition} />
            </div>
          ) : (
            <p className="-my-2 flex items-center justify-between gap-4 text-sm text-muted-foreground">
              {finishLabel(finish)}, {langLabel(language).toLowerCase()}, casi nueva
              <Button variant="link" size="inline" onClick={() => setCustom(true)}>Cambiar</Button>
            </p>
          )}
        </div>

        <Tabs.Root defaultValue="copias" className="col-span-full min-w-0 md:col-span-1 md:col-start-2">
          <Tabs.List className="mb-2 flex border-b" aria-label="Detalles de la carta">
            <TabItem value="copias">Mis copias{copies > 0 && ` (${num(copies)})`}</TabItem><TabItem value="precio">Precio</TabItem><TabItem value="texto">Texto</TabItem>
          </Tabs.List>
          <div className="min-h-40">
            <Tabs.Content value="copias">
              {mine.length === 0 ? <p className="py-4 text-sm text-muted-foreground">Todavía no la tienes.</p> : <ul>{mine.map((i) => <CopyRow key={i.id} item={i} />)}</ul>}
            </Tabs.Content>
            <Tabs.Content value="precio" className="flex flex-col gap-4 py-2">
              <dl className="flex flex-col">{card.finishes.map((f) => <div key={f} className="flex min-h-11 items-center justify-between border-b"><dt className="text-muted-foreground">{finishLabel(f)}</dt><dd className="font-medium">{eur(priceFor(card, f))}</dd></div>)}</dl>
              <LineChart points={points} title="Evolución del precio" />
              <Button asChild variant="outline"><a href={market} target="_blank" rel="noreferrer">Ver en Cardmarket<ExternalLink size={16} strokeWidth={1.75} /></a></Button>
            </Tabs.Content>
            <Tabs.Content value="texto" className="flex flex-col gap-4 py-2 text-sm">
              {oracle?.oracle_text && <p className="max-w-prose text-base whitespace-pre-line">{oracle.oracle_text}</p>}
              {legal.length > 0 && <p className="text-muted-foreground">Se puede jugar en {legal.map((f) => (oracle!.legalities[f] === "legal" ? FORMAT_LABELS[f] : `${FORMAT_LABELS[f]} (${LEGALITY_LABELS[oracle!.legalities[f]].toLowerCase()})`)).join(", ")}.</p>}
              {card.artist && <p className="text-muted-foreground">Ilustración de {card.artist}.</p>}
            </Tabs.Content>
          </div>
        </Tabs.Root>
      </div>
    </Panel>
  );
}
