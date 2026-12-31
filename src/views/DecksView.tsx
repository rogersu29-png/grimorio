import { useState } from "react";
import { Plus, SquareStack } from "lucide-react";
import { artUrl, deckColors, deckCover, formatLabel, useDecks, type Deck, type DeckStatus } from "../lib/decks";
import { eur, num, plural } from "../lib/cards";
import { DeckTile, Have } from "../components/DeckBox";
import { NewDeckPanel } from "../components/DeckPanels";
import { Button } from "../components/ui/button";
import { Empty, Notice, Skeleton } from "../components/ui/display";

/** Cajas por fila: dos en el móvil y hasta seis en una pantalla ancha. */
export const BOX_GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6";
export const BoxesSkeleton = ({ n = 4 }: { n?: number }) => (
  <div className={BOX_GRID} role="status" aria-label="Cargando">{Array.from({ length: n }, (_, i) => <div key={i} className="rounded-2xl border border-(--edge) p-3"><Skeleton className="aspect-square rounded-lg" /><Skeleton className="mt-4 h-4 w-3/4" /><Skeleton className="mt-2 h-3 w-1/2" /></div>)}</div>
);

function Mine({ deck: d, status: s }: { deck: Deck; status: DeckStatus }) {
  const cover = deckCover(d);
  return (
    <DeckTile href={`#/mazos/${d.id}`} className="deck" art={cover && artUrl(cover.card)} artist={cover?.card.artist} colors={deckColors(d)}>
      <strong className="mt-2 line-clamp-2 leading-5 font-semibold break-words">{d.name}</strong>
      <span className="mt-1 mb-auto text-xs text-muted-foreground">{formatLabel(d.format)}{d.built_at && ", montado"}</span>
      {s.total === 0 ? <span className="mt-3 text-sm text-muted-foreground">Vacío</span>
        : <Have own={s.owned} need={s.total} left={eur(s.cost)} label={`Cartas que tienes de ${d.name}`} />}
    </DeckTile>
  );
}

/** Los mazos, dentro de Álbum. */
export function DecksView() {
  const { decks, error, reload, status } = useDecks();
  const [adding, setAdding] = useState(false);
  const add = <Button onClick={() => setAdding(true)}><Plus size={18} strokeWidth={1.75} />Nuevo mazo</Button>;
  return (
    <div className="flex flex-col gap-6">
      {error && <Notice>{error}<Button variant="outline" onClick={() => void reload()}>Reintentar</Button></Notice>}
      {!decks && !error && <BoxesSkeleton />}
      {decks?.length === 0 && <Empty icon={<SquareStack size={32} strokeWidth={1.5} />} title="Aún no tienes mazos" text="Crea uno y verás qué cartas tienes ya y cuánto cuesta completarlo.">{add}</Empty>}
      {decks && decks.length > 0 && <>
        <div className="flex items-center justify-between gap-4"><p className="text-sm text-muted-foreground">{plural(decks.length, "mazo", "mazos")}</p>{add}</div>
        <div className={BOX_GRID}>{decks.map((d) => <Mine key={d.id} deck={d} status={status.get(d.id)!} />)}</div>
      </>}
      {adding && <NewDeckPanel onClose={() => setAdding(false)} />}
    </div>
  );
}
