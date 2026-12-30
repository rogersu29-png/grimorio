import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { normalize } from "../../lib/cards";
import { cn } from "../../lib/cn";
import type { Forge } from "../../lib/forge/client";
import { levelOptions } from "../../lib/forge/levels";
import type { Mode, Order } from "../../lib/forge/order";
import type { Owned, Ready, Understood } from "../../lib/forge/types";
import { useStore } from "../../lib/store";
import { ColorField } from "../FilterBar";
import { ManaCost } from "../Mana";
import { Button } from "../ui/button";
import { Notice } from "../ui/display";
import { Field, Input, Segmented, SelectField } from "../ui/fields";

export const manaOf = (colors: string) => (colors ? [...colors].map((c) => `{${c}}`).join("") : "{C}");
const AVOID: [string, string][] = [["combos", "Combos"], ["anula", "Contrahechizos"], ["tutor", "Buscar en la biblioteca"], ["barrido", "Limpiar la mesa"], ["turno_extra", "Turnos de más"], ["freno", "Frenar a los demás"], ["control_robo", "Robar cartas del rival"]];
const MODES: Record<Mode, { label: string; about: string }> = {
  mine: { label: "Con mis cartas", about: "Solo con cartas que tienes y no están en un mazo montado. No hay que comprar nada." },
  want: { label: "Uno que quiero", about: "Cuenta con las que ya tienes y te dice cuáles comprar, y en qué orden." },
  shop: { label: "De tienda", about: "Parte de un mazo preconstruido y cambia las cartas que menos rinden." }
};

export const Chip = ({ children, on, onClick, label }: { children: React.ReactNode; on?: boolean; onClick?: () => void; label?: string }) => {
  const look = cn("inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm", on ? "border-primary bg-primary/10" : "border-border text-muted-foreground");
  return onClick ? <button type="button" aria-label={label} className={cn(look, "transition-colors hover:border-input hover:text-foreground active:bg-muted")} onClick={onClick}>{children}</button> : <span className={look}>{children}</span>;
};

/** Un importe en euros, tal como se escribe. */
export const Money = ({ label, value, onValue, hint = "Sin límite" }: { label: string; value: string; onValue: (v: string) => void; hint?: string }) => (
  <Field label={label}><span className="relative block text-foreground"><Input inputMode="decimal" maxLength={8} placeholder={hint} className="pr-8" value={value} onChange={(e) => onValue(e.target.value)} /><span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-muted-foreground" aria-hidden="true">€</span></span></Field>
);

export const StyleField = ({ value, onValue }: { value: string; onValue: (v: string) => void }) => (
  <div className="flex flex-col gap-2 text-sm text-muted-foreground">Estilo<Segmented label="Estilo" value={value} onValue={onValue} options={[{ id: "agresivo", label: "Agresivo" }, { id: "equilibrado", label: "Equilibrado" }, { id: "control", label: "Control" }]} /></div>
);

/** Del 1 al 10. Sin elegir, el mazo sale al nivel que salga. */
export const LevelField = ({ value, onValue }: { value: string; onValue: (v: string) => void }) => (
  <div className="level-field flex flex-col gap-2"><SelectField label="Nivel de mesa" value={value} onValue={onValue} options={levelOptions} /><p className="text-xs text-muted-foreground">Del 1, por gusto al tema, al 10, para competir.</p></div>
);

type Chief = Ready["leads"][number];
/** Buscador de comandantes, en español o en inglés. Con las flechas se elige y con Intro se acepta. */
function LeadField({ leads, value, onValue }: { leads: Chief[]; value: Chief | null; onValue: (c: Chief | null) => void }) {
  const id = useId(), { prefs } = useStore(), [q, setQ] = useState(""), [open, setOpen] = useState(false), [at, setAt] = useState(0);
  const show = (c: Chief) => (prefs.language === "es" ? c.es : c.n);
  const found = useMemo(() => {
    const t = normalize(q.trim());
    if (t.length < 2) return [];
    const rank = (c: Chief) => Math.min(...[c.es, c.n].map((n) => { const k = normalize(n).indexOf(t); return k === 0 ? 0 : k > 0 ? (normalize(n)[k - 1] === " " ? 1 : 2) : 9; }));
    return leads.map((c) => ({ c, r: rank(c) })).filter((x) => x.r < 9).sort((a, b) => a.r - b.r || a.c.i - b.c.i).slice(0, 8).map((x) => x.c);
  }, [q, leads]);
  if (value) return (
    <div className="flex flex-col gap-2 text-sm text-muted-foreground">Comandante
      <span className="lead flex min-h-11 items-center gap-3 rounded-md border border-primary bg-card pl-3 text-base text-foreground"><span className="min-w-0 flex-1 truncate">{show(value)}</span><ManaCost cost={manaOf(value.colors)} className="shrink-0 flex-nowrap" />
        <Button variant="ghost" size="icon" aria-label="Quitar el comandante" onClick={() => { onValue(null); setQ(""); }}><X size={18} strokeWidth={1.75} /></Button></span></div>);
  const pick = (c: Chief | undefined) => { if (c) { onValue(c); setOpen(false); } }, list = open && q.trim().length > 1;
  return (
    <div className="relative">
      <Field label="Comandante"><Input className="text-foreground" role="combobox" aria-expanded={list} aria-controls={id} aria-activedescendant={list && found[at] ? `${id}-${at}` : undefined} autoComplete="off" placeholder="Escribe su nombre" value={q}
        onChange={(e) => { setQ(e.target.value); setAt(0); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => { if (!list) return; if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setAt((n) => (n + (e.key === "ArrowDown" ? 1 : found.length - 1)) % Math.max(1, found.length)); } else if (e.key === "Enter") { e.preventDefault(); pick(found[at]); } else if (e.key === "Escape") setOpen(false); }} /></Field>
      {list && <ul id={id} role="listbox" aria-label="Comandantes" className="absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-auto rounded-md border border-input bg-card p-1 shadow-xl">
        {found.map((c, i) => <li key={c.i} id={`${id}-${i}`} role="option" aria-selected={i === at} className="flex min-h-11 cursor-pointer items-center gap-3 rounded px-3 py-1.5 aria-selected:bg-muted" onPointerDown={(e) => { e.preventDefault(); pick(c); }} onPointerMove={() => setAt(i)}>
          <span className="min-w-0 flex-1"><span className="block truncate">{show(c)}</span>{c.es !== c.n && <span className="block truncate text-xs text-muted-foreground">{prefs.language === "es" ? c.n : c.es}</span>}</span><ManaCost cost={manaOf(c.colors)} className="shrink-0 flex-nowrap text-sm" /></li>)}
        {!found.length && <li className="px-3 py-2.5 text-sm text-muted-foreground">No encuentro ese comandante.</li>}
      </ul>}
    </div>
  );
}

export function ForgeForm({ order: o, onOrder, ready, forge, free, busy, understood, onUnderstood, onSubmit }: {
  order: Order; onOrder: (p: Partial<Order>) => void; ready: Ready; forge: Forge; free: Owned; busy: boolean; understood: Understood | null; onUnderstood: (u: Understood | null) => void; onSubmit: () => void;
}) {
  const mine = useMemo(() => new Set(free.map(([n]) => n)), [free]), owned = useMemo(() => ready.leads.filter((c) => mine.has(c.n)), [ready, mine]), leads = o.mode === "mine" ? owned : ready.leads, lead = leads.find((c) => c.n === o.lead) ?? null;
  const [more, setMore] = useState(!!(o.max || o.avoid.length)), turn = useRef(0), themeName = (k: string) => ready.themes.find((t) => t.key === k)?.name ?? k;
  // Lo escrito se lee cuando se deja de teclear.
  useEffect(() => {
    const now = ++turn.current;
    if (!o.notes.trim()) { onUnderstood(null); return; }
    const t = setTimeout(() => void forge.ask("understand", o.notes).then((u) => { if (now === turn.current) onUnderstood(u); }).catch(() => undefined), 300);
    return () => clearTimeout(t);
  }, [o.notes, forge]);
  const shop = o.mode === "shop", precon = ready.precons.find((p) => p.name === o.precon) ?? ready.precons[0], none = o.mode === "mine" && !owned.length;
  return (
    <form className="forge-form flex flex-col gap-6" onSubmit={(e) => { e.preventDefault(); if (!busy && !none) onSubmit(); }}>
      <div className="flex flex-col gap-2"><Segmented className="modes max-[359px]:[&_button]:text-xs" label="Qué mazo quieres" value={o.mode} onValue={(mode) => onOrder({ mode })} options={(Object.keys(MODES) as Mode[]).map((id) => ({ id, label: MODES[id].label }))} /><p className="text-sm text-muted-foreground">{MODES[o.mode].about}</p></div>
      {none && <Notice good><p>Entre tus cartas libres no hay ningún comandante. Prueba con «Uno que quiero».</p></Notice>}
      {shop ? <SelectField label="Mazo de tienda" value={precon?.name ?? ""} onValue={(v) => onOrder({ precon: v })} options={ready.precons.map((p) => ({ code: p.name, label: `${p.name} (${p.year}), ${p.lead}` }))} /> : <>
        <div className="flex flex-col gap-2">
          <Field label="Cuéntame qué quieres (opcional)"><textarea className="notes min-h-20 w-full rounded-md border border-input bg-card px-3 py-2 text-base text-foreground placeholder:text-muted-foreground" rows={3} maxLength={600} value={o.notes} placeholder={o.mode === "mine" ? "Zombis, sin contrahechizos" : "Zombis, sin contrahechizos, hasta 50 €"} onChange={(e) => onOrder({ notes: e.target.value })} /></Field>
          <div className="understood flex flex-wrap gap-2 empty:hidden" aria-live="polite">{understood?.phrases.map((p) => <Chip key={p} on>{p.replace(/^Tribu: /, "")}</Chip>)}{!!understood?.doubts.length && <p className="w-full text-xs text-muted-foreground">No he sacado nada de: {understood.doubts.join("; ")}.</p>}</div>
        </div>
        <LeadField leads={leads} value={lead} onValue={(c) => onOrder({ lead: c?.n ?? null, ...(c && { colors: [] }) })} />
        {!lead && <div className="flex flex-col gap-2"><ColorField value={o.colors} onValue={(colors) => onOrder({ colors })} /><p className="text-xs text-muted-foreground">Si no tienes un comandante en mente, te propongo varios con esos colores y ese tema.</p></div>}
      </>}
      <div className="flex flex-col gap-2">
        <SelectField label="Tema o tribu" value="" onValue={(k) => { if (k) onOrder({ themes: [...o.themes.filter((x) => x !== k), k].slice(-3) }); }} options={[{ code: "", label: o.themes.length ? "Añadir otro" : "El que pida el comandante" }, ...ready.themes.map((t) => ({ code: t.key, label: t.name }))]} />
        {o.themes.length > 0 && <div className="themes flex flex-wrap gap-2">{o.themes.map((k) => <Chip key={k} on label={`Quitar ${themeName(k)}`} onClick={() => onOrder({ themes: o.themes.filter((x) => x !== k) })}>{themeName(k)}<X size={16} strokeWidth={1.75} aria-hidden="true" /></Chip>)}</div>}
      </div>
      <StyleField value={o.style} onValue={(style) => onOrder({ style })} />
      <LevelField value={o.level} onValue={(level) => onOrder({ level })} />
      {o.mode !== "mine" && <div className="grid grid-cols-2 gap-4"><Money label="Para gastar" value={o.spend} onValue={(spend) => onOrder({ spend })} />
        {shop ? <Field label="Cartas que cambiar"><Input className="text-foreground" inputMode="numeric" maxLength={2} value={o.changes} onChange={(e) => onOrder({ changes: e.target.value.replace(/\D/g, "") })} /></Field> : <Money label="Máximo por carta" value={o.max} onValue={(max) => onOrder({ max })} />}</div>}
      <div className="flex flex-col gap-3">
        <Button variant="ghost" className="-ml-2 self-start px-2" aria-expanded={more} onClick={() => setMore(!more)}><ChevronDown size={18} strokeWidth={1.75} className={cn("transition-transform", more && "rotate-180")} />Mejor sin…</Button>
        {more && <div className="avoid flex flex-wrap gap-2">{AVOID.map(([k, name]) => { const on = o.avoid.includes(k); return <button key={k} type="button" aria-pressed={on} className={cn("min-h-9 rounded-full border px-3 text-sm transition-colors hover:border-input hover:text-foreground active:bg-muted", on ? "border-primary bg-primary/10" : "border-border text-muted-foreground")} onClick={() => onOrder({ avoid: on ? o.avoid.filter((x) => x !== k) : [...o.avoid, k] })}>{name}</button>; })}</div>}
      </div>
      <Button type="submit" className="go" disabled={busy || none}>{busy ? "Un momento…" : shop ? "Mejorar este mazo" : lead ? "Crear el mazo" : "Ver comandantes"}</Button>
    </form>
  );
}
