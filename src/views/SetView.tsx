import { useEffect, useMemo, useState } from "react";
import { CheckCheck, ChevronLeft, SearchX } from "lucide-react";
import { errorText, fetchSetCards, type Card, type MtgSet } from "../lib/api";
import { useStore } from "../lib/store";
import { copiesOf, coverUrl, defaults, eur, matchesPicks, normalize, num, percent, plural, totalVariation } from "../lib/cards";
import { FilterBar, PickBar, VersionField, ViewField } from "../components/FilterBar";
import { cn } from "../lib/cn";
import { Metrics } from "../components/Metrics";
import { Change } from "../components/Change";
import { CopiesToggle, SingleList } from "../components/Copies";
import { CardList } from "../components/CardList";
import { CardPanel } from "../components/CardPanel";
import { SetSymbol, useSetCount } from "../components/SetRow";
import { Button } from "../components/ui/button";
import { CardsSkeleton, Empty, Notice, Progress } from "../components/ui/display";
import { Segmented, SelectField } from "../components/ui/fields";

type Tab = "all" | "missing" | "owned" | "dup";
const NOTHING: Record<Tab, [string, string]> = {
  all: ["Ninguna carta coincide", "Prueba con otro nombre o quita los filtros."],
  missing: ["No te falta ninguna", "Tienes todas las cartas de esta expansión."],
  owned: ["Aún no tienes ninguna", "En «Todas», pulsa + en cada carta que tengas."],
  dup: ["No tienes repetidas", "Cuando tengas más de una copia de una carta, aparecerá aquí."]
};

export function SetView({ code, back }: { code: string; back: string }) {
  const { setMap } = useStore();
  const set = setMap.get(code);
  return set ? <SetContent set={set} back={back} /> : <Empty icon={<SearchX size={32} strokeWidth={1.5} />} title="No encuentro esa expansión" text="Puede que el enlace esté mal escrito."><Button asChild><a href="#/expansiones">Ver expansiones</a></Button></Empty>;
}

function SetContent({ set, back }: { set: MtgSet; back: string }) {
  const { items, byCard, progress, prefs, refs, change } = useStore();
  const mine = progress.get(set.code);
  const moved = useMemo(() => totalVariation(items.filter((i) => i.card.set_code === set.code), refs), [items, refs, set.code]);
  const [cards, setCards] = useState<Card[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("all");
  const [q, setQ] = useState("");
  const [colors, setColors] = useState<string[]>([]);
  const [rarities, setRarities] = useState<string[]>([]);
  const [sort, setSort] = useState("number");
  const [open, setOpen] = useState<Card | null>(null);
  const known = useSetCount(set);
  const [marking, setMarking] = useState(false);
  // Lo que acabas de marcar se ve al momento, sin esperar a que se guarde.
  const [marked, setMarked] = useState<Map<string, number>>(new Map());
  const cover = coverUrl(set);

  useEffect(() => {
    let live = true;
    fetchSetCards(set.code).then((c) => live && setCards(c)).catch((e) => live && setError(errorText(e)));
    return () => { live = false; };
  }, [set.code]);

  const copies = (id: string) => marked.get(id) ?? copiesOf(byCard.get(id));
  const mark = (card: Card) => {
    const n = copies(card.id), mine = byCard.get(card.id) ?? [], one = mine[0];
    // Quitar de un toque solo si es una copia suelta: con varias, o con coste, sitio o notas, se decide en la ficha.
    if (n > 1 || (n === 1 && one && (one.purchase_price !== null || one.location || one.notes))) { setOpen(card); return; }
    const d = defaults(card, prefs.language), next = n ? 0 : 1;
    setMarked((m) => new Map(m).set(card.id, next));
    void (n && one ? change(card, -1, one.finish, one.language, one.condition) : change(card, n ? -1 : 1, d.finish, d.language))
      .then(() => setMarked((m) => { if (m.get(card.id) !== next) return m; const c = new Map(m); c.delete(card.id); return c; }));
  };
  const scope = useMemo(() => (cards ?? []).filter((c) => !prefs.baseOnly || c.is_base), [cards, prefs.baseOnly]);
  const counts = useMemo(() => {
    let own = 0, dup = 0, spare = 0, cost = 0, unpriced = 0;
    for (const c of scope) {
      const n = copies(c.id);
      if (n > 0) own++;
      else if (c.eur_min === null) unpriced++;
      else cost += c.eur_min;
      if (n > 1) { dup++; spare += n - 1; }
    }
    return { own, dup, spare, cost, unpriced };
  }, [scope, byCard, marked]);

  const shown = useMemo(() => {
    const text = normalize(q);
    const list = scope.filter((c) => {
      const n = copies(c.id);
      if (tab === "owned" && n === 0) return false;
      if (tab === "missing" && n > 0) return false;
      if (tab === "dup" && n < 2) return false;
      if (!matchesPicks(c, colors, rarities)) return false;
      return !text || normalize(`${c.name} ${c.name_es ?? ""}`).includes(text) || c.collector_number === text;
    });
    if (sort === "price") list.sort((a, b) => (b.eur_min ?? -1) - (a.eur_min ?? -1));
    if (sort === "cheap") list.sort((a, b) => (a.eur_min ?? 1e9) - (b.eur_min ?? 1e9));
    return list;
  }, [scope, byCard, marked, tab, q, colors, rarities, sort]);

  const owned = cards ? counts.own : known.owned, total = cards ? scope.length : known.total;
  const missing = scope.length - counts.own;
  const filtered = !!q || colors.length > 0 || rarities.length > 0;
  const [emptyTitle, emptyText] = NOTHING[filtered ? "all" : tab];
  const n = (v: number) => (cards ? num(v) : "…");

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <header className="flex flex-col gap-4 sm:gap-6">
        <a href={back} className="-ml-2 inline-flex h-11 items-center gap-1 self-start rounded-md px-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground active:bg-muted">
          <ChevronLeft size={20} strokeWidth={1.75} />{back.includes("coleccion") ? "Colección" : "Expansiones"}
        </a>
        <div className="flex items-center gap-4">
          <span className="grid h-20 w-28 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted md:h-32 md:w-48">
            {cover ? <img src={cover} alt="" className="size-full object-cover" title={set.cover_artist ? `Ilustración de ${set.cover_artist}` : undefined} /> : <SetSymbol set={set} size={40} />}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <h1 className="text-3xl leading-8 md:text-5xl md:leading-13">{set.name}</h1>
            <Progress pct={total ? (owned / total) * 100 : 0} label={`Tienes ${num(owned)} de ${num(total)}`} className="h-2" />
          </div>
        </div>
        <Metrics items={[
          { label: "Progreso", value: percent(owned, total), note: `${num(owned)} de ${num(total)}` },
          { label: "Valor estimado", value: eur(mine?.value ?? 0), note: moved ? <Change v={moved} /> : plural(mine?.copies ?? 0, "copia", "copias") },
          { label: "Completarla", value: cards ? eur(counts.cost) : "…", note: counts.unpriced > 0 ? `${num(counts.unpriced)} sin precio` : plural(missing, "carta", "cartas") }
        ]} />
      </header>

      <Segmented className="set-tabs" label="Qué cartas ver" value={tab} onValue={setTab} options={[
        { id: "all", label: "Todas", count: n(scope.length) }, { id: "missing", label: "Me faltan", count: n(missing) },
        { id: "owned", label: "Tengo", count: n(counts.own) }, { id: "dup", label: "Repetidas", count: n(counts.dup) }]} />
      <FilterBar q={q} onQ={setQ} label="Nombre o número" active={colors.length + rarities.length + Number(sort !== "number")} result={`Ver ${plural(shown.length, "carta", "cartas")}`} onReset={() => { setColors([]); setRarities([]); setSort("number"); }}
        extra={<Button variant="outline" className={cn("bg-card px-3 sm:px-4", marking && "border-primary text-primary")} aria-pressed={marking} aria-label="Marcar tengo o no tengo" onClick={() => setMarking(!marking)}><CheckCheck size={18} strokeWidth={1.75} /><span className="hidden sm:inline">Marcar</span></Button>}>
        <SelectField label="Ordenar por" value={sort} onValue={setSort} options={[{ code: "number", label: "Número" }, { code: "price", label: "Más caras" }, { code: "cheap", label: "Más baratas" }]} />
        <VersionField /><ViewField />
      </FilterBar>
      <PickBar colors={colors} rarities={rarities} onColors={setColors} onRarities={setRarities} />

      {marking && <p className="text-sm text-muted-foreground" role="status">Toca cada carta para marcarla como «tengo» o «no tengo». Cuando acabes, pulsa otra vez el botón.</p>}
      {error && <Notice>{error}</Notice>}
      {!cards && !error && <CardsSkeleton />}
      {cards?.length === 0 && <Empty icon={<SetSymbol set={set} size={32} />} title="Todavía no hay cartas" text={set.cards_synced_at ? "Aún no se ha publicado ninguna carta de esta expansión." : "Se están descargando. Vuelve en un rato."} />}
      {cards && cards.length > 0 && shown.length === 0 && <Empty icon={<SearchX size={32} strokeWidth={1.5} />} title={emptyTitle} text={emptyText}>{filtered && <Button variant="outline" onClick={() => { setQ(""); setColors([]); setRarities([]); }}>Quitar filtros</Button>}</Empty>}
      {tab === "dup" && counts.dup > 0 && <p className="text-sm text-muted-foreground">{plural(counts.spare, "copia", "copias")} de sobra.</p>}
      {tab === "dup" && counts.dup > 0 && <CopiesToggle />}
      {tab === "dup" && prefs.copies === "single" ? <SingleList items={shown.flatMap((c) => byCard.get(c.id) ?? [])} onOpen={setOpen} /> : <CardList key={`${tab}${colors}${rarities}${sort}${prefs.baseOnly}`} cards={shown} copies={copies} onOpen={setOpen} lit={tab === "missing"} mark={marking ? mark : undefined} />}
      {open && <CardPanel card={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
