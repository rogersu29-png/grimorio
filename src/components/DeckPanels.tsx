import { useEffect, useMemo, useState } from "react";
import { ChevronRight, ClipboardCopy, Copy, ExternalLink, Minus, Plus, Trash2, WandSparkles } from "lucide-react";
import { toast } from "sonner";
import { errorText, type Card, type Item } from "../lib/api";
import { BOARD_LABELS, boardsOf, cardKey, DECK_FORMATS, deckText, fetchPrintings, isBasic, matchCards, ownText, searchDeckCards, useDecks, type Board, type Deck, type DeckRow, type ListCard } from "../lib/decks";
import { copiesOf, displayName, eur, num, plural } from "../lib/cards";
import { parseList } from "../lib/decklist";
import { findHere, isPartial, isShort } from "../lib/find";
import { useStore } from "../lib/store";
import { typeLine } from "../lib/cardTypes";
import { CardImage } from "./CardList";
import { Button } from "./ui/button";
import { Notice, Rarity, RowsSkeleton } from "./ui/display";
import { ManaCost } from "./Mana";
import { Field, Input, SearchInput, Segmented, SelectField, SwitchField } from "./ui/fields";
import { Panel } from "./ui/panel";

export function Stepper({ n, name, onStep }: { n: number; name: string; onStep: (d: number) => void }) {
  return (
    <span className="flex shrink-0 items-center gap-1">
      {n > 0 && <><Button variant="secondary" size="icon" aria-label={`Quitar una copia de ${name}`} onClick={() => onStep(-1)}><Minus size={18} strokeWidth={1.75} /></Button><b className="qty min-w-7 text-center font-semibold">{num(n)}</b></>}
      <Button variant="secondary" size="icon" aria-label={`Añadir una copia de ${name}`} onClick={() => onStep(1)}><Plus size={18} strokeWidth={1.75} /></Button>
    </span>
  );
}

/** Desde la ficha de una carta: cuántas lleva cada mazo. No toca la colección. */
export function DeckPicker({ card }: { card: Card }) {
  const { decks, changeCard } = useDecks();
  const name = displayName(card, useStore().prefs.language);
  if (!decks?.length) return <p className="text-sm text-muted-foreground">Aún no tienes mazos. <a className="text-foreground underline underline-offset-4" href="#/mazos">Crear uno</a></p>;
  return (
    <div className="deck-picker rounded-lg border px-4">
      <ul>{decks.map((d) => {
        const n = d.cards.reduce((a, r) => a + (r.board !== "commander" && cardKey(r.card) === cardKey(card) ? r.quantity : 0), 0);
        const row = d.cards.find((r) => r.board === "main" && cardKey(r.card) === cardKey(card));
        return <li key={d.id} className="flex min-h-14 items-center gap-3 border-b py-1.5 last:border-0"><span className="min-w-0 flex-1 truncate text-sm font-medium">{d.name}</span><Stepper n={n} name={`${name} en ${d.name}`} onStep={(k) => changeCard(d.id, row?.card ?? card, k < 0 && !row ? "side" : "main", k)} /></li>;
      })}</ul>
      <p className="border-t py-3 text-xs text-muted-foreground">Añadirla a un mazo no cambia tu colección.</p>
    </div>
  );
}

export function NewDeckPanel({ onClose }: { onClose: () => void }) {
  const { create } = useDecks();
  const { items } = useStore();
  const [name, setName] = useState("");
  const [format, setFormat] = useState("");
  const [text, setText] = useState("");
  const [exact, setExact] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Líneas de la lista que no son ninguna carta. Al tocar el texto se vuelve a mirar. */
  const [lost, setLost] = useState<{ text: string; lines: string[]; found: number } | null>(null);
  const list = useMemo(() => parseList(text), [text]);
  const kind = format || (list.commander ? "commander" : "libre"), title = name.trim() || list.name;
  const missing = lost?.text === text ? lost : null;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      let cards: ListCard[] | undefined;
      if (list.lines.length) {
        const found = await matchCards(list.lines), bad = list.lines.filter((_, i) => !found.has(i)).map((l) => l.text);
        if (bad.length && !missing) { setLost({ text, lines: bad, found: found.size }); return; }
        const mine = byCard(items), join = new Map<string, ListCard>();
        list.lines.forEach((l, i) => {
          const hit = found.get(i);
          if (!hit) return;
          const board = l.board === "commander" && kind !== "commander" ? "main" : l.board, pinned = exact && hit.exact;
          // Si la lista no dice edición, se enseña la que ya tienes. Dos líneas de la misma carta son una.
          const card = l.set && hit.card.set_code === l.set.toLowerCase() ? hit.card : mine.find((c) => cardKey(c) === cardKey(hit.card)) ?? hit.card;
          const key = `${board} ${pinned ? card.id : cardKey(card)}`, old = join.get(key);
          if (old) old.quantity = Math.min(999, old.quantity + l.quantity); else join.set(key, { card: card.id, board, quantity: l.quantity, pinned });
        });
        cards = [...join.values()];
      }
      const id = await create(title, kind, cards);
      if (id) window.location.hash = `#/mazos/${id}`;
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const count = list.lines.reduce((n, l) => n + l.quantity, 0);
  const blocked = busy || !title || missing?.found === 0;
  return (
    <Panel title="Nuevo mazo" onClose={onClose} footer={<Button className="flex-1" type="submit" form="nuevo-mazo" disabled={blocked}>{busy ? "Un momento…" : missing && missing.found > 0 ? "Crear sin ellas" : "Crear mazo"}</Button>}>
      <form id="nuevo-mazo" className="flex flex-col gap-6" onSubmit={(e) => { e.preventDefault(); if (!blocked) void save(); }}>
        <a href="#/crear" className="forge-link flex min-h-20 items-center gap-4 rounded-xl border bg-card px-4 py-3 transition-colors hover:border-input active:bg-muted">
          <span className="grid size-12 shrink-0 place-items-center rounded-md bg-muted text-primary"><WandSparkles size={20} strokeWidth={1.75} aria-hidden="true" /></span>
          <span className="min-w-0 flex-1"><strong className="block font-medium">Que me lo haga Grimorio</strong><span className="block text-sm text-muted-foreground">Un Commander de cien cartas, con las tuyas o con lo que quieras gastar.</span></span>
          <ChevronRight size={20} strokeWidth={1.75} className="shrink-0 text-muted-foreground" aria-hidden="true" /></a>
        <Field label="Nombre"><Input className="text-foreground" autoFocus maxLength={80} value={name} placeholder={list.name || undefined} onChange={(e) => setName(e.target.value)} /></Field>
        <SelectField label="Formato" value={kind} options={DECK_FORMATS} onValue={setFormat} />
        <div className="flex flex-col gap-2">
          <Field label="Pegar una lista (opcional)"><textarea className="deck-list min-h-40 w-full rounded-lg border border-input bg-card px-3 py-2 text-base text-foreground placeholder:text-muted-foreground" rows={6} maxLength={20000} spellCheck={false} value={text} placeholder={"4 Lightning Bolt\n2 Sol Ring\n…"} onChange={(e) => setText(e.target.value)} /></Field>
          <p className="text-xs text-muted-foreground">{list.lines.length ? `${plural(count, "carta", "cartas")} en ${plural(list.lines.length, "línea", "líneas")}.` : "Una carta por línea, en inglés o en español. Sirve la lista copiada de otra app."}</p>
          {list.editions && <div><SwitchField label="Usar justo esas ediciones" checked={exact} onChecked={setExact} /><p className="text-xs text-muted-foreground">Si no, vale cualquier edición de cada carta.</p></div>}
        </div>
        {error && <Notice>{error}</Notice>}
        {missing && <Notice><div className="lost flex flex-col gap-2"><p>{missing.found === 0 ? "No encuentro ninguna de estas cartas. Revisa los nombres." : `No encuentro ${plural(missing.lines.length, "línea", "líneas")}. Corrígelas en la lista o crea el mazo sin ellas.`}</p>
          <ul className="list-disc pl-5 text-sm">{missing.lines.slice(0, 12).map((l, i) => <li key={i} className="break-words">{l}</li>)}{missing.lines.length > 12 && <li>Y {missing.lines.length - 12} más.</li>}</ul></div></Notice>}
      </form>
    </Panel>
  );
}

const memory = { mine: false };
/** Una fila por carta, no por edición. */
function byCard(items: Item[]): Card[] {
  const m = new Map<string, Item>();
  for (const i of items) { const k = cardKey(i.card), old = m.get(k); if (!old || i.created_at > old.created_at) m.set(k, i); }
  return [...m.values()].sort((a, b) => b.created_at.localeCompare(a.created_at)).map((i) => i.card);
}

export function AddCardsPanel({ deck, onClose }: { deck: Deck; onClose: () => void }) {
  const { items, prefs } = useStore();
  const { changeCard, holds, owned } = useDecks();
  const boards = boardsOf(deck.format);
  const [board, setBoard] = useState<Board>(deck.format === "commander" && !deck.cards.some((r) => r.board === "commander") ? "commander" : "main");
  const [q, setQ] = useState("");
  const [mine, setMine] = useState(memory.mine);
  const [found, setFound] = useState<{ q: string; cards: Card[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const text = q.trim();

  useEffect(() => {
    setError(null);
    if (mine || !text) { setFound(null); return; }
    let live = true;
    const stop = new AbortController();
    const t = setTimeout(() => {
      searchDeckCards(text, stop.signal).then((c) => live && setFound({ q: text, cards: c })).catch((e) => live && setError(errorText(e)));
    }, 300);
    return () => { live = false; stop.abort(); clearTimeout(t); };
  }, [text, mine]);

  const own = useMemo(() => byCard(items), [items]);
  const few = isShort(text);
  // Mientras llega la búsqueda nueva solo quedan las de antes que siguen valiendo: así no se añade otra carta sin querer.
  const cards = useMemo(() => {
    if (mine) return text ? findHere(own, text) : own;
    if (!text) return null;
    const fresh = found?.q === text, list = fresh ? found!.cards : findHere(found?.cards ?? [], text);
    if (fresh && !few) return list;
    // Las tuyas salen al momento, también sin conexión.
    const has = new Set(list.map(cardKey)), all = [...findHere(own, text).filter((c) => !has.has(cardKey(c))), ...list];
    return fresh || all.length ? all : null;
  }, [mine, text, few, own, found]);
  const count = (k: string) => deck.cards.reduce((n, r) => n + (r.board === board && cardKey(r.card) === k ? r.quantity : 0), 0);
  // Se añade la edición que ya tienes, si hay alguna.
  const pick = (c: Card) => own.find((x) => cardKey(x) === cardKey(c)) ?? c;

  return (
    <Panel title="Añadir cartas" description={deck.name} onClose={onClose} footer={<Button className="flex-1" onClick={() => window.history.back()}>Listo</Button>}>
      <div className="flex min-h-[50dvh] flex-col gap-4">
        <Segmented label="Dónde van" value={board} onValue={setBoard} options={boards.map((id) => ({ id, label: BOARD_LABELS[id] }))} />
        <div className="flex"><SearchInput autoFocus={window.matchMedia("(hover: hover)").matches} label="Nombre de la carta" value={q} onValue={setQ} /></div>
        <SwitchField label="Solo las que tengo" checked={mine} onChecked={(v) => { memory.mine = v; setMine(v); }} />
        {error && <Notice>{error}</Notice>}
        {!cards && !error && (!text ? <p className="text-sm text-muted-foreground">Escribe su nombre en español o en inglés.</p> : <RowsSkeleton rows={4} />)}
        {!mine && text && cards && isPartial(text, cards) && <p className="few text-sm text-muted-foreground">Las más jugadas que empiezan por «{text}». Escribe más para verlas todas.</p>}
        {cards?.length === 0 && <p className="text-sm text-muted-foreground">{mine && items.length === 0 ? "Tu colección está vacía. Quita el filtro para buscar entre todas las cartas." : "No hay ninguna carta con ese nombre."}</p>}
        <ul>{cards?.slice(0, 60).map((c) => {
          const k = cardKey(c), name = displayName(c, prefs.language), n = owned.get(k) ?? 0;
          return (
            <li key={k} className="add-row flex items-center gap-3 border-b py-2 last:border-0">
              <span className="w-11 shrink-0"><CardImage card={pick(c)} lang={prefs.language} size="small" /></span>
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{name}</span><span className="block text-sm text-muted-foreground">{prefs.basics && isBasic(c) ? "Se da por hecha" : <>{ownText(n, holds.get(k), deck.id)}{n === 0 && c.eur_min !== null && `, ${eur(c.eur_min)}`}</>}</span></span>
              <Stepper n={count(k)} name={name} onStep={(d) => changeCard(deck.id, pick(c), board, d)} />
            </li>
          );
        })}</ul>
      </div>
    </Panel>
  );
}

export function DeckCardPanel({ deck, row, warning, onClose, onDetail }: { deck: Deck; row: DeckRow; warning?: string; onClose: () => void; onDetail: () => void }) {
  const { byCard: copies, prefs, setMap } = useStore();
  const { changeCard, editCard, holds, owned, status } = useDecks();
  const [prints, setPrints] = useState<Card[] | null>(null);
  const key = cardKey(row.card), name = displayName(row.card, prefs.language);
  const mine = owned.get(key) ?? 0, same = copiesOf(copies.get(row.card.id));
  const lack = row.quantity - (status.get(deck.id)?.have.get(row.id) ?? 0);
  useEffect(() => {
    let live = true;
    fetchPrintings(key).then((p) => live && setPrints(p)).catch(() => undefined);
    return () => { live = false; };
  }, [key]);
  const editions = useMemo(() => {
    const date = (c: Card) => setMap.get(c.set_code)?.released_at ?? "";
    const list = (prints ?? [row.card]).filter((c) => setMap.has(c.set_code)).sort((a, b) => date(b).localeCompare(date(a)) || a.sort_key.localeCompare(b.sort_key));
    return [{ code: "", label: "Vale cualquiera" }, ...list.map((c) => ({ code: c.id, label: `${setMap.get(c.set_code)!.name} ${c.collector_number}, ${eur(c.eur_min)}` }))];
  }, [prints, row.card, setMap]);
  const boards = [...new Set([...boardsOf(deck.format), row.board])];
  const saved = !row.id.startsWith("nueva-");
  const market = row.card.cardmarket_id ? `https://www.cardmarket.com/es/Magic/Products?idProduct=${row.card.cardmarket_id}` : `https://www.cardmarket.com/es/Magic/Products/Search?searchString=${encodeURIComponent(row.card.name)}`;

  return (
    <Panel title={name} description={deck.name} onClose={onClose} footer={<Button className="flex-1" onClick={() => window.history.back()}>Listo</Button>}>
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-4">
          <CardImage card={row.card} lang={prefs.language} />
          <div className="flex min-w-0 flex-col gap-3 text-sm">
            <Rarity rarity={row.card.rarity} />
            <ManaCost cost={row.card.mana_cost} />
            <p className="text-muted-foreground">{typeLine(row.card.type_line, prefs.language)}</p>
            {warning && <p className="font-medium text-(--down)">{warning}</p>}
          </div>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="min-w-0"><span className="block font-medium">Copias en el mazo</span>
            <span className="block text-sm text-muted-foreground">{prefs.basics && isBasic(row.card) ? "Tierra básica, se da por hecha" : <>{ownText(mine, holds.get(key), deck.id)}{mine > 0 && `. De esta edición, ${num(same)}`}</>}{lack > 0 && `. ${lack === 1 ? "Falta 1" : `Faltan ${lack}`}${row.low !== null ? `, ${eur(lack * row.low)}` : ""}`}</span></span>
          <Stepper n={row.quantity} name={name} onStep={(d) => changeCard(deck.id, row.card, row.board, d)} />
        </div>
        <SelectField label="Dónde va" value={row.board} options={boards.map((b) => ({ code: b, label: BOARD_LABELS[b] }))} onValue={(b) => { if (saved) void editCard(deck.id, row.id, { board: b as Board }); }} />
        <SelectField label="Edición" value={row.pinned ? row.card.id : ""} options={editions} onValue={(id) => { if (saved) void editCard(deck.id, row.id, id ? { card: id, pinned: true } : { pinned: false }); }} />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={onDetail}>Ver la ficha</Button>
          {lack > 0 && <Button asChild variant="outline"><a href={market} target="_blank" rel="noreferrer">Ver en Cardmarket<ExternalLink size={16} strokeWidth={1.75} /></a></Button>}
          <Button variant="destructive" onClick={() => changeCard(deck.id, row.card, row.board, -row.quantity)}><Trash2 size={18} strokeWidth={1.75} />Quitar del mazo</Button>
        </div>
      </div>
    </Panel>
  );
}

async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    toast.error("El navegador no ha dejado copiar.");
  }
}

export function DeckOptionsPanel({ deck, onClose }: { deck: Deck; onClose: () => void }) {
  const { duplicate, remove, status, update } = useDecks();
  const [name, setName] = useState(deck.name);
  const [about, setAbout] = useState(deck.description);
  const [format, setFormat] = useState(deck.format);
  const [built, setBuilt] = useState(deck.built_at !== null);
  const [sure, setSure] = useState(false);
  const have = status.get(deck.id)?.have;
  const missing = deckText(deck.cards, (r) => r.quantity - (have?.get(r.id) ?? 0));
  const save = () => {
    const patch: Parameters<typeof update>[1] = {};
    if (name.trim() && name.trim() !== deck.name) patch.name = name.trim();
    if (about.trim() !== deck.description) patch.description = about.trim();
    if (format !== deck.format) patch.format = format;
    if (built !== (deck.built_at !== null)) patch.built_at = built ? new Date().toISOString() : null;
    if (Object.keys(patch).length) void update(deck.id, patch);
    window.history.back();
  };
  return (
    <Panel title="Opciones del mazo" onClose={onClose} footer={<Button className="flex-1" disabled={!name.trim()} onClick={save}>Guardar</Button>}>
      <div className="flex flex-col gap-6">
        <Field label="Nombre"><Input className="text-foreground" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Descripción (opcional)"><textarea className="min-h-20 w-full rounded-lg border border-input bg-card px-3 py-2 text-base text-foreground" rows={3} maxLength={500} value={about} onChange={(e) => setAbout(e.target.value)} /></Field>
        <SelectField label="Formato" value={format} options={DECK_FORMATS} onValue={setFormat} />
        <div><SwitchField label="Lo tengo montado" checked={built} onChecked={setBuilt} /><p className="text-sm text-muted-foreground">Si lo activas, sus copias quedan reservadas y no cuentan para los demás mazos.</p></div>
        <div className="flex flex-col gap-2">
          <Button variant="outline" onClick={() => void duplicate(deck.id).then((id) => { if (id) window.location.hash = `#/mazos/${id}`; })}><Copy size={18} strokeWidth={1.75} />Duplicar mazo</Button>
          <Button variant="outline" disabled={deck.cards.length === 0} onClick={() => void copy(deckText(deck.cards), "Lista copiada")}><ClipboardCopy size={18} strokeWidth={1.75} />Copiar la lista</Button>
          <Button variant="outline" disabled={!missing} onClick={() => void copy(missing, "Lista de lo que falta copiada")}><ClipboardCopy size={18} strokeWidth={1.75} />Copiar lo que falta</Button>
        </div>
        <div className="border-t pt-4">
          {sure ? <div className="flex flex-wrap items-center gap-2"><span className="w-full text-sm text-muted-foreground">Se borra el mazo. Las cartas siguen en tu colección. No se puede deshacer.</span>
              <Button variant="destructive" onClick={() => void remove(deck.id).then((ok) => { if (ok) window.location.hash = "#/mazos"; })}>Sí, borrar</Button><Button variant="ghost" onClick={() => setSure(false)}>Cancelar</Button></div>
            : <Button variant="destructive" onClick={() => setSure(true)}><Trash2 size={18} strokeWidth={1.75} />Borrar mazo</Button>}
        </div>
      </div>
    </Panel>
  );
}
