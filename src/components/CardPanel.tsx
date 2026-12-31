import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Plus, SquareStack, X } from "lucide-react";
import { Tabs } from "radix-ui";
import { fetchOracle, fetchPriceHistory, type Card, type Finish, type Oracle, type PricePoint } from "../lib/api";
import { artUrl, cardKey, useDecks } from "../lib/decks";
import { useStore } from "../lib/store";
import { typeLine } from "../lib/cardTypes";
import { cn } from "../lib/cn";
import { copiesOf, defaults, displayName, eur, finishLabel, langLabel, missingSince, num, priceFor, rarityColor, variation } from "../lib/cards";
import { CARD_CONDITIONS, CARD_LANGUAGES, FORMAT_LABELS, LEGALITY_LABELS } from "../lib/mtg";
import { DeckPicker } from "./DeckPanels";
import { Button } from "./ui/button";
import { Rarity, Skeleton } from "./ui/display";
import { ManaCost, NumberedName, RulesText } from "./Mana";
import { Segmented, SelectField } from "./ui/fields";
import { Corner, Panel, PanelClose, PanelTitle } from "./ui/panel";
import { CardImage, followPointer } from "./CardList";
import { Change } from "./Change";
import { CopiesToggle, CopyLine, SingleCopy, eachCopy } from "./Copies";
import { FullCard, Versions, useVersions, type Version } from "./CardVersions";
import { MarketPrice } from "./MarketPrice";

/** Una parada de la lista desde la que se abre la ficha. */
export interface Stop { card: Card; finish?: Finish }
export type CardTab = "versiones" | "copias" | "precio";

const TabItem = ({ value, children }: { value: CardTab; children: React.ReactNode }) => (
  <Tabs.Trigger value={value} className="h-11 flex-1 border-b-2 border-transparent px-2 text-sm font-medium text-muted-foreground transition-colors -outline-offset-2 hover:text-foreground active:bg-muted data-[state=active]:border-primary data-[state=active]:text-(--title-soft)">{children}</Tabs.Trigger>
);

/** Texto, tipo y legalidad. undefined mientras llega; «failed» si no se ha podido leer. */
function useOracle(id: string | null) {
  const [got, setGot] = useState<{ id: string; oracle: Oracle | null; failed?: boolean } | null>(null);
  useEffect(() => {
    if (!id) return;
    let live = true;
    fetchOracle(id).then((oracle) => live && setGot({ id, oracle })).catch(() => live && setGot({ id, oracle: null, failed: true }));
    return () => { live = false; };
  }, [id]);
  return !id ? { oracle: null, failed: false } : got?.id === id ? { oracle: got.oracle, failed: !!got.failed } : { oracle: undefined, failed: false };
}

/** Deslizar a los lados. En vertical, el dedo sigue moviendo el panel. */
function useSwipe(go: (d: 1 | -1) => void) {
  const from = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (e: React.TouchEvent) => { from.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; },
    onTouchEnd: (e: React.TouchEvent) => {
      const a = from.current, b = e.changedTouches[0];
      from.current = null;
      if (a && Math.abs(b.clientX - a.x) > 56 && Math.abs(b.clientX - a.x) > 2 * Math.abs(b.clientY - a.y)) go(b.clientX < a.x ? 1 : -1);
    }
  };
}

/** Ficha de una carta. Con «list» se pasa a la anterior y a la siguiente sin cerrarla. */
export function CardPanel({ card, onClose, start, tab = "versiones", list }: { card: Card; onClose: () => void; start?: Finish; tab?: CardTab; list?: Stop[] }) {
  const { prefs, setMap } = useStore();
  // La lista se queda como estaba al abrir: añadir una carta la quitaría de «Me faltan» y se perdería el sitio.
  const [stops] = useState(() => (list && list.length > 1 ? list : null));
  const [at, setAt] = useState(() => { const same = (s: Stop) => s.card.id === card.id, i = stops?.findIndex((s) => same(s) && (!start || !s.finish || s.finish === start)) ?? 0; return i >= 0 ? i : Math.max(0, stops!.findIndex(same)); });
  const [shown, setShown] = useState<Version>(() => ({ card, finish: start ?? defaults(card, prefs.language).finish }));
  const [part, setPart] = useState<CardTab>(tab), [full, setFull] = useState<Version | null>(null), [spanish, setSpanish] = useState(prefs.language === "es");
  const top = useRef<HTMLDivElement>(null);
  const { versions, state } = useVersions(shown.card), { oracle, failed } = useOracle(shown.card.oracle_id);
  const show = (v: Version) => { setShown(v); setFull(null); top.current?.scrollIntoView({ block: "start" }); };
  const fullAt = full ? Math.max(0, versions.findIndex((v) => v.card.id === full.card.id && v.finish === full.finish)) : 0;
  const [place, count] = full ? [fullAt, versions.length] : [at, stops?.length ?? 1];
  const go = (d: 1 | -1) => {
    const to = place + d;
    if (to < 0 || to >= count) return;
    if (full) { setFull(versions[to]); return; }
    const s = stops![to];
    setAt(to);
    show({ card: s.card, finish: s.finish ?? defaults(s.card, prefs.language).finish });
  };
  const back = () => { if (!full) return false; setFull(null); return true; };

  // En el PC, con las flechas del teclado. Dentro de un campo, unas pestañas o la gráfica, las flechas son suyas.
  const latest = useRef(go);
  latest.current = go;
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
      if (!d || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || (e.target as HTMLElement).closest?.("input,select,textarea,svg,[role=tablist],[role=group],[role=radiogroup]")) return;
      latest.current(d);
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, []);
  const swipe = useSwipe(go);

  const translated = !!oracle?.text_es, rules = spanish && translated ? oracle.text_es : oracle?.oracle_text;
  const text = oracle === undefined ? <div className="flex flex-col gap-2" role="status" aria-label="Cargando el texto"><Skeleton className="h-4" /><Skeleton className="h-4 w-4/5" /></div>
    : failed ? <p className="text-sm text-muted-foreground">No se ha podido cargar el texto de la carta.</p>
    : rules ? <p lang={spanish && translated ? "es" : "en"} className="rules max-w-prose text-base leading-7 whitespace-pre-line"><RulesText text={rules} /></p> : null;
  const what = full ? "versión" : "carta";
  const bar = (
    <header className="card-bar flex min-h-12 items-center justify-between gap-2 px-2 pt-1 md:px-4 md:pt-3">
      <span className="flex w-24">{full ? <Button variant="ghost" size="icon" aria-label="Volver a la ficha" onClick={back}><ArrowLeft size={20} strokeWidth={1.75} /></Button>
        : <PanelClose><Button variant="ghost" size="icon" aria-label="Cerrar"><X size={20} strokeWidth={1.75} /></Button></PanelClose>}</span>
      <p className="text-sm text-muted-foreground" role="status">{count > 1 && `${what[0].toUpperCase()}${what.slice(1)} ${num(place + 1)} de ${num(count)}`}</p>
      <span className="flex w-24 justify-end">{count > 1 && <>
        <Button variant="ghost" size="icon" aria-label={`${what === "carta" ? "Carta" : "Versión"} anterior`} disabled={place === 0} onClick={() => go(-1)}><ChevronLeft size={20} strokeWidth={1.75} /></Button>
        <Button variant="ghost" size="icon" aria-label={`${what === "carta" ? "Carta" : "Versión"} siguiente`} disabled={place === count - 1} onClick={() => go(1)}><ChevronRight size={20} strokeWidth={1.75} /></Button></>}</span>
    </header>
  );
  return (
    <Panel wide bar={bar} onBack={back} title={displayName(shown.card, prefs.language)} description={setMap.get(shown.card.set_code)?.name ?? shown.card.set_code} onClose={onClose}>
      <div ref={top} className="scroll-mt-4">
        {full ? <div {...swipe}><PanelTitle className="sr-only">{full.card.collector_number} - {displayName(full.card, prefs.language)}</PanelTitle>
            <FullCard key={`${full.card.id} ${full.finish}`} version={full} spanish={spanish} onSpanish={setSpanish} canSwitch={translated || !!full.card.id_es} text={text} /></div>
          : <CardSheet key={shown.card.id} {...shown} onFinish={(finish) => setShown({ ...shown, finish })} part={part} onPart={setPart} versions={versions} state={state} oracle={oracle} text={text} spanish={spanish} onSpanish={setSpanish} onOpen={show} onFull={(v) => { setFull(v); top.current?.scrollIntoView({ block: "start" }); }} swipe={swipe} />}
      </div>
    </Panel>
  );
}

/** Las cuatro esquinas del marco de la carta. */
const CORNERS = ["top-2 left-3 md:top-1.5 md:left-1.5", "top-2 right-3 -scale-x-100 md:top-1.5 md:right-1.5", "bottom-2 left-3 -scale-y-100 md:bottom-1.5 md:left-1.5", "right-3 bottom-2 -scale-100 md:right-1.5 md:bottom-1.5"];
const link = "inline-flex min-h-9 items-center rounded-sm text-foreground underline underline-offset-4 hover:no-underline";

function CardSheet({ card, finish, onFinish, part, onPart, versions, state, oracle, text, spanish, onSpanish, onOpen, onFull, swipe }: Version & {
  onFinish: (f: Finish) => void; part: CardTab; onPart: (t: CardTab) => void; versions: Version[]; state: "loading" | "ok" | "failed"; oracle: Oracle | null | undefined; text: React.ReactNode;
  spanish: boolean; onSpanish: (v: boolean) => void; onOpen: (v: Version) => void; onFull: (v: Version) => void; swipe: ReturnType<typeof useSwipe>;
}) {
  const { byCard, change, prefs, refs, setMap } = useStore(), { decks } = useDecks();
  const mine = byCard.get(card.id) ?? [], copies = copiesOf(mine);
  const [language, setLanguage] = useState(defaults(card, prefs.language).language), [condition, setCondition] = useState("NM"), [custom, setCustom] = useState(false), [toDeck, setToDeck] = useState(false), [more, setMore] = useState(false);
  const [history, setHistory] = useState<PricePoint[] | null>(null), wanted = part === "precio";
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    fetchPriceHistory(card.id).then((h) => live && setHistory(h)).catch(() => live && setHistory([]));
    return () => { live = false; };
  }, [card.id, wanted]);

  const name = displayName(card, prefs.language), art = artUrl(card), price = priceFor(card, finish), set = setMap.get(card.set_code), translated = !!oracle?.text_es;
  const legal = oracle ? Object.keys(FORMAT_LABELS).filter((f) => oracle.legalities[f] && oracle.legalities[f] !== "not_legal") : [];
  const inDecks = (decks ?? []).flatMap((k) => { const n = k.cards.reduce((a, r) => a + (cardKey(r.card) === cardKey(card) ? r.quantity : 0), 0); return n ? [{ id: k.id, name: k.name, n }] : []; });
  const others = [...new Map(versions.map((v) => [v.card.id, v.card])).values()].filter((c) => c.id !== card.id);
  const whole = () => onFull({ card, finish });
  return (
    <div className="sheet animate-in duration-150 fade-in-0 md:grid md:grid-cols-[20rem_minmax(0,1fr)] md:gap-x-8">
      <div {...swipe} className="-mx-4 -mt-2 md:sticky md:top-0 md:mx-0 md:mt-0 md:self-start">
        {/* La carta entera. En el móvil se ajusta al alto para que el nombre y el precio queden a la vista, sobre su propia ilustración desenfocada. */}
        <div className="stage relative flex justify-center overflow-hidden px-4 py-4 md:block md:rounded-2xl md:border md:border-(--edge) md:bg-(image:--disc) md:p-6">
          {CORNERS.map((c) => <Corner key={c} className={cn("md:size-6", c)} />)}
          {art && <img src={art} alt="" aria-hidden="true" decoding="async" className="backdrop md:hidden" onError={(e) => { e.currentTarget.hidden = true; }} />}
          <button type="button" className="foil glow whole relative block w-[min(18rem,calc(46dvh*63/88))] rounded-[4.75%/3.4%] md:w-full" data-owned data-foil={finish !== "nonfoil"} style={{ "--glow": rarityColor(card.rarity) } as React.CSSProperties} onPointerMove={followPointer} aria-label={`Ampliar la carta: ${name}`} onClick={whole}><CardImage card={card} lang={prefs.language} size="large" /></button>
        </div>
        <p className="flex min-h-9 items-center justify-between gap-4 px-4 text-xs text-muted-foreground md:px-0"><span className="min-w-0 truncate">{card.artist && `Ilustración de ${card.artist}`}</span><button type="button" className="min-h-9 shrink-0 rounded-sm underline underline-offset-4 hover:text-foreground hover:no-underline" onClick={whole}>{card.has_back ? "Ver las dos caras" : "Ampliar"}</button></p>
      </div>
      <div className="min-w-0">
        <div {...swipe} className="flex flex-col gap-3 pt-1">
          <div className="flex items-start justify-between gap-4"><PanelTitle className="text-2xl leading-7 font-semibold tracking-tight text-balance"><NumberedName card={card} /></PanelTitle><span className="shrink-0 pt-1 text-lg"><ManaCost cost={card.mana_cost} /></span></div>
          <div className="flex items-baseline justify-between gap-4 text-sm"><p className="text-muted-foreground">{(spanish && oracle?.type_es) || typeLine(card.type_line, prefs.language)}</p>{oracle?.power != null && oracle.toughness != null && <p className="power shrink-0 text-base font-semibold" aria-label={`Fuerza ${oracle.power}, resistencia ${oracle.toughness}`}>{oracle.power}/{oracle.toughness}</p>}</div>
        </div>

        <div className="mt-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0"><p className="flex flex-wrap items-baseline gap-x-2"><strong className={price === null ? "text-base font-medium text-muted-foreground" : "price rounded-full border border-primary/70 bg-(--tint) px-3.5 text-xl leading-9 font-semibold text-(--lit-ink)"}>{price === null ? "Sin precio" : eur(price)}</strong><Change v={variation(card, finish, refs.get(card.id))} old={missingSince(card, finish)} long /></p>
              <p className="truncate text-sm text-muted-foreground">{set?.name ?? card.set_code.toUpperCase()}, {finishLabel(finish).toLowerCase()}</p></div>
            <Button className="add" onClick={() => void change(card, 1, finish, language, condition)}><Plus size={18} strokeWidth={1.75} />Añadir</Button>
          </div>
          {card.finishes.length > 1 && <Segmented className="variants" label="Acabado" value={finish} onValue={onFinish} options={card.finishes.map((f) => ({ id: f, label: finishLabel(f), count: eur(priceFor(card, f)) }))} />}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm text-muted-foreground">
            {!custom && <span className="flex items-center gap-3">{langLabel(language)}, casi nueva<Button variant="link" size="inline" onClick={() => setCustom(true)}>Cambiar</Button></span>}
            <Button variant="outline" className={cn("to-deck text-foreground", custom && "w-full")} aria-expanded={toDeck} aria-label="Añadir a un mazo" onClick={() => setToDeck(!toDeck)}><SquareStack size={18} strokeWidth={1.75} />A un mazo</Button>
          </div>
          {custom && <div className="grid grid-cols-2 gap-4"><SelectField label="Idioma" value={language} options={CARD_LANGUAGES} onValue={setLanguage} /><SelectField label="Estado" value={condition} options={CARD_CONDITIONS} onValue={setCondition} /></div>}
          {toDeck && <DeckPicker card={card} />}
        </div>

        <div {...swipe} className="rules-block mt-4 flex flex-col gap-3 border-t pt-4">
          {text}
          <div className="-my-1 flex flex-wrap items-center gap-x-5 text-xs text-muted-foreground">
            <Rarity rarity={card.rarity} />
            {translated && <button type="button" className={link} onClick={() => onSpanish(!spanish)}>{spanish ? "Ver el original en inglés" : "Ver en español"}</button>}
            {oracle && (legal.length > 0 || (spanish && oracle.oracle_text)) && <button type="button" className={link} aria-expanded={more} onClick={() => setMore(!more)}>{legal.length ? "Dónde se juega" : "Sobre el texto"}</button>}
          </div>
          {more && oracle && <div className="about flex flex-col gap-2 text-sm text-muted-foreground">
            {legal.length > 0 && <p>Se puede jugar en {legal.map((f) => (oracle.legalities[f] === "legal" ? FORMAT_LABELS[f] : `${FORMAT_LABELS[f]} (${LEGALITY_LABELS[oracle.legalities[f]].toLowerCase()})`)).join(", ")}.</p>}
            {oracle.oracle_text && <p>{!translated ? "No está disponible el texto oficial completo en español. Se muestra el original en inglés." : spanish ? `Texto impreso en ${setMap.get(oracle.es_set ?? "")?.name ?? "la edición española"}. Si las reglas cambiaron después, vale el original.` : "Texto vigente, en inglés."}</p>}
          </div>}
        </div>

        <Tabs.Root value={part} onValueChange={(v) => onPart(v as CardTab)} className="mt-4 min-w-0">
          <Tabs.List className="flex border-b" aria-label="Detalles de la carta">
            <TabItem value="versiones">Versiones</TabItem><TabItem value="copias">Mis copias{copies > 0 && ` (${num(copies)})`}</TabItem><TabItem value="precio">Precio</TabItem>
          </Tabs.List>
          <div className="min-h-40">
            <Tabs.Content value="versiones"><Versions versions={versions} state={state} current={{ card, finish }} onOpen={onOpen} onFull={(i) => onFull(versions[i])} /></Tabs.Content>
            <Tabs.Content value="copias" className="pt-2">
              {mine.length === 0 ? <p className="py-4 text-sm text-muted-foreground">Todavía no la tienes.</p> : <>
                {copies > 1 && <CopiesToggle />}
                <ul>{prefs.copies === "single" ? eachCopy(mine).map(({ key, ...c }) => <SingleCopy key={key} {...c} />) : mine.map((i) => <CopyLine key={i.id} item={i} />)}</ul>
              </>}
              {inDecks.length > 0 && <p className="in-decks border-t pt-4 text-sm text-muted-foreground">En tus mazos: {inDecks.map((k, i) => <span key={k.id}>{i > 0 && ", "}<a className="text-foreground underline underline-offset-4 hover:no-underline" href={`#/mazos/${k.id}`}>{k.name}</a> ({k.n})</span>)}</p>}
            </Tabs.Content>
            <Tabs.Content value="precio" className="py-4"><MarketPrice card={card} finish={finish} history={history} others={others} /></Tabs.Content>
          </div>
        </Tabs.Root>
      </div>
    </div>
  );
}
