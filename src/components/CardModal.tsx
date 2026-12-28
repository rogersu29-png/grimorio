import { useEffect, useState } from "react";
import { deleteItem, errorText, fetchOracle, fetchPriceHistory, updateItem, type Card, type Finish, type Item, type Oracle, type PricePoint } from "../lib/api";
import { useStore } from "../lib/store";
import { conditionLabel, defaults, displayName, eur, finishLabel, langLabel, priceFor } from "../lib/cards";
import { CARD_CONDITIONS, CARD_LANGUAGES, FORMAT_LABELS, LEGALITY_LABELS } from "../lib/mtg";
import { IconExternal, IconMinus, IconPlus, IconRefresh, IconTrash, ManaPips, Modal } from "./ui";
import { CardImage, RarityBadge } from "./CardTile";
import { LineChart } from "./LineChart";

const Options = ({ list }: { list: { code: string; label: string }[] }) => <>{list.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}</>;

function ItemEditor({ item }: { item: Item }) {
  const { change, refreshCard, notify } = useStore();
  const [open, setOpen] = useState(false);
  const save = async (patch: Parameters<typeof updateItem>[1]) => {
    try {
      await updateItem(item.id, patch);
      await refreshCard(item.card_id);
    } catch (e) {
      notify(errorText(e), "bronze");
    }
  };
  const remove = async () => {
    try {
      await deleteItem(item.id);
      await refreshCard(item.card_id);
      notify("Copias eliminadas de tu colección.");
    } catch (e) {
      notify(errorText(e), "bronze");
    }
  };
  const unit = priceFor(item.card, item.finish);
  return (
    <li className="copy">
      <div className="copy-main">
        <span className="ledger-text">
          <strong>{finishLabel(item.finish)} · {langLabel(item.language)}</strong>
          <small>{conditionLabel(item.condition)} · {unit === null ? "sin precio" : `${eur(unit)}/ud.`}</small>
        </span>
        <span className="stepper">
          <button type="button" aria-label="Quitar una" onClick={() => void change(item.card, -1, item.finish, item.language, item.condition)}><IconMinus size={15} /></button>
          <span className="mono">{item.quantity}</span>
          <button type="button" aria-label="Añadir una" onClick={() => void change(item.card, 1, item.finish, item.language, item.condition)}><IconPlus size={15} /></button>
        </span>
        <button type="button" className="btn btn-sm" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Cerrar" : "Editar"}</button>
      </div>
      {open && (
        <div className="form-grid copy-form">
          <label className="field">Acabado
            <select value={item.finish} onChange={(e) => void save({ finish: e.target.value as Finish })}>
              <Options list={Array.from(new Set([...item.card.finishes, item.finish])).map((f) => ({ code: f, label: finishLabel(f) }))} />
            </select>
          </label>
          <label className="field">Idioma
            <select value={item.language} onChange={(e) => void save({ language: e.target.value })}><Options list={CARD_LANGUAGES} /></select>
          </label>
          <label className="field">Estado
            <select value={item.condition} onChange={(e) => void save({ condition: e.target.value })}><Options list={CARD_CONDITIONS} /></select>
          </label>
          <label className="field">Precio de compra (€/ud.)
            <input type="number" min={0} step="0.01" inputMode="decimal" defaultValue={item.purchase_price ?? ""}
              onBlur={(e) => { const v = e.target.value === "" ? null : Number(e.target.value); if (v !== item.purchase_price) void save({ purchase_price: v }); }} />
          </label>
          <label className="field">Dónde está
            <input type="text" maxLength={200} placeholder="Archivador rojo, caja 2…" defaultValue={item.location ?? ""}
              onBlur={(e) => { const v = e.target.value.trim() || null; if (v !== item.location) void save({ location: v }); }} />
          </label>
          <label className="field">Notas
            <input type="text" maxLength={2000} defaultValue={item.notes ?? ""}
              onBlur={(e) => { const v = e.target.value.trim() || null; if (v !== item.notes) void save({ notes: v }); }} />
          </label>
          <button type="button" className="btn btn-sm btn-bronze" onClick={() => void remove()}><IconTrash size={14} /> Quitar todas</button>
        </div>
      )}
    </li>
  );
}

export function CardModal({ card, onClose }: { card: Card; onClose: () => void }) {
  const { byCard, change, prefs, setMap } = useStore();
  const mine = byCard.get(card.id) ?? [];
  const d = defaults(card, prefs.language);
  const [face, setFace] = useState<"front" | "back">("front");
  const [finish, setFinish] = useState<Finish>(d.finish);
  const [language, setLanguage] = useState(d.language);
  const [condition, setCondition] = useState("NM");
  const [oracle, setOracle] = useState<Oracle | null>(null);
  const [history, setHistory] = useState<PricePoint[]>([]);

  useEffect(() => {
    let live = true;
    if (card.oracle_id) fetchOracle(card.oracle_id).then((o) => live && setOracle(o)).catch(() => undefined);
    fetchPriceHistory(card.id).then((h) => live && setHistory(h)).catch(() => undefined);
    return () => { live = false; };
  }, [card]);

  const set = setMap.get(card.set_code);
  const chartKey: "eur" | "eur_foil" = card.finishes.includes("nonfoil") ? "eur" : "eur_foil";
  const points = history.flatMap((h) => (h[chartKey] === null ? [] : [{ day: h.day, value: h[chartKey] as number }]));
  const market = card.cardmarket_id
    ? `https://www.cardmarket.com/es/Magic/Products?idProduct=${card.cardmarket_id}`
    : `https://www.cardmarket.com/es/Magic/Products/Search?searchString=${encodeURIComponent(card.name)}`;

  return (
    <Modal title={displayName(card, prefs.language)} subtitle={`${set?.name ?? card.set_code} · #${card.collector_number}`} onClose={onClose}>
      <div className="card-detail-layout">
        <div className="card-detail-art">
          <CardImage card={card} lang={prefs.language} size="large" face={face} />
          {card.has_back && <button type="button" className="btn btn-sm flip" onClick={() => setFace(face === "front" ? "back" : "front")}><IconRefresh size={14} /> Dar la vuelta</button>}
        </div>
        <div className="detail-stack">
          <div className="row">
            <RarityBadge rarity={card.rarity} />
            <ManaPips manaCost={card.mana_cost} />
            <span className="muted">{card.type_line}</span>
          </div>
          <div className="metric-strip">
            {card.finishes.map((f) => (
              <div className="metric-cell" key={f}><span className="metric-label">{finishLabel(f)}</span><span className="metric-value gold">{eur(priceFor(card, f))}</span></div>
            ))}
          </div>

          <section>
            <h3 className="panel-title">Mis copias</h3>
            {mine.length === 0 ? <p className="muted">Todavía no la tienes.</p> : <ul className="copies">{mine.map((i) => <ItemEditor key={i.id} item={i} />)}</ul>}
            <div className="add-row">
              <label className="field">Acabado
                <select value={finish} onChange={(e) => setFinish(e.target.value as Finish)}><Options list={card.finishes.map((f) => ({ code: f, label: finishLabel(f) }))} /></select>
              </label>
              <label className="field">Idioma
                <select value={language} onChange={(e) => setLanguage(e.target.value)}><Options list={CARD_LANGUAGES} /></select>
              </label>
              <label className="field">Estado
                <select value={condition} onChange={(e) => setCondition(e.target.value)}><Options list={CARD_CONDITIONS} /></select>
              </label>
              <button type="button" className="btn btn-emerald" onClick={() => void change(card, 1, finish, language, condition)}><IconPlus size={15} /> Añadir</button>
            </div>
          </section>

          {mine.length > 0 && <section><h3 className="panel-title">Evolución del precio</h3><LineChart points={points} title="Evolución del precio" /></section>}
          {oracle?.oracle_text && <div className="oracle-box">{oracle.oracle_text}</div>}
          {oracle && (
            <div className="row">
              {Object.keys(FORMAT_LABELS).filter((f) => oracle.legalities[f] && oracle.legalities[f] !== "not_legal").map((f) => (
                <span className={`badge ${oracle.legalities[f] === "legal" ? "badge-emerald" : "badge-bronze"}`} key={f}>{FORMAT_LABELS[f]}{oracle.legalities[f] === "legal" ? "" : `: ${LEGALITY_LABELS[oracle.legalities[f]]}`}</span>
              ))}
            </div>
          )}
          <div className="row">
            <a className="btn btn-sm" href={market} target="_blank" rel="noreferrer"><IconExternal size={14} /> Cardmarket</a>
            <a className="btn btn-sm" href={`https://scryfall.com/card/${card.set_code}/${encodeURIComponent(card.collector_number)}`} target="_blank" rel="noreferrer"><IconExternal size={14} /> Scryfall</a>
            {card.artist && <span className="muted">Ilustración: {card.artist}</span>}
          </div>
        </div>
      </div>
    </Modal>
  );
}
