import { useEffect, useState } from "react";
import { Search, SearchX } from "lucide-react";
import { errorText, searchCards, type Card } from "../lib/api";
import { useStore } from "../lib/store";
import { copiesOf, matchesPicks, plural } from "../lib/cards";
import { CardList } from "../components/CardList";
import { PickBar } from "../components/FilterBar";
import { CardPanel } from "../components/CardPanel";
import { CardsSkeleton, Empty, Notice } from "../components/ui/display";
import { SearchInput } from "../components/ui/fields";

let lastQuery = "";

export function SearchView() {
  const { byCard } = useStore();
  const [q, setQ] = useState(lastQuery);
  const [cards, setCards] = useState<Card[] | null>(null);
  const [busy, setBusy] = useState(q.trim().length >= 2);
  const [error, setError] = useState<string | null>(null);
  const [colors, setColors] = useState<string[]>([]);
  const [rarities, setRarities] = useState<string[]>([]);
  const [open, setOpen] = useState<Card | null>(null);

  useEffect(() => {
    lastQuery = q;
    const text = q.trim();
    if (text.length < 2) { setCards(null); setBusy(false); return; }
    let live = true;
    setBusy(true);
    const t = setTimeout(() => {
      searchCards(text)
        .then((c) => { if (live) { setCards(c); setError(null); } })
        .catch((e) => live && setError(errorText(e)))
        .finally(() => live && setBusy(false));
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [q]);

  const shown = (cards ?? []).filter((c) => matchesPicks(c, colors, rarities));
  return (
    <div className="flex flex-col gap-6">
      <h1>Buscar</h1>
      <div className="sticky top-0 z-20 -mx-4 bg-background/80 px-4 backdrop-blur-xl pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 md:-mx-8 md:px-8">
        <SearchInput autoFocus={window.matchMedia("(hover: hover)").matches} label="Nombre de la carta" value={q} onValue={setQ} />
      </div>
      {error && <Notice>{error}</Notice>}
      {busy && !cards && <CardsSkeleton />}
      {!busy && !cards && !error && <Empty icon={<Search size={32} strokeWidth={1.5} />} title="Busca cualquier carta" text="Escribe su nombre en español o en inglés. Verás todas sus versiones y lo que vale cada una." />}
      {cards?.length === 0 && !busy && <Empty icon={<SearchX size={32} strokeWidth={1.5} />} title="No hay ninguna carta con ese nombre" text="Revisa cómo está escrito o prueba con menos letras." />}
      {cards && cards.length > 0 && <>
        <PickBar colors={colors} rarities={rarities} onColors={setColors} onRarities={setRarities} />
        <p className="text-sm text-muted-foreground" role="status">{shown.length < cards.length ? `${shown.length} de ${plural(cards.length, "versión", "versiones")}` : cards.length === 120 ? "Primeras 120 versiones. Escribe más para afinar." : cards.length === 1 ? "1 versión" : `${cards.length} versiones`}</p>
        <CardList cards={shown} copies={(id) => copiesOf(byCard.get(id))} onOpen={setOpen} showSet lit />
      </>}
      {open && <CardPanel card={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
