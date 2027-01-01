import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Plus, RefreshCw, SquareStack, X } from "lucide-react";
import { Tabs } from "radix-ui";
import { fetchOracle, fetchPriceHistory, ownText, spanishText, type Card, type Finish, type Oracle, type PricePoint } from "../lib/api";
import { artUrl, cardKey, useDecks } from "../lib/decks";
import { useStore } from "../lib/store";
import { typeLine } from "../lib/cardTypes";
import { cn } from "../lib/cn";
import { copiesOf, defaults, displayName, eur, finishLabel, langLabel, missingSince, num, priceFor, variation } from "../lib/cards";
import { CARD_CONDITIONS, CARD_LANGUAGES, FORMAT_LABELS, LEGALITY_LABELS } from "../lib/mtg";
import { DeckPicker } from "./DeckPanels";
import { Button } from "./ui/button";
import { Rarity, Skeleton } from "./ui/display";
import { ManaCost, NumberedName, RulesText } from "./Mana";
import { Segmented, SelectField } from "./ui/fields";
import { Layer, LayerClose, LayerTitle } from "./ui/panel";
import { CardRail, type Rail } from "./CardRail";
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

/** Deslizar a los lados sobre los datos. En vertical, el dedo sigue moviendo la ficha. */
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

/** Ficha de una carta: la carta puesta encima de la pantalla y sus datos debajo. Con «list» se arrastra a la anterior y a la siguiente sin cerrarla. */
export function CardPanel({ card, onClose, start, tab = "versiones", list }: { card: Card; onClose: () => void; start?: Finish; tab?: CardTab; list?: Stop[] }) {
  const { prefs, setMap } = useStore();
  // La lista se queda como estaba al abrir: añadir una carta la quitaría de «Me faltan» y se perdería el sitio.
  const [stops] = useState<Stop[]>(() => (list && list.length > 1 ? list : [{ card, finish: start }]));
  const [at, setAt] = useState(() => { const same = (s: Stop) => s.card.id === card.id, i = stops.findIndex((s) => same(s) && (!start || !s.finish || s.finish === start)); return i >= 0 ? i : Math.max(0, stops.findIndex(same)); });
  const [shown, setShown] = useState<Version>(() => ({ card, finish: start ?? defaults(card, prefs.language).finish }));
  const [part, setPart] = useState<CardTab>(tab), [full, setFull] = useState<Version | null>(null), [spanish, setSpanish] = useState(prefs.language === "es"), [face, setFace] = useState<"front" | "back">("front");
  const top = useRef<HTMLDivElement>(null), info = useRef<HTMLDivElement>(null), rail = useRef<Rail>(null);
  const seen = full ?? shown, { versions, state } = useVersions(shown.card), { oracle, failed } = useOracle(shown.card.oracle_id);
  const up = () => top.current?.scrollIntoView({ block: "start" });
  const show = (v: Version) => { setShown(v); setFull(null); setFace("front"); up(); };
  const fullAt = full ? Math.max(0, versions.findIndex((v) => v.card.id === full.card.id && v.finish === full.finish)) : 0;
  const [place, count] = full ? [fullAt, versions.length] : [at, stops.length];
  const slides = useMemo(() => full ? versions : stops.map((s, i): Version => (i === at ? shown : { card: s.card, finish: s.finish ?? defaults(s.card, prefs.language).finish })), [full ? versions : null, stops, at, shown, prefs.language]);
  // La carta ya está en su sitio: lo de debajo se cambia sin frenar otro arrastre que haya empezado.
  const land = (i: number) => startTransition(() => {
    setFace("front");
    if (full) { setFull(versions[i]); return; }
    setAt(i);
    setShown(slides[i]);
  });
  const moving = (on: boolean) => { if (info.current) info.current.dataset.moving = String(on); };
  useEffect(() => moving(false), [seen]);
  const go = (d: 1 | -1) => rail.current?.go(d);
  const back = () => { if (!full) return false; setFull(null); setFace("front"); return true; };

  // En el PC, con las flechas del teclado. Dentro de un campo, unas pestañas o la gráfica, las flechas son suyas.
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
      if (!d || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || (e.target as HTMLElement).closest?.("input,select,textarea,svg,[role=tablist],[role=radiogroup],.toggle")) return;
      e.preventDefault();
      go(d);
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, []);
  const swipe = useSwipe(go);

  const es = spanishText(oracle), translated = !!es, rules = spanish && es ? es : oracle?.oracle_text;
  const text = oracle === undefined ? <div className="flex flex-col gap-2" role="status" aria-label="Cargando el texto"><Skeleton className="h-4" /><Skeleton className="h-4 w-4/5" /></div>
    : failed ? <p className="text-sm text-muted-foreground">No se ha podido cargar el texto de la carta.</p>
    : rules ? <p lang={spanish && translated ? "es" : "en"} className="rules max-w-prose text-base leading-7 whitespace-pre-line"><RulesText text={rules} /></p> : null;
  const what = full ? "Versión" : "Carta", art = artUrl(seen.card), lang = full ? (spanish ? "es" : "en") : prefs.language;
  const arrow = (d: 1 | -1) => <Button variant="ghost" size="icon" className="text-foreground" aria-label={`${what} ${d < 0 ? "anterior" : "siguiente"}`} disabled={d < 0 ? place === 0 : place === count - 1} onClick={() => go(d)}>{d < 0 ? <ChevronLeft size={20} strokeWidth={1.75} /> : <ChevronRight size={20} strokeWidth={1.75} />}</Button>;
  return (
    <Layer onBack={back} title={displayName(shown.card, prefs.language)} description={setMap.get(shown.card.set_code)?.name ?? shown.card.set_code} onClose={onClose}>
      {art && <img key={art} src={art} alt="" aria-hidden="true" decoding="async" className="backdrop animate-in duration-300 fade-in-0" onError={(e) => { e.currentTarget.hidden = true; }} />}
      <div ref={top} data-veil="" className="relative mx-auto flex min-h-dvh w-full max-w-5xl flex-col md:px-6">
        <header className="card-bar sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between px-2 pt-[env(safe-area-inset-top)] md:h-18">
          {full ? <Button variant="ghost" size="icon" className="text-foreground" aria-label="Volver a la ficha" onClick={back}><ArrowLeft size={20} strokeWidth={1.75} /></Button>
            : <LayerClose><Button variant="ghost" size="icon" className="text-foreground" aria-label="Cerrar"><X size={20} strokeWidth={1.75} /></Button></LayerClose>}
          {count > 1 && <span className="flex items-center">{arrow(-1)}<p className="min-w-30 text-center text-sm text-muted-foreground" role="status">{what} {num(place + 1)} de {num(count)}</p>{arrow(1)}</span>}
          <span className="size-11" />
        </header>
        <div data-veil="" className="md:grid md:grid-cols-[27rem_minmax(0,1fr)] md:items-start md:gap-x-10">
          <div className="md:sticky md:top-18">
            <CardRail key={full ? "versiones" : "cartas"} ref={rail} className={full ? "big" : undefined} slides={slides} at={place} onAt={land} onMove={moving} onTap={full ? undefined : () => { setFull(seen); up(); }} lang={lang} face={face} />
            <p className="flex min-h-11 items-center justify-between gap-4 px-6 text-xs text-muted-foreground md:px-14"><span className="min-w-0 truncate">{seen.card.artist && `Ilustración de ${seen.card.artist}`}</span>
              {seen.card.has_back && <button type="button" className="flip inline-flex min-h-11 shrink-0 items-center gap-2 text-sm font-medium text-foreground" onClick={() => setFace(face === "front" ? "back" : "front")}><RefreshCw size={16} strokeWidth={1.75} />Girar</button>}</p>
          </div>
          <div ref={info} className="info min-w-0 px-4 pb-[max(2rem,env(safe-area-inset-bottom))] md:px-0 md:pt-3 md:pb-12">
            {full ? <FullCard key={`${full.card.id} ${full.finish}`} version={full} spanish={spanish} onSpanish={setSpanish} canSwitch={translated || !!full.card.id_es} text={text} />
              : <CardSheet key={shown.card.id} {...shown} onFinish={(finish) => setShown({ ...shown, finish })} part={part} onPart={setPart} versions={versions} state={state} oracle={oracle} text={text} spanish={spanish} onSpanish={setSpanish} onOpen={show} onFull={(v) => { setFull(v); setFace("front"); up(); }} swipe={swipe} />}
          </div>
        </div>
      </div>
    </Layer>
  );
}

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

  const price = priceFor(card, finish), set = setMap.get(card.set_code), translated = !!spanishText(oracle), own = ownText(oracle);
  const legal = oracle ? Object.keys(FORMAT_LABELS).filter((f) => oracle.legalities[f] && oracle.legalities[f] !== "not_legal") : [];
  const inDecks = (decks ?? []).flatMap((k) => { const n = k.cards.reduce((a, r) => a + (cardKey(r.card) === cardKey(card) ? r.quantity : 0), 0); return n ? [{ id: k.id, name: k.name, n }] : []; });
  const others = [...new Map(versions.map((v) => [v.card.id, v.card])).values()].filter((c) => c.id !== card.id);
  return (
    <div className="sheet animate-in duration-150 fade-in-0">
        <div {...swipe} className="flex flex-col gap-2">
          <div className="flex items-start justify-between gap-4"><LayerTitle className="text-2xl leading-7 font-semibold tracking-tight text-balance"><NumberedName card={card} /></LayerTitle><span className="shrink-0 pt-1 text-lg"><ManaCost cost={card.mana_cost} /></span></div>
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
            {own && spanish && <span className="own-text">Traducción propia</span>}
            {translated && <button type="button" className={link} onClick={() => onSpanish(!spanish)}>{spanish ? "Ver el original en inglés" : "Ver en español"}</button>}
            {oracle && (legal.length > 0 || (spanish && oracle.oracle_text)) && <button type="button" className={link} aria-expanded={more} onClick={() => setMore(!more)}>{legal.length ? "Dónde se juega" : "Sobre el texto"}</button>}
          </div>
          {more && oracle && <div className="about flex flex-col gap-2 text-sm text-muted-foreground">
            {legal.length > 0 && <p>Se puede jugar en {legal.map((f) => (oracle.legalities[f] === "legal" ? FORMAT_LABELS[f] : `${FORMAT_LABELS[f]} (${LEGALITY_LABELS[oracle.legalities[f]].toLowerCase()})`)).join(", ")}.</p>}
            {oracle.oracle_text && <p>{!translated ? "Aún no está en español. Se muestra el original en inglés." : !spanish ? "Texto vigente, en inglés." : own ? "No hay texto oficial en español de esta carta. Esta es una traducción hecha para Grimorio del texto vigente en inglés: si hay duda, vale el original." : `Texto impreso en ${setMap.get(oracle.es_set ?? "")?.name ?? "la edición española"}. Si las reglas cambiaron después, vale el original.`}</p>}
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
  );
}
