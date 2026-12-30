import { ChevronRight, SquareStack, Swords } from "lucide-react";
import { plural } from "../lib/cards";
import { artUrl, deckColors, deckCover, formatLabel, review, useDecks } from "../lib/decks";
import { turnOf } from "../lib/games";
import { useStore } from "../lib/store";
import { ManaCost } from "../components/Mana";
import { TopActions } from "../components/TopActions";
import { Button } from "../components/ui/button";
import { Empty, Notice, RowsSkeleton } from "../components/ui/display";

/** Elegir un mazo y probarlo. Los mazos se crean y se cambian en Colección. */
export function SimulationView() {
  const { decks, error, reload } = useDecks(), { prefs } = useStore();
  const list = (decks ?? []).map((d) => ({ d, turn: turnOf(d), ready: d.cards.some((r) => r.board === "main") })).sort((a, b) => Number(b.turn > 0) - Number(a.turn > 0) || Number(b.ready) - Number(a.ready));
  return (
    <div className="simulation flex flex-col gap-6">
      <div className="flex items-center justify-between"><h1>Simulación</h1><TopActions /></div>
      <a href="#/partida" className="play-app flex min-h-20 items-center gap-4 rounded-xl border bg-(--glass) px-4 py-3 transition-colors hover:border-input active:bg-muted">
        <span className="grid size-12 shrink-0 place-items-center rounded-md bg-muted text-primary"><Swords size={20} strokeWidth={1.75} aria-hidden="true" /></span>
        <span className="min-w-0 flex-1"><strong className="block font-medium">Jugar contra Grimorio</strong><span className="block text-sm text-muted-foreground">Una partida entera contra la app, con tus mazos o con los suyos. En pruebas: solo nivel Principiante.</span></span>
        <ChevronRight size={20} strokeWidth={1.75} className="shrink-0 text-muted-foreground" aria-hidden="true" /></a>
      {error && !decks && <Notice>{error}<Button variant="outline" onClick={() => void reload()}>Reintentar</Button></Notice>}
      {!decks && !error && <RowsSkeleton rows={3} />}
      {decks?.length === 0 && <Empty icon={<SquareStack size={32} strokeWidth={1.5} />} title="Necesitas un mazo para simular" text="Crea uno en Colección y podrás robar manos, hacer mulligan y jugar turnos en la mesa."><Button asChild><a href="#/mazos">Crear un mazo</a></Button></Empty>}
      {list.length > 0 && <>
        <p className="max-w-prose text-muted-foreground">Elige un mazo para robar una mano, hacer mulligan y jugar turnos tú solo en la mesa.</p>
        <ul className="lg:grid lg:grid-cols-2 lg:gap-x-10">{list.map(({ d, turn, ready }) => {
          const cover = deckCover(d), art = cover && artUrl(cover.card);
          return (
            <li key={d.id} className="border-b max-lg:last:border-0"><a href={ready ? `#/probar/${d.id}` : `#/mazos/${d.id}`} className="flex min-h-20 items-center gap-4 rounded-md py-3 transition-colors hover:bg-muted/60 active:bg-muted">
              <span className="grid h-14 w-20 shrink-0 place-items-center overflow-hidden rounded-md bg-muted text-muted-foreground">{art ? <img src={art} alt="" loading="lazy" decoding="async" className="size-full object-cover" title={cover.card.artist ? `Ilustración de ${cover.card.artist}` : undefined} /> : <SquareStack size={20} strokeWidth={1.5} aria-hidden="true" />}</span>
              <span className="min-w-0 flex-1"><span className="flex items-center gap-2"><strong className="truncate font-medium">{d.name}</strong><ManaCost cost={deckColors(d).map((c) => `{${c}}`).join("")} className="shrink-0 flex-nowrap gap-0.5 text-sm" /></span>
                <span className="block truncate text-sm text-muted-foreground">{formatLabel(d.format)}, {plural(review(d, prefs.language).size, "carta", "cartas")}</span>
                {turn > 0 ? <span className="block text-xs text-primary">A medias, turno {turn}</span> : !ready && <span className="block text-xs text-muted-foreground">Añádele cartas para probarlo</span>}</span>
              <ChevronRight size={20} strokeWidth={1.75} className="shrink-0 text-muted-foreground" aria-hidden="true" /></a></li>);
        })}</ul></>}
    </div>
  );
}
