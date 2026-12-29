import { useState } from "react";
import { Plus, SquareStack } from "lucide-react";
import { artUrl, deckColors, deckCover, formatLabel, useDecks } from "../lib/decks";
import { eur, num } from "../lib/cards";
import { NewDeckPanel } from "../components/DeckPanels";
import { Button } from "../components/ui/button";
import { Empty, Notice, Progress, Skeleton } from "../components/ui/display";
import { ManaCost } from "../components/Mana";

export function DecksView() {
  const { decks, error, reload, status } = useDecks();
  const [adding, setAdding] = useState(false);
  const add = <Button onClick={() => setAdding(true)}><Plus size={18} strokeWidth={1.75} />Nuevo mazo</Button>;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4"><h1>Mazos</h1>{decks && decks.length > 0 && add}</div>
      {error && <Notice>{error}<Button variant="outline" onClick={() => void reload()}>Reintentar</Button></Notice>}
      {!decks && !error && <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Cargando">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-56 rounded-xl" />)}</div>}
      {decks?.length === 0 && <Empty icon={<SquareStack size={32} strokeWidth={1.5} />} title="Aún no tienes mazos" text="Crea uno y verás qué cartas tienes ya y cuánto cuesta completarlo.">{add}</Empty>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {decks?.map((d) => {
          const s = status.get(d.id)!, cover = deckCover(d), art = cover && artUrl(cover.card);
          return (
            <a key={d.id} href={`#/mazos/${d.id}`} className="deck glass flex flex-col overflow-hidden rounded-xl transition-colors hover:border-input active:bg-muted">
              <span className="grid h-24 place-items-center overflow-hidden bg-muted text-muted-foreground lg:h-36">{art ? <img src={art} alt="" loading="lazy" decoding="async" className="size-full object-cover" title={cover.card.artist ? `Ilustración de ${cover.card.artist}` : undefined} /> : <SquareStack size={32} strokeWidth={1.5} aria-hidden="true" />}</span>
              <span className="flex flex-col gap-2 p-4">
                <span className="flex items-center justify-between gap-2"><strong className="truncate text-lg font-semibold">{d.name}</strong><span className="shrink-0"><ManaCost cost={deckColors(d).map((c) => `{${c}}`).join("")} /></span></span>
                <span className="flex justify-between gap-2 text-sm text-muted-foreground"><span>{formatLabel(d.format)}{d.built_at && ", montado"}</span><span>{s.total === 0 ? "Vacío" : s.owned >= s.total ? "Lo tienes entero" : `Te falta ${eur(s.cost)}`}</span></span>
                <Progress pct={s.total ? (s.owned / s.total) * 100 : 0} label={`Cartas que tienes de ${d.name}`} className="mt-1" />
                <span className="text-xs text-muted-foreground">Tienes {num(s.owned)} de {num(s.total)}</span>
              </span>
            </a>
          );
        })}
      </div>
      {adding && <NewDeckPanel onClose={() => setAdding(false)} />}
    </div>
  );
}
