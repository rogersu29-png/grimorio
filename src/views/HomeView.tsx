import { useMemo, useState } from "react";
import type { Card } from "../lib/api";
import { useStore } from "../lib/store";
import { eur, num } from "../lib/cards";
import { SetTile } from "../components/SetTile";
import { CardTile } from "../components/CardTile";
import { CardModal } from "../components/CardModal";

export function HomeView() {
  const { items, sets, progress, byCard, prefs } = useStore();
  const [open, setOpen] = useState<Card | null>(null);
  const copies = items.reduce((n, i) => n + i.quantity, 0);
  const value = [...progress.values()].reduce((n, p) => n + p.value, 0);
  const pending = sets.filter((s) => !s.cards_synced_at).length;

  const { started, complete } = useMemo(() => {
    const list = sets.filter((s) => progress.has(s.code)).map((s) => {
      const p = progress.get(s.code)!;
      const total = prefs.baseOnly ? s.total_base : s.total;
      return { s, pct: total ? (prefs.baseOnly ? p.ownedBase : p.owned) / total : 0 };
    });
    return { started: list.filter((x) => x.pct < 1).sort((a, b) => b.pct - a.pct).slice(0, 6), complete: list.filter((x) => x.pct >= 1).length };
  }, [sets, progress, prefs.baseOnly]);
  const recent = useMemo(() => [...items].sort((a, b) => b.created_at.localeCompare(a.created_at)).filter((i, n, l) => l.findIndex((x) => x.card_id === i.card_id) === n).slice(0, 6), [items]);

  return (
    <div className="view-stack">
      <div className="page-header"><h1>Inicio</h1></div>
      {pending > 0 && <div className="notice notice-slate">Se está completando el catálogo: faltan por descargar las cartas de {num(pending)} expansiones. No hace falta que hagas nada.</div>}
      <div className="metric-strip">
        <div className="metric-cell"><span className="metric-label">Valor</span><span className="metric-value gold">{eur(value)}</span></div>
        <div className="metric-cell"><span className="metric-label">Copias</span><span className="metric-value">{num(copies)}</span></div>
        <div className="metric-cell"><span className="metric-label">Cartas distintas</span><span className="metric-value">{num(byCard.size)}</span></div>
        <div className="metric-cell"><span className="metric-label">Expansiones completas</span><span className="metric-value emerald">{complete}</span></div>
      </div>
      {items.length === 0 ? (
        <section className="panel panel-framed start">
          <h2 className="panel-title">Empieza tu colección</h2>
          <p>Elige una expansión y pulsa <strong>+</strong> en cada carta que tengas. Las demás quedarán como pendientes.</p>
          <div className="row"><a className="btn btn-gold" href="#/expansiones">Ver expansiones</a><a className="btn" href="#/buscar">Buscar una carta</a></div>
        </section>
      ) : (
        <>
          <section>
            <div className="panel-head"><h2 className="panel-title">Más cerca de completar</h2><a href="#/expansiones">Todas las expansiones</a></div>
            <div className="sets-grid">{started.map(({ s }) => <SetTile key={s.code} set={s} />)}</div>
          </section>
          <section>
            <div className="panel-head"><h2 className="panel-title">Últimas añadidas</h2><a href="#/coleccion">Mi colección</a></div>
            <div className="card-gallery">{recent.map((i) => <CardTile key={i.card_id} card={i.card} copies={(byCard.get(i.card_id) ?? []).reduce((n, x) => n + x.quantity, 0)} onOpen={setOpen} showSet />)}</div>
          </section>
        </>
      )}
      {open && <CardModal card={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
