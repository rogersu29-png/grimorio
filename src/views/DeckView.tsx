import { memo, useState } from "react";
import { ChevronLeft, Ellipsis, Plus, SearchX, SquareStack } from "lucide-react";
import { artUrl, deckColors, deckCover, formatLabel, groupRows, manaCurve, ownText, review, shortName, useDecks, cardKey, type Deck, type DeckRow } from "../lib/decks";
import { eur, num, plural, rarityColor } from "../lib/cards";
import { useStore } from "../lib/store";
import { cn } from "../lib/cn";
import { AddCardsPanel, DeckCardPanel, DeckOptionsPanel } from "../components/DeckPanels";
import { CardImage, followPointer } from "../components/CardList";
import { Metrics } from "../components/Metrics";
import { Button } from "../components/ui/button";
import { Empty, Notice, RowsSkeleton } from "../components/ui/display";
import { ManaCost } from "../components/Mana";
import { Segmented, SwitchField } from "../components/ui/fields";

export function DeckView({ id }: { id: string }) {
  const { decks, error, reload } = useDecks();
  const deck = decks?.find((d) => d.id === id);
  if (deck) return <DeckContent deck={deck} />;
  if (error) return <Notice>{error}<Button variant="outline" onClick={() => void reload()}>Reintentar</Button></Notice>;
  if (!decks) return <RowsSkeleton />;
  return <Empty icon={<SearchX size={32} strokeWidth={1.5} />} title="No encuentro ese mazo" text="Puede que lo hayas borrado."><Button asChild><a href="#/mazos">Ver mazos</a></Button></Empty>;
}

interface RowProps { row: DeckRow; have: number; warning?: string; lang: string; onOpen: (r: DeckRow) => void }
const stateText = (row: DeckRow, have: number) => { const n = row.quantity - have; return n <= 0 ? (row.quantity === 1 ? "La tienes" : "Las tienes") : n === 1 ? "Falta 1" : `Faltan ${n}`; };
const State = ({ row, have, warning }: { row: DeckRow; have: number; warning?: string }) => (
  <span className={cn("text-xs", warning || have < row.quantity ? "font-medium text-(--down)" : "text-muted-foreground")}>{warning ?? stateText(row, have)}</span>
);

const Tile = memo(function Tile({ row, have, warning, lang, onOpen }: RowProps) {
  const name = shortName(row.card, lang);
  return (
    <article className="deck-card -m-2 p-2 [contain-intrinsic-size:auto_220px] [content-visibility:auto]">
      <button type="button" className="foil glow group block w-full rounded-[4.75%/3.4%]" data-owned={have > 0} style={{ "--glow": rarityColor(row.card.rarity) } as React.CSSProperties} onPointerMove={followPointer} onClick={() => onOpen(row)}
        aria-label={`${row.quantity} ${name}, ${(warning ?? stateText(row, have)).toLowerCase()}`}>
        <CardImage card={row.card} lang={lang} className={cn("transition-opacity", have === 0 && "opacity-40 group-hover:opacity-90")} />
      </button>
      <span className="mt-2 flex items-baseline justify-between gap-1"><b className="text-sm font-semibold">{row.quantity}×</b><State row={row} have={have} warning={warning} /></span>
    </article>
  );
});

const Line = memo(function Line({ row, have, warning, lang, onOpen, elsewhere }: RowProps & { elsewhere: string }) {
  const price = row.card.eur ?? row.card.eur_min;
  return (
    <li className="deck-card border-b last:border-0">
      <button type="button" className="flex min-h-14 w-full items-center gap-3 rounded-md py-2 text-left transition-colors hover:bg-muted/60 active:bg-muted" onClick={() => onOpen(row)}>
        <b className="w-7 shrink-0 text-right font-semibold">{row.quantity}</b>
        <span className="min-w-0 flex-1"><span className="block truncate font-medium">{shortName(row.card, lang)}</span>
          <span className="block truncate text-xs text-muted-foreground"><State row={row} have={have} warning={warning} />{warning && have < row.quantity && `, ${stateText(row, have).toLowerCase()}`}{have < row.quantity && elsewhere}</span></span>
        <ManaCost cost={row.card.mana_cost?.split(" // ")[0]} />
        <span className="w-16 shrink-0 text-right text-sm">{eur(price === null ? null : price * row.quantity)}</span>
      </button>
    </li>
  );
});

function Curve({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  return (
    <section className="flex flex-col gap-4">
      <h2>Curva de maná</h2>
      <ol className="curve flex h-32 items-end gap-2">{values.map((n, i) => (
        <li key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1 text-xs text-muted-foreground" aria-label={`Coste ${i === 6 ? "6 o más" : i}: ${plural(n, "carta", "cartas")}`}>
          <span className="font-medium text-foreground">{n || ""}</span><span className={cn("min-h-0.5 w-full rounded-t-sm bg-primary", !n && "opacity-25")} style={{ height: `${(n / max) * 72}%` }} />{i === 6 ? "6+" : i}
        </li>))}</ol>
    </section>
  );
}

function DeckContent({ deck }: { deck: Deck }) {
  const { prefs, setPrefs } = useStore();
  const { holds, status } = useDecks();
  const [panel, setPanel] = useState<"add" | "options" | null>(null);
  const [open, setOpen] = useState<DeckRow | null>(null);
  const [lacking, setLacking] = useState(false);
  const s = status.get(deck.id)!, check = review(deck, prefs.language);
  const cover = deckCover(deck), art = cover && artUrl(cover.card);
  const colors = deckColors(deck).map((c) => `{${c}}`).join("");
  const have = (r: DeckRow) => s.have.get(r.id) ?? 0;
  const missing = s.total - s.owned;
  const only = lacking && missing > 0;
  // Al guardarse, una carta recién añadida cambia de identificador: se sigue por carta y zona.
  const current = open && (deck.cards.find((r) => r.id === open.id) ?? deck.cards.find((r) => r.card.id === open.card.id && r.board === open.board));
  const elsewhere = (r: DeckRow) => { const t = ownText(1, holds.get(cardKey(r.card)), deck.id).split(", ").slice(1).join(", "); return t ? `, ${t}` : ""; };
  const empty = deck.cards.length === 0;

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <div className="flex items-center justify-between gap-2">
        <a href="#/mazos" className="-ml-2 inline-flex h-11 items-center gap-1 rounded-md px-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground active:bg-muted"><ChevronLeft size={20} strokeWidth={1.75} />Mazos</a>
        <span className="flex gap-2"><Button variant="ghost" size="icon" aria-label="Opciones del mazo" onClick={() => setPanel("options")}><Ellipsis size={20} strokeWidth={1.75} /></Button>
          {!empty && <Button onClick={() => setPanel("add")}><Plus size={18} strokeWidth={1.75} />Añadir cartas</Button>}</span>
      </div>
      <header className="flex items-center gap-4">
        <span className="grid h-20 w-28 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted text-muted-foreground md:h-32 md:w-48">{art ? <img src={art} alt="" className="size-full object-cover" title={cover.card.artist ? `Ilustración de ${cover.card.artist}` : undefined} /> : <SquareStack size={32} strokeWidth={1.5} aria-hidden="true" />}</span>
        <div className="flex min-w-0 flex-1 flex-col gap-2"><h1 className="text-3xl leading-8 break-words md:text-5xl md:leading-13">{deck.name}</h1><p className="flex items-center gap-2 text-sm text-muted-foreground">{colors && <ManaCost cost={colors} />}{formatLabel(deck.format)}{deck.built_at && ", montado"}</p></div>
      </header>
      {empty ? (
        <Empty icon={<SquareStack size={32} strokeWidth={1.5} />} title="Este mazo está vacío" text="Busca cartas por su nombre. Te diré cuáles tienes ya."><Button onClick={() => setPanel("add")}><Plus size={18} strokeWidth={1.75} />Añadir cartas</Button></Empty>
      ) : <>
        <Metrics items={[
          { label: "Cartas", value: check.size < check.goal ? `${num(check.size)} de ${check.goal}` : num(check.size), note: check.note },
          { label: "Las tienes", value: `${num(s.owned)} de ${num(s.total)}`, note: missing === 0 ? "Todas" : missing === 1 ? "Falta 1" : `Faltan ${num(missing)}` },
          { label: "Te falta", value: eur(s.cost), note: s.unpriced > 0 ? `${num(s.unpriced)} sin precio` : `Vale ${eur(s.value)}` }
        ]} />
        {check.problems.length > 0 && <Notice><ul className="problems flex flex-col gap-1">{check.problems.slice(0, 5).map((p) => <li key={p}>{p}</li>)}{check.problems.length > 5 && <li>Y {check.problems.length - 5} avisos más.</li>}</ul></Notice>}
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_15rem] lg:gap-10">
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <Segmented className="deck-view" label="Cómo ver el mazo" value={prefs.deckView} onValue={(deckView) => setPrefs({ deckView })} options={[{ id: "visual", label: "Visual" }, { id: "list", label: "Lista" }]} />
              {missing > 0 && <SwitchField label="Solo las que faltan" checked={lacking} onChecked={setLacking} />}
            </div>
            {groupRows(only ? deck.cards.filter((r) => have(r) < r.quantity) : deck.cards).map((g) => (
              <section key={g.name} className="flex flex-col gap-2">
                <h2 className="flex items-baseline gap-2">{g.name}<span className="text-sm font-normal text-muted-foreground">{num(g.rows.reduce((n, r) => n + (only ? r.quantity - have(r) : r.quantity), 0))}</span></h2>
                {prefs.deckView === "visual"
                  ? <div className="grid grid-cols-3 gap-x-3 gap-y-4 pt-1 sm:grid-cols-4 lg:grid-cols-5 lg:gap-x-5">{g.rows.map((r) => <Tile key={r.id} row={r} have={have(r)} warning={check.bad.get(r.id)} lang={prefs.language} onOpen={setOpen} />)}</div>
                  : <ul>{g.rows.map((r) => <Line key={r.id} row={r} have={have(r)} warning={check.bad.get(r.id)} lang={prefs.language} onOpen={setOpen} elsewhere={elsewhere(r)} />)}</ul>}
              </section>
            ))}
          </div>
          <aside className="mt-8 flex flex-col gap-4 lg:mt-0"><Curve values={manaCurve(deck)} /><p className="text-xs text-muted-foreground">«Te falta» cuenta la edición más barata de cada carta.</p></aside>
        </div>
      </>}
      {panel === "add" && <AddCardsPanel deck={deck} onClose={() => setPanel(null)} />}
      {panel === "options" && <DeckOptionsPanel deck={deck} onClose={() => setPanel(null)} />}
      {current && <DeckCardPanel deck={deck} row={current} warning={check.bad.get(current.id)} onClose={() => setOpen(null)} />}
    </div>
  );
}
