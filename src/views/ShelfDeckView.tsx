import { useEffect, useMemo, useState } from "react";
import { ExternalLink, FolderPlus, SearchX } from "lucide-react";
import { errorText, type Card } from "../lib/api";
import { eur, num, plural, shortDate } from "../lib/cards";
import { allocate, cardKey, groupRows, isBasic, manaCurve, useDecks, type DeckRow, type ListCard } from "../lib/decks";
import { asDeck, eventFormat, eventName, fetchShelfDeck, leadArt, placeText, seenDeck, signature, typeLabel, type ShelfFull } from "../lib/shelf";
import { useStore } from "../lib/store";
import { CardPanel } from "../components/CardPanel";
import { Curve } from "../components/Curve";
import { DeckBox } from "../components/DeckBox";
import { DeckCards } from "../components/DeckCards";
import { Metrics } from "../components/Metrics";
import { SetSymbol, setHref } from "../components/SetRow";
import { Button } from "../components/ui/button";
import { Empty, Notice, RowsSkeleton } from "../components/ui/display";
import { Segmented } from "../components/ui/fields";
import { BackLink } from "./ForgeView";

/** Un mazo del catálogo: qué lleva, qué se tiene y cuánto falta. No cambia: para tocarlo, se guarda entre los propios. */
export function ShelfDeckView({ id }: { id: number }) {
  const [got, setGot] = useState<{ deck: ShelfFull | null } | null>(() => { const deck = seenDeck(id); return deck && { deck }; }), [error, setError] = useState<string | null>(null), [turn, setTurn] = useState(0);
  useEffect(() => {
    let live = true;
    setError(null);
    fetchShelfDeck(id).then((deck) => live && setGot({ deck })).catch((e) => live && setError(errorText(e)));
    return () => { live = false; };
  }, [id, turn]);
  if (got?.deck) return <Content full={got.deck} />;
  if (error) return <div className="flex flex-col gap-4"><BackLink href="#/mazos/preconstruidos">Mazos</BackLink><Notice>{error}<Button variant="outline" onClick={() => setTurn(turn + 1)}>Reintentar</Button></Notice></div>;
  if (!got) return <RowsSkeleton />;
  return <Empty icon={<SearchX size={32} strokeWidth={1.5} />} title="Ese mazo ya no está" text="Los de torneos menores se quitan pasados unos meses."><Button asChild><a href="#/mazos/torneos">Ver los de torneo</a></Button></Empty>;
}

function Content({ full }: { full: ShelfFull }) {
  const { items, prefs, setMap } = useStore(), { create, decks } = useDecks(), lang = prefs.language;
  const [tab, setTab] = useState<"all" | "missing" | "owned">("all"), [open, setOpen] = useState<Card | null>(null), [saving, setSaving] = useState(false);
  const e = full.event, title = full.name ?? signature({ lead: full.lead ? { name: full.lead, es: full.lead_es } : null, mate: full.mate ? { name: full.mate, es: full.mate_es } : null }, lang);
  const deck = useMemo(() => asDeck(full, title), [full, title]), set = full.set_code ? setMap.get(full.set_code) : undefined;
  // Las copias de los mazos montados están ocupadas, igual que para los mazos propios.
  const s = useMemo(() => allocate([...(decks ?? []).filter((d) => d.built_at), deck], items, prefs.basics).status.get(deck.id)!, [decks, deck, items, prefs.basics]);
  const have = (r: DeckRow) => s.have.get(r.id) ?? 0, missing = s.total - s.owned, count = (r: DeckRow) => (tab === "missing" ? r.quantity - have(r) : tab === "owned" ? have(r) : r.quantity);
  const groups = groupRows(deck.cards.filter((r) => tab === "all" || count(r) > 0));
  const colors = useMemo(() => { const chiefs = deck.cards.filter((r) => r.board === "commander"); return ["W", "U", "B", "R", "G"].filter((c) => (chiefs.length ? chiefs.some((r) => r.identity.includes(c)) : deck.cards.some((r) => r.board === "main" && !/\bLand\b/.test((r.card.type_line ?? "").split(" // ")[0]) && r.card.colors.includes(c)))); }, [deck]);
  // El mismo precio que en la lista: la edición más barata de cada carta y sin básicas.
  const whole = deck.cards.reduce((n, r) => n + (isBasic(r.card) ? 0 : r.quantity * (r.low ?? 0)), 0);
  const side = deck.cards.reduce((n, r) => n + (r.board === "side" ? r.quantity : 0), 0), lead = deck.cards.find((r) => r.card.id === full.lead_id)?.card;
  const from = e ? "torneos" : "preconstruidos", site = full.url && /mtgo\.com/.test(full.url) ? "Magic Online" : full.url && /melee\.gg/.test(full.url) ? "Melee" : full.url && /getpaird/.test(full.url) ? "GetPaird" : null;
  const where = e ? `${placeText(full.place!)} en ${eventName(e.name)}, ${shortDate(e.held)}${full.player ? `. Lo llevó ${full.player}` : ""}` : `${typeLabel(full.type ?? "")}${set ? `, ${set.name}` : ""}${full.released ? `, ${shortDate(full.released)}` : ""}`;

  const keep = async () => {
    setSaving(true);
    // Si se tiene la carta en otra edición, se apunta esa.
    const mine = new Map(items.map((i) => [cardKey(i.card), i.card_id]));
    const id = await create(title.slice(0, 80), deck.format, deck.cards.map((r): ListCard => ({ card: mine.get(cardKey(r.card)) ?? r.card.id, board: r.board, quantity: r.quantity, pinned: false })), { plan: "want", about: `${where}.` });
    setSaving(false);
    if (id) window.location.hash = `#/mazos/${id}`;
  };
  return (
    <div className="shelf-full flex flex-col gap-4 sm:gap-6">
      <BackLink href={`#/mazos/${from}`} className="-mb-2">{e ? "Torneos" : "Preconstruidos"}</BackLink>
      <header className="flex items-center gap-4">
        <DeckBox art={leadArt(full.lead_id)} artist={lead?.artist} colors={colors} className="w-24 shrink-0 md:w-36" stamp={e ? <b className="deck-box-place" aria-hidden="true">{placeText(full.place!)}</b> : set?.icon_svg_uri ? <SetSymbol set={set} size={14} /> : undefined} />
        <div className="flex min-w-0 flex-1 flex-col gap-2"><h1 className="text-2xl leading-7 break-words sm:text-3xl sm:leading-8 md:text-5xl md:leading-13">{title}</h1>
          {e ? <p className="text-sm text-muted-foreground">{placeText(full.place!)} de {num(e.players)}, {eventFormat(e.format)}</p> : <p className="text-sm text-muted-foreground">{typeLabel(full.type ?? "")}{full.released && `, ${shortDate(full.released)}`}</p>}</div>
      </header>
      {e ? <p className="max-w-prose text-sm"><span className="font-medium">{eventName(e.name)}</span><span className="block text-muted-foreground">{shortDate(e.held)}{full.player && `. Lo llevó ${full.player}`}</span></p>
        : set && <p className="text-sm"><a href={setHref(set.code)} className="inline-flex min-h-9 items-center gap-2 rounded-sm underline underline-offset-4 hover:no-underline"><SetSymbol set={set} size={18} />{set.name}</a></p>}
      <Metrics items={[
        { label: "Cartas", value: num(s.total - side), note: side ? `Y ${num(side)} de banquillo` : deck.format === "commander" ? "Con su comandante" : plural(new Set(deck.cards.map((r) => cardKey(r.card))).size, "distinta", "distintas") },
        { label: "Las tienes", value: `${num(s.owned)} de ${num(s.total)}`, note: missing === 0 ? "Todas" : missing === 1 ? "Falta 1" : `Faltan ${num(missing)}` },
        { label: "Te falta", value: eur(s.cost), note: s.unpriced > 0 ? `${num(s.unpriced)} sin precio` : `Entero, ${eur(whole)}` }
      ]} />
      <div className="flex flex-wrap gap-2"><Button className="grow sm:grow-0" disabled={saving} onClick={() => void keep()}><FolderPlus size={18} strokeWidth={1.75} />{saving ? "Guardando…" : "Guardar en mis mazos"}</Button>
        {site && <Button asChild variant="outline" className="grow sm:grow-0"><a href={full.url!} target="_blank" rel="noreferrer">Ver en {site}<ExternalLink size={16} strokeWidth={1.75} /></a></Button>}</div>
      {full.lost > 0 && <Notice>{full.lost === 1 ? "Falta una carta de la lista: no está en la base de cartas." : `Faltan ${num(full.lost)} cartas de la lista: no están en la base de cartas.`}</Notice>}
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_15rem] lg:gap-10">
        <div className="flex flex-col gap-6">
          <Segmented className="deck-tabs" label="Qué cartas ver" value={tab} onValue={setTab} options={[{ id: "all", label: "Todas", count: num(s.total) }, { id: "missing", label: "Me faltan", count: num(missing) }, { id: "owned", label: "Tengo", count: num(s.owned) }]} />
          {groups.length === 0 && <p className="text-sm text-muted-foreground">{tab === "missing" ? "No te falta ninguna carta." : "Todavía no tienes ninguna."}</p>}
          <DeckCards groups={groups} have={have} count={count} onOpen={(r) => setOpen(r.card)} />
        </div>
        <aside aria-label="Curva de maná" className="mt-8 flex flex-col gap-4 lg:mt-0"><Curve title="Curva de maná" values={manaCurve(deck)} labels={["0", "1", "2", "3", "4", "5", "6+"]} /><p className="text-xs text-muted-foreground">«Te falta» cuenta la edición más barata de cada carta.</p></aside>
      </div>
      {open && <CardPanel card={open} list={[...new Map(groups.flatMap((g) => g.rows.map((r) => [r.card.id, { card: r.card }] as const))).values()]} onClose={() => setOpen(null)} />}
    </div>
  );
}
