import { useState } from "react";
import { ChevronLeft, CircleCheck, CircleHelp, Ellipsis, Plus, SearchX, SquareStack, WandSparkles } from "lucide-react";
import { artUrl, deckColors, deckCover, formatLabel, groupRows, manaCurve, ownText, review, useDecks, cardKey, type Deck, type DeckRow } from "../lib/decks";
import type { Card } from "../lib/api";
import { eur, normalize, num, plural, shortDate } from "../lib/cards";
import { useStore } from "../lib/store";
import { AddCardsPanel, DeckCardPanel, DeckOptionsPanel } from "../components/DeckPanels";
import { Curve } from "../components/Curve";
import { DeckBox } from "../components/DeckBox";
import { DeckCards } from "../components/DeckCards";
import { Metrics } from "../components/Metrics";
import { Button } from "../components/ui/button";
import { Empty, Notice, RowsSkeleton } from "../components/ui/display";
import { Segmented, SelectField } from "../components/ui/fields";
import { ColorField, FilterBar } from "../components/FilterBar";
import { CardPanel } from "../components/CardPanel";
import { useOwn } from "../components/Own";

export function DeckView({ id }: { id: string }) {
  const { decks, error, reload } = useDecks();
  const deck = decks?.find((d) => d.id === id);
  if (deck) return <DeckContent deck={deck} />;
  if (error) return <Notice>{error}<Button variant="outline" onClick={() => void reload()}>Reintentar</Button></Notice>;
  if (!decks) return <RowsSkeleton />;
  return <Empty icon={<SearchX size={32} strokeWidth={1.5} />} title="No encuentro ese mazo" text="Puede que lo hayas borrado."><Button asChild><a href="#/mazos">Ver mazos</a></Button></Empty>;
}

function DeckContent({ deck }: { deck: Deck }) {
  const { prefs, setPrefs, setMap } = useStore(), own = useOwn();
  const { holds, status } = useDecks();
  const [panel, setPanel] = useState<"add" | "options" | null>(null);
  const [open, setOpen] = useState<DeckRow | null>(null);
  const [detail, setDetail] = useState<Card | null>(null);
  const [tab, setTab] = useState<"all" | "missing" | "owned">("all"), [q, setQ] = useState(""), [colors, setColors] = useState<string[]>([]), [type, setType] = useState("");
  const s = status.get(deck.id)!, check = review(deck, prefs.language);
  const cover = deckCover(deck), art = cover && artUrl(cover.card);
  const have = (r: DeckRow) => s.have.get(r.id) ?? 0;
  const missing = s.total - s.owned;
  const text = normalize(q);
  const inTab = (r: DeckRow) => tab === "all" || (tab === "missing" ? have(r) < r.quantity : have(r) > 0);
  const groups = groupRows(deck.cards);
  const shown = groupRows(deck.cards.filter((r) => inTab(r) && (!text || normalize(`${r.card.name} ${r.card.name_es ?? ""}`).includes(text)) && (!colors.length || colors.some((c) => (c === "C" ? !r.card.colors.length : r.card.colors.includes(c)))))).filter((g) => !type || g.name === type);
  const only = tab === "missing";
  const count = (r: DeckRow) => (only ? r.quantity - have(r) : tab === "owned" ? have(r) : r.quantity);
  const total = shown.reduce((n, g) => n + g.rows.reduce((m, r) => m + count(r), 0), 0);
  const complete = deck.format === "commander" ? check.size === check.goal : check.size >= check.goal;
  const waiting = deck.cards.some((r) => r.id.startsWith("nueva-"));
  const active = colors.length + Number(!!type);
  // La lectura más antigua de las expansiones de estas cartas: antes de esa fecha no se ha comprobado todo.
  const checked = deck.cards.reduce((d, r) => { const x = setMap.get(r.card.set_code)?.cards_synced_at ?? ""; return !d || x < d ? x : d; }, "");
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
        <DeckBox art={art} artist={cover?.card.artist} colors={deckColors(deck)} className="w-28 shrink-0 md:w-44" />
        <div className="flex min-w-0 flex-1 flex-col gap-2"><h1 className="named text-2xl leading-7 break-words sm:text-3xl sm:leading-9 md:text-4xl md:leading-11">{deck.name}</h1><p className="text-sm text-muted-foreground">{formatLabel(deck.format)}{deck.built_at && ", montado"}</p></div>
      </header>
      {deck.description && <p className="description -mt-1 max-w-prose text-sm whitespace-pre-line text-muted-foreground">{deck.description}</p>}
      {empty ? (
        <Empty icon={<SquareStack size={32} strokeWidth={1.5} />} title="Este mazo está vacío" text="Busca cartas por su nombre. Te diré cuáles tienes ya."><Button onClick={() => setPanel("add")}><Plus size={18} strokeWidth={1.75} />Añadir cartas</Button></Empty>
      ) : <>
        <Metrics items={[
          { label: "Cartas", value: check.size < check.goal ? `${num(check.size)} de ${check.goal}` : num(check.size), note: check.note },
          { label: "Las tienes", value: `${num(s.owned)} de ${num(s.total)}`, note: missing === 0 ? "Todas" : missing === 1 ? "Falta 1" : `Faltan ${num(missing)}` },
          { label: "Te falta", value: eur(s.cost), note: s.unpriced > 0 ? `${num(s.unpriced)} sin precio` : <>Vale {own.eur(s.value)}</> }
        ]} />
        {deck.format === "commander" && !waiting && deck.cards.some((r) => r.board === "main") && deck.cards.some((r) => r.board === "commander") && <div className="flex flex-wrap gap-2"><Button asChild variant="outline" className="improve-link grow sm:grow-0"><a href={`#/mejorar/${deck.id}`}><WandSparkles size={18} strokeWidth={1.75} />Mejorar</a></Button></div>}
        {check.problems.length > 0 && <Notice><ul className="problems flex flex-col gap-1">{check.problems.slice(0, 5).map((p) => <li key={p}>{p}</li>)}{check.problems.length > 5 && <li>Y {check.problems.length - 5} avisos más.</li>}</ul></Notice>}
        {check.goal > 0 && !waiting && <p className="legal -mt-1 flex flex-wrap items-center gap-x-2 text-sm">
          {check.unknown > 0 ? <><CircleHelp size={16} strokeWidth={1.75} className="text-muted-foreground" />Sin comprobar: {plural(check.unknown, "carta no tiene", "cartas no tienen")} datos de legalidad.</>
            : check.problems.length > 0 ? null : complete ? <><CircleCheck size={16} strokeWidth={1.75} className="text-(--up)" />Legal en {formatLabel(deck.format)}</> : <><CircleCheck size={16} strokeWidth={1.75} className="text-muted-foreground" />Todas se pueden jugar en {formatLabel(deck.format)}</>}
          <span className="text-xs text-muted-foreground">Legalidad de Scryfall, {shortDate(checked)}</span></p>}
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_15rem] lg:gap-10">
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <Segmented className="deck-tabs" label="Qué cartas ver" value={tab} onValue={setTab} options={[{ id: "all", label: "Todas", count: num(s.total) }, { id: "missing", label: "Me faltan", count: num(missing) }, { id: "owned", label: "Tengo", count: num(s.owned) }]} />
              <FilterBar q={q} onQ={setQ} label="Buscar en el mazo" active={active} result={`Ver ${plural(total, "carta", "cartas")}`} onReset={() => { setColors([]); setType(""); }}>
                <div className="flex flex-col gap-2 text-sm text-muted-foreground">Ver las cartas como
                  <Segmented className="deck-view" label="Cómo ver el mazo" value={prefs.deckView} onValue={(deckView) => setPrefs({ deckView })} options={[{ id: "visual", label: "Imágenes" }, { id: "list", label: "Lista" }]} /></div>
                <ColorField value={colors} onValue={setColors} />
                <SelectField label="Tipo" value={type} onValue={setType} options={[{ code: "", label: "Todos" }, ...groups.map((g) => ({ code: g.name, label: `${g.name} (${num(g.rows.reduce((n, r) => n + r.quantity, 0))})` }))]} />
              </FilterBar>
            </div>
            {shown.length === 0 && <p className="text-sm text-muted-foreground">{tab === "missing" && !text && !active ? "No te falta ninguna carta." : "Ninguna carta del mazo coincide."}</p>}
            <DeckCards groups={shown} have={have} count={count} bad={check.bad} elsewhere={elsewhere} onOpen={setOpen} />
          </div>
          <aside aria-label="Curva de maná" className="mt-8 flex flex-col gap-4 lg:mt-0"><Curve title="Curva de maná" values={manaCurve(deck)} labels={["0", "1", "2", "3", "4", "5", "6+"]} /><p className="text-xs text-muted-foreground">«Te falta» cuenta la edición más barata de cada carta.</p></aside>
        </div>
      </>}
      {panel === "add" && <AddCardsPanel deck={deck} onClose={() => setPanel(null)} />}
      {panel === "options" && <DeckOptionsPanel deck={deck} onClose={() => setPanel(null)} />}
      {current && <DeckCardPanel deck={deck} row={current} warning={check.bad.get(current.id)} onClose={() => setOpen(null)} onDetail={() => { const c = current.card; window.history.back(); setTimeout(() => setDetail(c), 400); }} />}
      {detail && <CardPanel card={detail} list={[...new Map(shown.flatMap((g) => g.rows.map((r) => [r.card.id, { card: r.card }] as const))).values()]} onClose={() => setDetail(null)} />}
    </div>
  );
}
