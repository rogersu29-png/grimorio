import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/api";
import { displayName, imageUrl } from "../lib/cards";
import { artUrl, cardKey, deckCover, shortName, useDecks, type Deck } from "../lib/decks";
import { readCard } from "../lib/match/cards";
import { useStore } from "../lib/store";
import { Game, type OwnDeck } from "../match/Game";
import "../match/match.css";

interface Text { oracle_id: string; oracle_text: string | null; text_es: string | null; type_es: string | null; power: string | null; toughness: string | null }
/** Con menos cartas se acaba la biblioteca antes que la partida. */
const LEAST = 40;

async function texts(ids: string[]): Promise<Map<string, Text>> {
  const out = new Map<string, Text>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase.from("oracles").select("oracle_id,oracle_text,text_es,type_es,power,toughness").in("oracle_id", ids.slice(i, i + 100));
    if (error) throw error;
    for (const t of data as Text[]) out.set(t.oracle_id, t);
  }
  return out;
}
function own(d: Deck, all: Map<string, Text>, lang: string): OwnDeck {
  const rows = d.cards.filter((r) => r.board !== "side"), pics: OwnDeck["pics"] = {}, cover = deckCover(d), n = rows.reduce((k, r) => k + r.quantity, 0);
  const cards = rows.flatMap((r) => {
    const t = all.get(r.card.oracle_id ?? ""), key = cardKey(r.card), es = lang === "es";
    pics[key] = { url: imageUrl(r.card, "normal", lang), text: (es && t?.text_es) || t?.oracle_text || "", type: (es && t?.type_es) || r.card.type_line || "" };
    // Las reglas se leen del texto en inglés, que es el que está siempre. El nombre se enseña en el idioma elegido.
    const read = { ...readCard({ key, name: r.card.name, mana_cost: r.card.mana_cost, type_line: r.card.type_line, oracle_text: t?.oracle_text ?? null, power: t?.power, toughness: t?.toughness }), name: shortName(r.card, lang) };
    return Array.from({ length: r.quantity }, () => read);
  });
  return { id: d.id, name: d.name, art: cover ? artUrl(cover.card) : null, cards, pics, stop: n < LEAST ? `Tiene ${n} ${n === 1 ? "carta" : "cartas"}. Hacen falta ${LEAST} para jugar.` : null,
    note: rows.some((r) => r.board === "commander") ? `${displayName(rows.find((r) => r.board === "commander")!.card, lang)} va dentro del mazo: la zona de mando todavía no está.` : null };
}

/** Partida contra la app con los mazos de la persona. No cambia ni los mazos ni la colección. */
export function MatchView({ id }: { id: string | null }) {
  const { prefs } = useStore(), { decks, error } = useDecks();
  const [all, setAll] = useState<Map<string, Text> | null>(null), [failed, setFailed] = useState(false);
  const ids = useMemo(() => [...new Set((decks ?? []).flatMap((d) => d.cards.map((r) => r.card.oracle_id)).filter((x): x is string => !!x))].sort(), [decks]), key = ids.join();
  useEffect(() => {
    if (!decks) return;
    let live = true;
    texts(ids).then((t) => live && setAll(t), () => live && setFailed(true));
    return () => { live = false; };
  }, [key, !decks]);
  const mine = useMemo(() => (decks && all ? decks.map((d) => own(d, all, prefs.language)).sort((a, b) => Number(!!a.stop) - Number(!!b.stop)) : []), [decks, all, prefs.language]);
  const news = failed || error ? "No he podido leer tus mazos: hace falta conexión. Mientras, puedes jugar con los de Grimorio." : !decks || !all ? "Leyendo tus mazos…" : undefined;
  return <Game key={mine.length ? "listo" : "leyendo"} own={mine} wanted={id ?? undefined} news={news} exit={() => { if (window.history.length > 1) window.history.back(); else window.location.hash = "#/simulacion"; }} />;
}
