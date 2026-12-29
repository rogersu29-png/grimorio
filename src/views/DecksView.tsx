import { useState } from "react";
import { Play, Plus, SquareStack } from "lucide-react";
import { artUrl, deckColors, deckCover, formatLabel, review, useDecks } from "../lib/decks";
import { eur, num, plural } from "../lib/cards";
import { useStore } from "../lib/store";
import { NewDeckPanel } from "../components/DeckPanels";
import { TopActions } from "../components/TopActions";
import { Button } from "../components/ui/button";
import { Empty, Notice, Progress, Skeleton } from "../components/ui/display";
import { Segmented } from "../components/ui/fields";
import { ManaCost } from "../components/Mana";

export function DecksView() {
  const { decks, error, reload, status } = useDecks();
  const { prefs, setPrefs } = useStore();
  const [adding, setAdding] = useState(false);
  const add = <Button onClick={() => setAdding(true)}><Plus size={18} strokeWidth={1.75} />Nuevo mazo</Button>;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4"><h1>Simulación</h1><TopActions /></div>
      <div className="flex items-center justify-between gap-4"><h2 className="font-display text-2xl leading-7">Tus mazos</h2>{decks && decks.length > 0 && add}</div>
      {error && <Notice>{error}<Button variant="outline" onClick={() => void reload()}>Reintentar</Button></Notice>}
      {!decks && !error && <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Cargando">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-56 rounded-xl" />)}</div>}
      {decks?.length === 0 && <Empty icon={<SquareStack size={32} strokeWidth={1.5} />} title="Aún no tienes mazos" text="Crea uno y verás qué cartas tienes ya y cuánto cuesta completarlo.">{add}</Empty>}
      {decks && decks.length > 0 && <Segmented className="decks-view max-w-xs" label="Cómo ver los mazos" value={prefs.decksView} onValue={(decksView) => setPrefs({ decksView })} options={[{ id: "visual", label: "Visual" }, { id: "list", label: "Lista" }]} />}
      {prefs.decksView === "list" ? <ul className="deck-rows">{decks?.map((d) => {
        const s = status.get(d.id)!, cover = deckCover(d), art = cover && artUrl(cover.card), check = review(d, prefs.language);
        return (
          <li key={d.id} className="border-b last:border-0"><a href={`#/mazos/${d.id}`} className="deck flex min-h-16 items-center gap-3 rounded-md py-2 transition-colors hover:bg-muted/60 active:bg-muted">
            <span className="grid h-11 w-15 shrink-0 place-items-center overflow-hidden rounded-md bg-muted text-muted-foreground">{art ? <img src={art} alt="" loading="lazy" decoding="async" className="size-full object-cover" title={cover.card.artist ? `Ilustración de ${cover.card.artist}` : undefined} /> : <SquareStack size={20} strokeWidth={1.5} aria-hidden="true" />}</span>
            <span className="min-w-0 flex-1"><span className="flex items-center gap-2"><strong className="truncate font-medium">{d.name}</strong><ManaCost cost={deckColors(d).map((c) => `{${c}}`).join("")} className="shrink-0 flex-nowrap gap-0.5 text-sm" /></span>
              <span className="block truncate text-xs text-muted-foreground">{formatLabel(d.format)}{d.built_at && ", montado"}, {plural(check.size, "carta", "cartas")}</span></span>
            <span className="flex shrink-0 flex-col items-end text-sm font-medium">{s.total === 0 ? "Vacío" : s.owned >= s.total ? "Completo" : eur(s.cost)}<span className="text-xs font-normal text-muted-foreground">{s.owned >= s.total ? `Vale ${eur(s.value)}` : s.total - s.owned === 1 ? "Falta 1" : `Faltan ${num(s.total - s.owned)}`}</span></span>
          </a></li>);
      })}</ul> : <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {decks?.map((d) => {
          const s = status.get(d.id)!, cover = deckCover(d), art = cover && artUrl(cover.card);
          return (
            <article key={d.id} className="deck glass relative flex flex-col overflow-hidden rounded-xl transition-colors hover:border-input">
              <span className="grid h-24 place-items-center overflow-hidden bg-muted text-muted-foreground lg:h-36">{art ? <img src={art} alt="" loading="lazy" decoding="async" className="size-full object-cover" title={cover.card.artist ? `Ilustración de ${cover.card.artist}` : undefined} /> : <SquareStack size={32} strokeWidth={1.5} aria-hidden="true" />}</span>
              <span className="flex flex-col gap-2 p-4">
                <span className="flex items-center justify-between gap-2"><a href={`#/mazos/${d.id}`} className="truncate text-lg font-semibold after:absolute after:inset-0 after:rounded-xl">{d.name}</a><span className="shrink-0"><ManaCost cost={deckColors(d).map((c) => `{${c}}`).join("")} /></span></span>
                <span className="flex justify-between gap-2 text-sm text-muted-foreground"><span>{formatLabel(d.format)}{d.built_at && ", montado"}</span><span>{s.total === 0 ? "Vacío" : s.owned >= s.total ? "Lo tienes entero" : `Te falta ${eur(s.cost)}`}</span></span>
                <Progress pct={s.total ? (s.owned / s.total) * 100 : 0} label={`Cartas que tienes de ${d.name}`} className="mt-1" />
                <span className="flex items-center justify-between gap-2"><span className="text-xs text-muted-foreground">Tienes {num(s.owned)} de {num(s.total)}</span><Button asChild variant="outline" className="relative z-10"><a href={`#/probar/${d.id}`}><Play size={16} strokeWidth={1.75} />Probar</a></Button></span>
              </span>
            </article>
          );
        })}
      </div>}
      {adding && <NewDeckPanel onClose={() => setAdding(false)} />}
    </div>
  );
}
