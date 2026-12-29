import { useEffect, useRef, useState } from "react";
import { Plus, RefreshCw, SquareStack } from "lucide-react";
import { DeckPicker } from "./DeckPanels";
import { RadioGroup, Tabs } from "radix-ui";
import { fetchOracle, fetchPriceHistory, type Card, type Finish, type Oracle, type PricePoint } from "../lib/api";
import { cardKey, useDecks } from "../lib/decks";
import { useStore } from "../lib/store";
import { typeLine } from "../lib/cardTypes";
import { cn } from "../lib/cn";
import { copiesOf, defaults, displayName, eur, finishLabel, langLabel, num, priceFor, rarityColor, variation, missingSince } from "../lib/cards";
import { CARD_CONDITIONS, CARD_LANGUAGES, FORMAT_LABELS, LEGALITY_LABELS } from "../lib/mtg";
import { Button } from "./ui/button";
import { Rarity } from "./ui/display";
import { ManaCost, RulesText } from "./Mana";
import { SelectField } from "./ui/fields";
import { Panel } from "./ui/panel";
import { CardImage, followPointer } from "./CardList";
import { Change } from "./Change";
import { CopiesToggle, CopyLine, SingleCopy, eachCopy } from "./Copies";
import { MarketPrice } from "./MarketPrice";

const TabItem = ({ value, children }: { value: string; children: React.ReactNode }) => (
  <Tabs.Trigger value={value} className="h-11 flex-1 border-b-2 border-transparent px-2 text-sm font-medium text-muted-foreground transition-colors -outline-offset-2 hover:text-foreground active:bg-muted data-[state=active]:border-primary data-[state=active]:text-foreground">{children}</Tabs.Trigger>
);

/** Ficha de una carta. Desde ella se puede pasar a otra versión sin cerrarla. */
export function CardPanel({ card, onClose, start, tab = "copias" }: { card: Card; onClose: () => void; start?: Finish; tab?: "copias" | "precio" | "texto" }) {
  const { prefs, setMap } = useStore();
  const [shown, setShown] = useState({ card, finish: start, tab: tab as string }), top = useRef<HTMLDivElement>(null);
  const go = (next: Card, finish: Finish) => { setShown({ card: next, finish, tab: "precio" }); top.current?.scrollIntoView({ block: "start" }); };
  return (
    <Panel wide title={`${shown.card.collector_number} - ${displayName(shown.card, prefs.language)}`} description={setMap.get(shown.card.set_code)?.name ?? shown.card.set_code} onClose={onClose}>
      <div ref={top}><CardSheet key={shown.card.id} card={shown.card} start={shown.finish} tab={shown.tab} onOpen={go} /></div>
    </Panel>
  );
}

function CardSheet({ card, start, tab, onOpen }: { card: Card; start?: Finish; tab: string; onOpen: (c: Card, f: Finish) => void }) {
  const { byCard, change, prefs, refs, setMap } = useStore();
  const mine = byCard.get(card.id) ?? [];
  const d = defaults(card, prefs.language);
  const [face, setFace] = useState<"front" | "back">("front");
  const [big, setBig] = useState(false);
  const [custom, setCustom] = useState(false);
  const [finish, setFinish] = useState<Finish>(start ?? d.finish);
  const [language, setLanguage] = useState(d.language);
  const [condition, setCondition] = useState("NM");
  const [oracle, setOracle] = useState<Oracle | null>(null);
  const [history, setHistory] = useState<PricePoint[] | null>(null);

  useEffect(() => {
    let live = true;
    if (card.oracle_id) fetchOracle(card.oracle_id).then((o) => live && setOracle(o)).catch(() => undefined);
    fetchPriceHistory(card.id).then((h) => live && setHistory(h)).catch(() => live && setHistory([]));
    return () => { live = false; };
  }, [card]);

  const legal = oracle ? Object.keys(FORMAT_LABELS).filter((f) => oracle.legalities[f] && oracle.legalities[f] !== "not_legal") : [];
  const [spanish, setSpanish] = useState(prefs.language === "es");
  const translated = !!oracle?.text_es, rules = spanish && translated ? oracle.text_es : oracle?.oracle_text;
  const [toDeck, setToDeck] = useState(false);
  const copies = copiesOf(mine);
  const ref = refs.get(card.id);
  const { decks } = useDecks();
  const inDecks = (decks ?? []).flatMap((k) => { const n = k.cards.reduce((a, r) => a + (cardKey(r.card) === cardKey(card) ? r.quantity : 0), 0); return n ? [{ id: k.id, name: k.name, n }] : []; });

  return (
      <div className={cn("grid grid-cols-[8rem_minmax(0,1fr)] gap-x-4 gap-y-6 md:grid-cols-[18rem_minmax(0,1fr)] md:grid-rows-[auto_auto_1fr] md:gap-x-8", big && "grid-cols-1")}>
        <div className="flex flex-col gap-2 md:row-span-3">
          <button type="button" className="foil glow rounded-[4.75%/3.4%] md:cursor-default" data-owned data-foil={finish !== "nonfoil"} style={{ "--glow": rarityColor(card.rarity) } as React.CSSProperties} onPointerMove={followPointer} aria-label={big ? "Reducir la imagen" : "Ampliar la imagen"} onClick={() => setBig(!big)}>
            <CardImage card={card} lang={prefs.language} size="large" face={face} />
          </button>
          {card.has_back && <Button variant="outline" className="px-2" onClick={() => setFace(face === "front" ? "back" : "front")}><RefreshCw size={16} strokeWidth={1.75} />Girar</Button>}
        </div>

        <div className="flex min-w-0 flex-col gap-3 text-sm">
          <Rarity rarity={card.rarity} />
          <ManaCost cost={card.mana_cost} />
          <p className="text-muted-foreground">{(spanish && oracle?.type_es) || typeLine(card.type_line, prefs.language)}</p>
        </div>

        <div className="col-span-full flex flex-col gap-4 md:col-span-1 md:col-start-2">
          <RadioGroup.Root aria-label="Acabado" value={finish} onValueChange={(v) => setFinish(v as Finish)} className="variants flex gap-2">
            {card.finishes.map((f) => (
              <RadioGroup.Item key={f} value={f} className="flex min-w-0 flex-1 flex-col items-start gap-1 rounded-lg border border-border bg-(--glass) px-4 py-3 text-left transition-colors hover:border-input active:bg-muted data-[state=checked]:border-primary">
                <span className="text-xs text-muted-foreground">{finishLabel(f)}</span><span className="text-lg leading-6 font-semibold">{eur(priceFor(card, f))}</span><Change v={variation(card, f, ref)} old={missingSince(card, f)} long />
              </RadioGroup.Item>
            ))}
          </RadioGroup.Root>
          <Button className="w-full" onClick={() => void change(card, 1, finish, language, condition)}><Plus size={20} strokeWidth={1.75} />Añadir a mi colección</Button>
          <Button variant="outline" className="to-deck w-full" aria-expanded={toDeck} onClick={() => setToDeck(!toDeck)}><SquareStack size={18} strokeWidth={1.75} />Añadir a un mazo</Button>
          {toDeck && <DeckPicker card={card} />}
          {custom ? (
            <div className="grid grid-cols-2 gap-4">
              <SelectField label="Idioma" value={language} options={CARD_LANGUAGES} onValue={setLanguage} />
              <SelectField label="Estado" value={condition} options={CARD_CONDITIONS} onValue={setCondition} />
            </div>
          ) : (
            <p className="-my-2 flex items-center justify-between gap-4 text-sm text-muted-foreground">
              {langLabel(language)}, casi nueva
              <Button variant="link" size="inline" onClick={() => setCustom(true)}>Cambiar</Button>
            </p>
          )}
        </div>

        <Tabs.Root defaultValue={tab} className="col-span-full min-w-0 md:col-span-1 md:col-start-2">
          <Tabs.List className="mb-2 flex border-b" aria-label="Detalles de la carta">
            <TabItem value="copias">Mis copias{copies > 0 && ` (${num(copies)})`}</TabItem><TabItem value="precio">Precio</TabItem><TabItem value="texto">Texto</TabItem>
          </Tabs.List>
          <div className="min-h-40">
            <Tabs.Content value="copias">
              {mine.length === 0 ? <p className="py-4 text-sm text-muted-foreground">Todavía no la tienes.</p> : <>
                {copies > 1 && <CopiesToggle />}
                <ul>{prefs.copies === "single" ? eachCopy(mine).map(({ key, ...c }) => <SingleCopy key={key} {...c} />) : mine.map((i) => <CopyLine key={i.id} item={i} />)}</ul>
              </>}
              {inDecks.length > 0 && <p className="in-decks border-t pt-4 text-sm text-muted-foreground">En tus mazos: {inDecks.map((k, i) => <span key={k.id}>{i > 0 && ", "}<a className="text-foreground underline underline-offset-4 hover:no-underline" href={`#/mazos/${k.id}`}>{k.name}</a> ({k.n})</span>)}</p>}
            </Tabs.Content>
            <Tabs.Content value="precio" className="py-4"><MarketPrice card={card} finish={finish} history={history} onOpen={onOpen} /></Tabs.Content>
            <Tabs.Content value="texto" className="flex flex-col gap-4 py-2 text-sm">
              {rules && <div className="rules flex flex-col gap-3">
                {spanish && !translated && <p className="text-muted-foreground">No está disponible el texto oficial completo en español. Se muestra el original en inglés.</p>}
                <p lang={spanish && translated ? "es" : "en"} className="max-w-prose text-base leading-7 whitespace-pre-line"><RulesText text={rules} /></p>
                {translated && <p className="text-xs text-muted-foreground">
                  {spanish ? `Texto impreso en ${setMap.get(oracle.es_set ?? "")?.name ?? "la edición española"}. Si las reglas cambiaron después, vale el original. ` : "Texto vigente, en inglés. "}
                  <button type="button" className="rounded-sm text-foreground underline underline-offset-4 hover:no-underline" onClick={() => setSpanish(!spanish)}>{spanish ? "Ver el original en inglés" : "Ver en español"}</button>
                </p>}
              </div>}
              {legal.length > 0 && <p className="text-muted-foreground">Se puede jugar en {legal.map((f) => (oracle!.legalities[f] === "legal" ? FORMAT_LABELS[f] : `${FORMAT_LABELS[f]} (${LEGALITY_LABELS[oracle!.legalities[f]].toLowerCase()})`)).join(", ")}.</p>}
              {card.artist && <p className="text-muted-foreground">Ilustración de {card.artist}.</p>}
            </Tabs.Content>
          </div>
        </Tabs.Root>
      </div>
  );
}
