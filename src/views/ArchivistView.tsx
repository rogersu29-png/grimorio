import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ArrowUp, Check, ChevronLeft, CircleSlash, History, Lock, ShieldCheck, Trash2, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { errorText, type Card } from "../lib/api";
import { displayName, finishLabel, groupOf, langLabel, plural, shortDate } from "../lib/cards";
import { BOARD_LABELS, formatLabel, useDecks } from "../lib/decks";
import { useStore } from "../lib/store";
import { answer, type Answer, type Option, type World } from "../lib/archivist/answer";
import { ALL_ON, applyChange, discardChange, fetchChanges, fetchPermissions, savePermissions, undoChange, type Change, type Permissions } from "../lib/archivist/changes";
import { loadTalk, saveTalk, type Exchange } from "../lib/archivist/talk";
import { understand, type Ask } from "../lib/archivist/understand";
import { CardImage } from "../components/CardList";
import { CardPanel, type Stop } from "../components/CardPanel";
import { EyeButton, useOwn } from "../components/Own";
import { Moves, Percent } from "../components/Change";
import { NumberedName, RulesText } from "../components/Mana";
import { Button } from "../components/ui/button";
import { Notice, RowsSkeleton, Skeleton } from "../components/ui/display";
import { SwitchField, Toggle } from "../components/ui/fields";

const time = (iso: string) => new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });

/** Permisos y registro. Se guardan entre pantallas para no volver a esperar. */
const memory: { user: string; can: Permissions | null; changes: Change[] | null } = { user: "", can: null, changes: null };
function useArchive(user: string) {
  if (memory.user !== user) Object.assign(memory, { user, can: null, changes: null });
  const [can, setCan] = useState(memory.can), [changes, setChanges] = useState(memory.changes), [error, setError] = useState<string | null>(null);
  const { reload } = useStore(), { reload: reloadDecks } = useDecks();
  const load = useCallback(async () => {
    try {
      const [p, c] = await Promise.all([fetchPermissions(), fetchChanges()]);
      setCan(memory.can = p); setChanges(memory.changes = c); setError(null);
    } catch (e) { setError(errorText(e)); }
  }, []);
  useEffect(() => void load(), [load]);
  const put = useCallback((c: Change) => setChanges((old) => memory.changes = [c, ...(old ?? []).filter((x) => x.id !== c.id)].sort((a, b) => b.created_at.localeCompare(a.created_at))), []);
  /** Aplica, descarta o deshace, y vuelve a leer lo que haya podido cambiar. */
  const act = useCallback(async (job: (id: string) => Promise<Change>, id: string) => {
    try {
      const c = await job(id);
      if (c.status !== "discarded" && c.status !== "stale") await (c.area === "collection" ? reload() : reloadDecks());
      put(c);
    } catch (e) { toast.error(errorText(e)); void load(); }
  }, [load, put, reload, reloadDecks]);
  const save = useCallback(async (p: Permissions) => {
    const old = memory.can;
    setCan(memory.can = p);
    try { await savePermissions(p); } catch (e) { setCan(memory.can = old); toast.error(errorText(e)); }
  }, []);
  return { can, changes, error, load, put, act, save };
}
type Archive = ReturnType<typeof useArchive>;

export function ArchivistView({ part, userId }: { part: string | null; userId: string }) {
  const archive = useArchive(userId);
  return part === "permisos" ? <PermissionsPage archive={archive} /> : part === "actividad" ? <Activity archive={archive} userId={userId} /> : <Talk archive={archive} userId={userId} />;
}

// ---------- Cambios ----------
const changeTitle = (c: Change) => (c.area === "collection" ? "Tu álbum" : c.area === "deck" ? `Mazo ${c.deck_name}` : "Mazo nuevo");
const STATE = { pending: "Propuesta, sin aplicar", applied: "Hecho", discarded: "Descartado", stale: "No aplicado", undone: "Deshecho" } as const;

function Lines({ c }: { c: Change }) {
  const { prefs, items } = useStore(), { decks } = useDecks();
  if (c.area === "new_deck") return <p className="text-sm"><b className="font-medium">{c.ops[0].name}</b><span className="text-muted-foreground">, {formatLabel(c.ops[0].format).toLowerCase()}, {plural(c.ops[0].cards.reduce((n, x) => n + x.quantity, 0), "carta", "cartas")}</span></p>;
  const known = new Map<string, Card>([...items.map((i) => i.card), ...(decks ?? []).flatMap((d) => d.cards.map((r) => r.card))].map((x) => [x.id, x]));
  const rows = c.area === "collection"
    ? c.ops.map((o) => ({ o, extra: [o.print, o.finish !== "nonfoil" && finishLabel(o.finish).toLowerCase(), langLabel(o.language).toLowerCase()].filter(Boolean).join(", ") }))
    : c.ops.map((o) => ({ o, extra: o.board === "main" ? "" : BOARD_LABELS[o.board] }));
  return <ul>{rows.map(({ o, extra }, i) => { const card = known.get(o.card); return (
    <li key={i} className="flex min-h-11 items-center gap-3 border-b py-1 text-sm last:border-0">
      <span className="min-w-0 flex-1"><span className="block truncate font-medium">{card ? displayName(card, prefs.language) : o.name}</span>{extra && <span className="block truncate text-xs text-muted-foreground">{extra}</span>}</span>
      <span className="number flex items-center gap-2" aria-label={`de ${o.before} a ${o.after}`}><span className="text-muted-foreground">{o.before}</span><ArrowRight size={14} strokeWidth={1.75} className="text-muted-foreground" aria-hidden="true" /><b className="font-semibold">{o.after}</b></span>
    </li>); })}</ul>;
}

function ChangeCard({ c, effects, act }: { c: Change; effects?: string; act: Archive["act"] }) {
  const [busy, setBusy] = useState(false), pending = c.status === "pending", done = c.status === "applied";
  const go = (job: (id: string) => Promise<Change>) => { setBusy(true); void act(job, c.id).finally(() => setBusy(false)); };
  return (
    <section className={`change ${c.status} flex flex-col gap-4 rounded-xl border p-4 ${pending ? "border-primary" : "border-border"}`} aria-label={STATE[c.status]}>
      <header className="flex items-center gap-2 text-sm font-medium">
        {pending ? <span className="size-2 rounded-full bg-primary" aria-hidden="true" /> : done ? <Check size={18} strokeWidth={2} className="text-(--up)" aria-hidden="true" /> : <CircleSlash size={16} strokeWidth={1.75} className="text-muted-foreground" aria-hidden="true" />}
        {STATE[c.status]}{!pending && c.closed_at && `, ${time(c.closed_at)}`}
        <span className="ml-auto truncate pl-2 text-xs font-normal text-muted-foreground">{done && c.deck_id ? <a className="underline underline-offset-4 hover:no-underline" href={`#/mazos/${c.deck_id}`}>{changeTitle(c)}</a> : changeTitle(c)}</span>
      </header>
      <Lines c={c} />
      {c.result && <p className="text-sm text-muted-foreground">{c.result} No he tocado nada. Pídemelo otra vez si lo quieres.</p>}
      {effects && pending && <p className="text-sm text-muted-foreground">{effects}</p>}
      {pending && <div className="flex gap-2"><Button variant="outline" className="flex-1" disabled={busy} onClick={() => go(discardChange)}><X size={18} strokeWidth={1.75} />Descartar</Button><Button className="flex-1" disabled={busy} onClick={() => go(applyChange)}><Check size={18} strokeWidth={1.75} />Aplicar</Button></div>}
      {done && <Button variant="outline" className="self-start" disabled={busy} onClick={() => go(undoChange)}><Undo2 size={18} strokeWidth={1.75} />Deshacer</Button>}
    </section>
  );
}

// ---------- Conversación ----------
const pill = "min-h-11 rounded-full border border-(--edge) bg-(--glass) px-4 py-2 text-left text-sm font-medium text-muted-foreground transition-colors hover:border-input hover:text-foreground active:bg-muted";
const linkCls = "rounded-sm underline underline-offset-4 hover:no-underline";

/** Con los importes ocultos, la respuesta sale igual pero sin las cifras en euros. */
const covered = (a: Answer, cover: (t: string) => string): Answer => ({ ...a, text: cover(a.text), basis: a.basis && cover(a.basis), effects: a.effects && cover(a.effects),
  facts: a.facts?.map((f) => ({ ...f, value: cover(f.value) })), rows: a.rows?.map((r) => ({ ...r, note: cover(r.note), value: r.value && cover(r.value) })) });

function Reply({ a: given, archive, onOption, onOpen, hints }: { a: Answer; archive: Archive; onOption: (o: Option) => void; onOpen: (c: Card, list: Stop[]) => void; hints: React.ReactNode }) {
  const { prefs } = useStore(), { hidden, cover } = useOwn(), a = hidden ? covered(given, cover) : given, change = a.change && (archive.changes?.find((c) => c.id === a.change!.id) ?? a.change);
  return (
    <section className={`answer ${a.kind} flex flex-col gap-3`}>
      <p className="max-w-prose">{a.kind === "tip" && <span className="font-medium text-primary">Sugerencia. </span>}{change && change.status !== "pending" ? { applied: "Aplicado.", discarded: "Descartado. No he cambiado nada.", stale: "No lo he aplicado: los datos han cambiado desde que lo preparé.", undone: "Deshecho. Está como antes.", pending: "" }[change.status] : a.text}</p>
      {a.moves && <Moves amounts cells={a.moves} />}
      {a.facts && <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm [&_dd]:text-right [&_dt]:text-muted-foreground">{a.facts.map((f) => <div key={f.label} className="contents"><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl>}
      {a.body && <p className="max-w-prose leading-7 whitespace-pre-line"><RulesText text={a.body} /></p>}
      {a.rows && a.rows.length > 0 && <ul>{a.rows.map((r, i) => (
        <li key={i} className="border-b last:border-0"><button type="button" className="flex w-full items-center gap-4 rounded-md py-2 text-left transition-colors hover:bg-muted/60 active:bg-muted" onClick={() => onOpen(r.card, a.rows!.map((x) => ({ card: x.card })))}>
          <span className="w-10 shrink-0"><CardImage card={r.card} lang={prefs.language} size="small" /></span>
          <span className="min-w-0 flex-1"><span className="block truncate font-medium"><NumberedName card={r.card} /></span><span className="block text-xs text-muted-foreground">{r.note}</span></span>
          {(r.value || typeof r.pct === "number") && <span className="flex shrink-0 flex-col items-end text-sm font-medium">{r.value}{typeof r.pct === "number" && <Percent value={r.pct} className="text-xs" />}</span>}</button></li>))}</ul>}
      {change && <ChangeCard c={change} effects={a.effects} act={archive.act} />}
      {a.options && <div className="options flex flex-wrap gap-2">{a.options.map((o) => <button key={o.label} type="button" className={pill} onClick={() => onOption(o)}>{o.label}</button>)}</div>}
      {hints}
      {a.links && a.links.length > 0 && <p className="flex flex-wrap gap-x-4 gap-y-2 text-sm">{a.links.map((l) => <a key={l.href + l.label} className={linkCls} href={l.href}>{l.label}</a>)}</p>}
      {hidden && (a.moves || JSON.stringify(a) !== JSON.stringify(given)) && <p className="flex items-center text-sm text-muted-foreground">Tienes los importes ocultos.<EyeButton /></p>}
      {a.basis && <p className="basis max-w-prose text-xs text-muted-foreground">{a.basis}</p>}
    </section>
  );
}

function Talk({ archive, userId }: { archive: Archive; userId: string }) {
  const store = useStore(), deckStore = useDecks(), { decks, status, holds, owned } = deckStore, { items, sets, progress } = store;
  const [talk, setTalk] = useState<Exchange[]>(() => loadTalk(userId)), [text, setText] = useState(""), [open, setOpen] = useState<{ card: Card; list: Stop[] } | null>(null);
  const end = useRef<HTMLDivElement>(null), field = useRef<HTMLInputElement>(null), busy = talk.some((x) => !x.a && !x.error);
  useEffect(() => saveTalk(userId, talk), [talk, userId]);
  // La última pregunta queda arriba, con su respuesta entera debajo.
  const settled = !!talk[talk.length - 1]?.a;
  useEffect(() => { if (talk.length) end.current?.scrollIntoView({ block: "start" }); }, [talk.length, settled]);
  const known = useMemo(() => ({ sets: sets.filter((s) => groupOf(s) !== "tokens").flatMap((s) => [s.name, ...(s.name_en && s.name_en !== s.name ? [s.name_en] : [])].map((name) => ({ code: s.code, name, main: groupOf(s) === "main" }))), decks: (decks ?? []).map((d) => ({ id: d.id, name: d.name })) }), [sets, decks]);

  const run = async (q: string, given?: Ask) => {
    if (busy || !q.trim() || !decks) return;
    const id = `${Date.now()}`, last = [...talk].reverse().find((x) => x.a?.about && x.a.about.intent !== "unknown" && x.a.about.intent !== "help")?.a?.about ?? null;
    setTalk((t) => [...t, { id, q: q.trim(), a: null }]);
    setText("");
    let done: Partial<Exchange>;
    try {
      const world: World = { ...store, decks, status, holds, owned, can: archive.can ?? ALL_ON };
      const a = await answer(given ?? understand(q, { ...known, last }), world);
      if (a.change) archive.put(a.change);
      done = { a };
    } catch (e) { done = { error: errorText(e) }; }
    setTalk((t) => t.map((x) => (x.id === id ? { ...x, ...done } : x)));
  };

  // Ejemplos con cosas suyas: su última expansión y uno de sus mazos.
  const hints = useMemo(() => {
    const code = items.reduce<(typeof items)[0] | null>((a, i) => (!a || i.created_at > a.created_at ? i : a), null)?.card.set_code, set = code && progress.has(code) ? sets.find((s) => s.code === code)?.name : undefined, deck = decks?.[0]?.name;
    return ["¿Cuánto vale mi álbum?", set && `¿Qué me falta de ${set}?`, "Mis cartas más valiosas", "¿Qué repetidas me sobran?", deck && `¿Qué le falta a ${deck}?`, "¿Qué ha subido esta semana?", deck && `¿Qué cartas mías encajan en ${deck}?`].filter((x): x is string => !!x);
  }, [items, progress, sets, decks]);
  const Hints = <div className="hints flex flex-wrap gap-2">{hints.map((q) => <button key={q} type="button" className={pill} onClick={() => void run(q)}>{q}</button>)}</div>;
  const off = archive.can && !archive.can.enabled;

  return (
    <div className="flex min-h-[calc(100dvh-7rem)] flex-col gap-6 md:min-h-[calc(100dvh-4rem)]">
      <div className="flex items-center justify-between gap-2"><h1>Archivista</h1><span className="-mr-2 flex gap-1">
        <Button asChild variant="ghost" size="icon" className="text-foreground" aria-label="Actividad"><a href="#/archivista/actividad"><History size={20} strokeWidth={1.75} /></a></Button>
        <Button asChild variant="ghost" size="icon" className="text-foreground" aria-label="Permisos"><a href="#/archivista/permisos"><ShieldCheck size={20} strokeWidth={1.75} /></a></Button></span></div>
      {archive.error && <Notice>{archive.error}<Button variant="outline" onClick={() => void archive.load()}>Reintentar</Button></Notice>}
      {off ? <p className="text-muted-foreground">El Archivista está desactivado. Puedes activarlo en <a className={`text-foreground ${linkCls}`} href="#/archivista/permisos">Permisos</a>.</p>
        : talk.length === 0 ? <div className="flex max-w-2xl flex-col gap-3"><p className="text-muted-foreground">Contesta con tus cartas, tus mazos y los precios de Cardmarket. No cambia nada sin que lo apruebes.</p><h2 className="section mt-4">Para empezar</h2>{Hints}</div>
        : <div className="talk flex max-w-2xl flex-col gap-6" aria-live="polite">{talk.map((x, i) => (
          <div key={x.id} ref={i === talk.length - 1 ? end : undefined} className={`exchange flex scroll-mt-4 flex-col gap-6 ${i === talk.length - 1 ? "min-h-[calc(100dvh-13rem)] md:min-h-[calc(100dvh-9rem)]" : ""}`}>
            <p className="ask ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-muted px-4 py-2.5 break-words">{x.q}</p>
            {x.error ? <Notice>{x.error}<Button variant="outline" onClick={() => { setTalk((t) => t.filter((y) => y.id !== x.id)); void run(x.q); }}>Reintentar</Button></Notice>
              : !x.a ? <div className="flex flex-col gap-3" role="status" aria-label="Buscando la respuesta"><Skeleton className="h-5 w-2/3" /><Skeleton className="h-5 w-1/2" /></div>
              : <Reply a={x.a} archive={archive} onOpen={(card, list) => setOpen({ card, list })} onOption={(o) => void run(o.label, { ...o.ask, text: o.label })} hints={i === talk.length - 1 && (x.a.about?.intent === "unknown" || x.a.about?.intent === "help") ? Hints : null} />}
          </div>))}</div>}
      {!off && <form className="composer sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 -mx-4 mt-auto bg-linear-to-t from-background via-background/90 to-transparent px-4 pt-6 pb-3 md:bottom-0 md:mx-0 md:max-w-2xl md:px-0 md:pb-6" onSubmit={(e) => { e.preventDefault(); void run(text); field.current?.focus(); }}>
        <label className="flex items-center gap-2 rounded-xl border border-input bg-card py-1 pr-1 pl-4 focus-within:border-primary"><span className="sr-only">Pregunta al Archivista</span>
          <input ref={field} className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground" placeholder="Pregunta por tus cartas" maxLength={300} enterKeyHint="send" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
          <Button type="submit" size="icon" aria-label="Preguntar" disabled={!text.trim() || busy || !decks}><ArrowUp size={20} strokeWidth={2} /></Button></label>
      </form>}
      {open && <CardPanel card={open.card} list={open.list} onClose={() => setOpen(null)} />}
    </div>
  );
}

// ---------- Permisos y actividad ----------
const Back = ({ title }: { title: string }) => (
  <header className="flex flex-col gap-4"><a href="#/archivista" className="-ml-2 inline-flex h-11 items-center gap-1 self-start rounded-md px-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground active:bg-muted"><ChevronLeft size={20} strokeWidth={1.75} />Archivista</a>
    <h1 className="named text-2xl leading-8 md:text-4xl md:leading-11">{title}</h1></header>
);

const ZONES: { name: string; read: keyof Permissions; propose?: keyof Permissions }[] = [
  { name: "Catálogo y expansiones", read: "read_catalog" }, { name: "Precios e histórico", read: "read_prices" },
  { name: "Álbum", read: "read_collection", propose: "propose_collection" }, { name: "Mazos", read: "read_decks", propose: "propose_decks" }
];
function PermissionsPage({ archive: { can, error, load, save } }: { archive: Archive }) {
  const na = <span className="text-muted-foreground" aria-label="No aplica">—</span>;
  return (
    <div className="flex max-w-2xl flex-col gap-6"><Back title="Permisos" />
      {error && <Notice>{error}<Button variant="outline" onClick={() => void load()}>Reintentar</Button></Notice>}
      {!can ? !error && <RowsSkeleton rows={5} /> : <>
        <SwitchField label="Archivista activado" checked={can.enabled} onChecked={(enabled) => void save({ ...can, enabled })} />
        <table className="permissions w-full text-sm [&_td]:h-14 [&_td:not(:first-child)]:text-center [&_th]:py-2 [&_th]:text-xs [&_th]:font-normal [&_thead_th]:text-muted-foreground">
          <thead><tr className="border-b"><th scope="col" className="text-left">Zona</th><th scope="col">Consultar</th><th scope="col">Proponer</th><th scope="col">Ejecutar</th></tr></thead>
          <tbody>{ZONES.map((z) => (
            <tr key={z.name} className="border-b last:border-0"><th scope="row" className="text-left text-sm! font-medium!">{z.name}</th>
              <td><Toggle label={`Consultar ${z.name}`} disabled={!can.enabled} checked={can[z.read]} onChecked={(v) => void save({ ...can, [z.read]: v, ...(z.propose && !v ? { [z.propose]: false } : {}) })} /></td>
              <td>{z.propose ? <Toggle label={`Proponer cambios en ${z.name}`} disabled={!can.enabled || !can[z.read]} checked={can[z.propose]} onChecked={(v) => void save({ ...can, [z.propose!]: v })} /> : na}</td>
              <td>{z.propose ? <span className="text-muted-foreground">No</span> : na}</td></tr>))}</tbody>
        </table>
        <dl className="flex flex-col gap-3 text-sm [&_dd]:text-muted-foreground [&_dt]:font-medium">
          <div><dt>Consultar</dt><dd>Lee y calcula. No cambia nada.</dd></div><div><dt>Proponer</dt><dd>Prepara un cambio. Se aplica cuando pulsas «Aplicar».</dd></div>
          <div><dt className="flex items-center gap-2"><Lock size={14} strokeWidth={1.75} aria-hidden="true" />Ejecutar</dt><dd>Aplicaría el cambio con solo decírselo. No está disponible.</dd></div></dl>
        <p className="rounded-xl border px-4 py-3 text-sm text-muted-foreground">Nunca puede borrar tus mazos, tocar precios ni quitar cartas con coste, sitio o notas.</p>
      </>}
    </div>
  );
}

function Activity({ archive, userId }: { archive: Archive; userId: string }) {
  const { changes, error, load, act } = archive, [talks, setTalks] = useState(() => loadTalk(userId).length);
  const days = useMemo(() => { const m = new Map<string, Change[]>(); for (const c of changes ?? []) { const d = new Date(c.created_at).toLocaleDateString("sv-SE"); m.set(d, [...(m.get(d) ?? []), c]); } return [...m]; }, [changes]);
  const today = new Date().toLocaleDateString("sv-SE");
  return (
    <div className="flex max-w-2xl flex-col gap-6"><Back title="Actividad" />
      {error && <Notice>{error}<Button variant="outline" onClick={() => void load()}>Reintentar</Button></Notice>}
      {!changes ? !error && <RowsSkeleton rows={4} /> : changes.length === 0 ? <p className="text-muted-foreground">Aún no ha propuesto ningún cambio. Prueba a pedirle: «Añade 2 cartas a un mazo».</p>
        : days.map(([d, l]) => <section key={d} className="flex flex-col gap-4"><h2>{d === today ? "Hoy" : shortDate(d)}</h2>{l.map((c) => <ChangeCard key={c.id} c={c} act={act} />)}</section>)}
      <div className="flex flex-col items-start gap-3 border-t pt-6 text-sm text-muted-foreground"><p>Aquí solo se guardan los cambios. La conversación se queda en este dispositivo.</p>
        <Button variant="outline" disabled={!talks} onClick={() => { saveTalk(userId, []); setTalks(0); toast("Conversación borrada"); }}><Trash2 size={18} strokeWidth={1.75} />Borrar la conversación</Button></div>
    </div>
  );
}
