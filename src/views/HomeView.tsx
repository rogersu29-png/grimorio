import { useMemo, useState } from "react";
import type { Card, MtgSet } from "../lib/api";
import { useStore } from "../lib/store";
import { coverUrl, eur, groupOf, num } from "../lib/cards";
import { SetSymbol, SetTile, useSetCount } from "../components/SetTile";
import { CardTile } from "../components/CardTile";
import { RoomHeader } from "../components/RoomHeader";
import { SealMeter } from "../components/Marca";
import { CardModal } from "../components/CardModal";

function Feature({ set, started }: { set: MtgSet; started: boolean }) {
  const { owned, total, pct } = useSetCount(set);
  const cover = coverUrl(set);
  return (
    <section className={`hero ${cover ? "" : "plain"}`}>
      {cover && <figure><img src={cover} alt="" />{set.cover_artist && <figcaption>Ilustración de {set.cover_artist}</figcaption>}</figure>}
      <div className="hero-text">
        <SealMeter pct={pct} size={104}><SetSymbol set={set} pct={pct} size={46} /></SealMeter>
        <div>
          <h2>{started ? `Sigue con ${set.name}` : "Empieza tu colección"}</h2>
          {!started && <p className="quiet">La última expansión es {set.name}</p>}
        </div>
        <p className="tally">{started
          ? pct >= 100 ? <><b>Sellada: la tienes completa.</b></> : <>Tienes <b>{num(owned)}</b> de {num(total)}. Te faltan {num(total - owned)}.</>
          : <>Abre una expansión y pulsa + en cada carta que tengas. Las que te falten se quedan apagadas.</>}</p>
        <div className="actions">
          <a className="btn primary" href={`#/expansiones/${encodeURIComponent(set.code)}`}>Abrir {set.name}</a>
          {!started && <a className="btn" href="#/buscar">Buscar una carta</a>}
        </div>
      </div>
    </section>
  );
}

export function HomeView() {
  const { items, sets, setMap, progress, byCard, prefs } = useStore();
  const [open, setOpen] = useState<Card | null>(null);
  const copies = items.reduce((n, i) => n + i.quantity, 0);
  const value = [...progress.values()].reduce((n, p) => n + p.value, 0);
  const pending = sets.filter((s) => !s.cards_synced_at).length;

  const sealed = sets.filter((s) => {
    const p = progress.get(s.code), total = prefs.baseOnly ? s.total_base : s.total;
    return !!p && total > 0 && (prefs.baseOnly ? p.ownedBase : p.owned) >= total;
  }).length;

  const recent = useMemo(() => {
    const seen = new Set<string>();
    return [...items].sort((a, b) => b.created_at.localeCompare(a.created_at)).filter((i) => !seen.has(i.card_id) && seen.add(i.card_id)).slice(0, 8);
  }, [items]);
  const closest = useMemo(() => sets.filter((s) => progress.has(s.code)).map((s) => {
    const p = progress.get(s.code)!;
    const total = prefs.baseOnly ? s.total_base : s.total;
    return { s, pct: total ? (prefs.baseOnly ? p.ownedBase : p.owned) / total : 0 };
  }).filter((x) => x.pct < 1).sort((a, b) => b.pct - a.pct).slice(0, 6).map((x) => x.s), [sets, progress, prefs.baseOnly]);
  const latest = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return sets.filter((s) => groupOf(s) === "main" && s.total > 40 && s.released_at && s.released_at <= today).slice(0, 7);
  }, [sets]);

  const current = recent[0] ? setMap.get(recent[0].card.set_code) : undefined;
  const feature = current ?? latest[0];
  return (
    <div className="stack">
      <RoomHeader room="home" />
      {feature && <Feature set={feature} started={!!current} />}
      {pending > 0 && <p className="quiet">El catálogo se está completando solo: quedan {num(pending)} expansiones por descargar.</p>}
      {items.length > 0 && (
        <a className="summary" href="#/valoracion"><span>Tu colección</span><strong>{eur(value)}</strong><span>{num(copies)} copias de {num(byCard.size)} cartas distintas. Has abierto {num(progress.size)} de {num(sets.length)} expansiones{sealed > 0 && <> y sellado {num(sealed)}</>}.</span></a>
      )}
      {recent.length > 0 && (
        <section>
          <div className="head"><h2>Últimas que has añadido</h2><a href="#/coleccion">Ver mi colección</a></div>
          <div className="cards strip">{recent.map((i) => <CardTile key={i.card_id} card={i.card} copies={(byCard.get(i.card_id) ?? []).reduce((n, x) => n + x.quantity, 0)} onOpen={setOpen} showSet />)}</div>
        </section>
      )}
      <section>
        <div className="head"><h2>{closest.length > 0 ? "Más cerca de sellar" : "Expansiones recientes"}</h2><a href="#/expansiones">Ver todas</a></div>
        <div className="sets">{(closest.length > 0 ? closest : latest.slice(1)).map((s) => <SetTile key={s.code} set={s} />)}</div>
      </section>
      {open && <CardModal card={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
