import { useEffect, useState } from "react";
import { Search, SearchX } from "lucide-react";
import { errorText, searchCards, type Card } from "../lib/api";
import { useStore } from "../lib/store";
import { copiesOf } from "../lib/cards";
import { CardList } from "../components/CardList";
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

  return (
    <div className="flex flex-col gap-4">
      <h1>Buscar</h1>
      <div className="sticky top-0 z-20 -mx-4 bg-background px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 md:mx-0 md:px-0">
        <SearchInput autoFocus={window.matchMedia("(hover: hover)").matches} label="Nombre de la carta" value={q} onValue={setQ} />
      </div>
      {error && <Notice>{error}</Notice>}
      {busy && !cards && <CardsSkeleton />}
      {!busy && !cards && !error && <Empty icon={<Search size={32} strokeWidth={1.5} />} title="Busca cualquier carta" text="Escribe su nombre en español o en inglés. Verás todas sus versiones y lo que vale cada una." />}
      {cards?.length === 0 && !busy && <Empty icon={<SearchX size={32} strokeWidth={1.5} />} title="No hay ninguna carta con ese nombre" text="Revisa cómo está escrito o prueba con menos letras." />}
      {cards && cards.length > 0 && <>
        <p className="text-sm text-muted-foreground" role="status">{cards.length === 120 ? "Primeras 120 versiones. Escribe más para afinar." : cards.length === 1 ? "1 versión" : `${cards.length} versiones`}</p>
        <CardList cards={cards} copies={(id) => copiesOf(byCard.get(id))} onOpen={setOpen} showSet lit />
      </>}
      {open && <CardPanel card={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
