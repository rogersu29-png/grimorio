import { useEffect, useMemo, useState } from "react";
import { errorText, searchCards, type Card, type MarketCard, type Quote } from "./api";
import { findHere, isShort } from "./find";
import { useStore } from "./store";

/** Busca una carta en todas las expansiones. Lo del usuario sale al momento, también sin conexión; mientras llega lo demás, se quedan los resultados de antes que siguen valiendo. */
export function useCardSearch(q: string) {
  const { items } = useStore(), text = q.trim();
  const [found, setFound] = useState<{ q: string; cards: MarketCard[] } | null>(null), [busy, setBusy] = useState(text.length > 0), [error, setError] = useState<string | null>(null);
  const own = useMemo(() => [...new Map(items.map((i) => [i.card_id, i.card])).values()], [items]);
  const fresh = found?.q === text, few = text !== "" && isShort(text);
  const cards = useMemo<(Card & { quote?: Quote | null })[] | null>(() => {
    if (!text) return null;
    const got = found?.cards ?? [];
    if (fresh && !few) return got;
    const list = fresh ? got : findHere(got, text), has = new Set(list.map((c) => c.id)), all = [...list, ...findHere(own, text).filter((c) => !has.has(c.id))];
    return fresh || all.length ? all : null;
  }, [text, found, fresh, few, own]);
  useEffect(() => {
    if (!text) { setFound(null); setBusy(false); setError(null); return; }
    let live = true;
    const stop = new AbortController();
    setBusy(true);
    const t = setTimeout(() => {
      searchCards(text, stop.signal)
        .then((c) => { if (live) { setFound({ q: text, cards: c }); setError(null); } })
        .catch((e) => live && setError(errorText(e)))
        .finally(() => live && setBusy(false));
    }, 300);
    return () => { live = false; stop.abort(); clearTimeout(t); };
  }, [text]);
  return { cards, busy, error, few };
}
