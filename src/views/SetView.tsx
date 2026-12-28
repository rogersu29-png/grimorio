import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, SearchX } from "lucide-react";
import { errorText, fetchSetCards, type Card, type MtgSet } from "../lib/api";
import { useStore } from "../lib/store";
import { copiesOf, coverUrl, eur, normalize, num, plural, RARITY_ORDER } from "../lib/cards";
import { RARITY_LABEL_MAP } from "../lib/mtg";
import { FilterBar, VersionField, ViewField } from "../components/FilterBar";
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
  const { byCard, prefs } = useStore();
  const [cards, setCards] = useState<Card[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("all");
  const [q, setQ] = useState("");
  const [rarity, setRarity] = useState("");
  const [sort, setSort] = useState("number");
  const [open, setOpen] = useState<Card | null>(null);
  const known = useSetCount(set);
  const cover = coverUrl(set);

  useEffect(() => {
    let live = true;
    fetchSetCards(set.code).then((c) => live && setCards(c)).catch((e) => live && setError(errorText(e)));
    return () => { live = false; };
  }, [set.code]);

  const copies = (id: string) => copiesOf(byCard.get(id));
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
  }, [scope, byCard]);

  const shown = useMemo(() => {
    const text = normalize(q);
    const list = scope.filter((c) => {
      const n = copies(c.id);
      if (tab === "owned" && n === 0) return false;
      if (tab === "missing" && n > 0) return false;
      if (tab === "dup" && n < 2) return false;
      if (rarity && c.rarity !== rarity) return false;
      return !text || normalize(`${c.name} ${c.name_es ?? ""}`).includes(text) || c.collector_number === text;
    });
    if (sort === "price") list.sort((a, b) => (b.eur_min ?? -1) - (a.eur_min ?? -1));
    if (sort === "cheap") list.sort((a, b) => (a.eur_min ?? 1e9) - (b.eur_min ?? 1e9));
    return list;
  }, [scope, byCard, tab, q, rarity, sort]);

  const rarities = RARITY_ORDER.filter((r) => scope.some((c) => c.rarity === r));
  const owned = cards ? counts.own : known.owned, total = cards ? scope.length : known.total;
  const missing = scope.length - counts.own;
  const filtered = !!q || !!rarity;
  const [emptyTitle, emptyText] = NOTHING[filtered ? "all" : tab];
  const n = (v: number) => (cards ? num(v) : "…");

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-4">
        <a href={back} className="-ml-2 inline-flex h-11 items-center gap-1 self-start rounded-md px-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground active:bg-muted">
          <ChevronLeft size={20} strokeWidth={1.75} />{back.includes("coleccion") ? "Colección" : "Expansiones"}
        </a>
        <div className="flex items-center gap-4">
          <span className="grid h-20 w-28 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted md:h-32 md:w-48">
            {cover ? <img src={cover} alt="" className="size-full object-cover" title={set.cover_artist ? `Ilustración de ${set.cover_artist}` : undefined} /> : <SetSymbol set={set} size={40} />}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <h1 className="text-2xl leading-7 md:text-4xl md:leading-10">{set.name}</h1>
            <p className="tally text-sm text-muted-foreground">{total > 0 && owned >= total ? "Completa" : cards && missing > 0
              ? <>Completarla: <b className="font-medium text-foreground">{eur(counts.cost)}</b>{counts.unpriced > 0 && <> y {num(counts.unpriced)} sin precio</>}</> : `${num(total)} cartas`}</p>
            <Progress pct={total ? (owned / total) * 100 : 0} label={`Tienes ${num(owned)} de ${num(total)}`} className="h-2" />
          </div>
        </div>
      </header>

      <Segmented className="set-tabs" label="Qué cartas ver" value={tab} onValue={setTab} options={[
        { id: "all", label: "Todas", count: n(scope.length) }, { id: "missing", label: "Me faltan", count: n(missing) },
        { id: "owned", label: "Tengo", count: n(counts.own) }, { id: "dup", label: "Repetidas", count: n(counts.dup) }]} />
      <FilterBar q={q} onQ={setQ} label="Nombre o número" active={Number(!!rarity) + Number(sort !== "number")} result={`Ver ${plural(shown.length, "carta", "cartas")}`} onReset={() => { setRarity(""); setSort("number"); }}>
        <SelectField label="Ordenar por" value={sort} onValue={setSort} options={[{ code: "number", label: "Número" }, { code: "price", label: "Más caras" }, { code: "cheap", label: "Más baratas" }]} />
        <SelectField label="Rareza" value={rarity} onValue={setRarity} options={[{ code: "", label: "Todas" }, ...rarities.map((r) => ({ code: r, label: RARITY_LABEL_MAP[r] }))]} />
        <VersionField /><ViewField />
      </FilterBar>

      {error && <Notice>{error}</Notice>}
      {!cards && !error && <CardsSkeleton />}
      {cards?.length === 0 && <Empty icon={<SetSymbol set={set} size={32} />} title="Todavía no hay cartas" text={set.cards_synced_at ? "Aún no se ha publicado ninguna carta de esta expansión." : "Se están descargando. Vuelve en un rato."} />}
      {cards && cards.length > 0 && shown.length === 0 && <Empty icon={<SearchX size={32} strokeWidth={1.5} />} title={emptyTitle} text={emptyText}>{filtered && <Button variant="outline" onClick={() => { setQ(""); setRarity(""); }}>Quitar filtros</Button>}</Empty>}
      {tab === "dup" && counts.dup > 0 && <p className="text-sm text-muted-foreground">{plural(counts.spare, "copia", "copias")} de sobra.</p>}
      <CardList key={`${tab}${rarity}${sort}${prefs.baseOnly}`} cards={shown} copies={copies} onOpen={setOpen} lit={tab === "missing"} />
      {open && <CardPanel card={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
