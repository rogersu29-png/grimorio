import { useEffect, useState } from "react";
import { errorText, searchCards, type Card } from "../lib/api";
import { useStore } from "../lib/store";
import { ViewToggle } from "../components/Toggles";
import { CardList } from "../components/CardTile";
import { CardModal } from "../components/CardModal";

let lastQuery = "";

export function SearchView() {
  const { byCard } = useStore();
  const [q, setQ] = useState(lastQuery);
  const [cards, setCards] = useState<Card[] | null>(null);
  const [busy, setBusy] = useState(false);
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
    <div className="stack">
      <div className="page-header"><div><h1>Buscar cartas</h1><p className="quiet">En español o en inglés, entre todas las expansiones.</p></div><ViewToggle /></div>
      <input type="search" className="big-search" autoFocus placeholder="Nombre de la carta" aria-label="Nombre de la carta" value={q} onChange={(e) => setQ(e.target.value)} />
      {error && <div className="notice" role="alert">{error}</div>}
      {busy && !cards && <p className="quiet">Buscando…</p>}
      {cards && !busy && <p className="quiet">{cards.length === 0 ? "No hay ninguna carta con ese nombre." : cards.length === 120 ? "Primeras 120 versiones. Escribe más para afinar." : `${cards.length} versiones`}</p>}
      {cards && <CardList cards={cards} copiesOf={(id) => (byCard.get(id) ?? []).reduce((n, i) => n + i.quantity, 0)} onOpen={setOpen} showSet lit />}
      {open && <CardModal card={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
