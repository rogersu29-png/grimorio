import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronRight, Download, FileUp, History } from "lucide-react";
import { toast } from "sonner";
import { errorText } from "../lib/api";
import { copiesIn, fetchBackups, isLate, makeBackup, prefChanges, readFile, restore, saveFile, type Backup, type Changes, type Source } from "../lib/backups";
import { dateTime, num, plural, shortDate } from "../lib/cards";
import { useDecks } from "../lib/decks";
import { useStore } from "../lib/store";
import { Button } from "./ui/button";
import { Notice, Skeleton } from "./ui/display";
import { Panel } from "./ui/panel";

const day = (iso: string) => new Date(iso).toLocaleDateString("sv-SE");
const holds = (copies: number, decks: number) => `${plural(copies, "carta", "cartas")} y ${plural(decks, "mazo", "mazos")}`;
/** «Hoy, 4:35» o el día entero. */
const when = (iso: string) => (day(iso) === day(new Date().toISOString()) ? `hoy, ${new Date(iso).toLocaleTimeString("es-ES", { hour: "numeric", minute: "2-digit" })}` : dateTime(iso));

export function BackupSection() {
  const { prefs } = useStore();
  const [list, setList] = useState<Backup[] | null>(null), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false), [open, setOpen] = useState(false);
  const load = useCallback(() => fetchBackups().then((l) => { setList(l); setError(null); }).catch((e) => setError(errorText(e))), []);
  useEffect(() => void load(), [load]);
  const last = list?.find((b) => b.kind === "daily");
  const download = async () => {
    setBusy(true);
    try {
      const f = await makeBackup(prefs);
      saveFile(f);
      toast(`Copia descargada: ${holds(copiesIn(f), f.decks.length)}`);
    } catch (e) { toast.error(errorText(e)); }
    setBusy(false);
  };
  return (
    <>
      {error ? <Notice>{error}<Button variant="outline" onClick={() => void load()}>Reintentar</Button></Notice>
        : !list ? <div className="flex flex-col gap-2" role="status" aria-label="Cargando"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-4 w-1/2" /></div>
          : <p className="backup-last text-sm text-muted-foreground">{last ? <>Última copia automática: <span className="text-foreground">{when(last.checked_at)}</span>, con {holds(last.copies, last.decks)}.</> : "La primera copia automática se guarda esta noche."} Se hace una cada día y se conservan 30 días.</p>}
      {last && isLate(last.checked_at) && <Notice>Las copias automáticas llevan más de dos días sin hacerse. Descarga una ahora para no perder nada.</Notice>}
      <p className="text-sm text-muted-foreground">Descarga también una de vez en cuando y guárdala en otro sitio: te sirve aunque pierdas la cuenta.</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={busy} onClick={() => void download()}><Download size={18} strokeWidth={1.75} />{busy ? "Preparando…" : "Descargar copia"}</Button>
        <Button variant="outline" onClick={() => setOpen(true)}><History size={18} strokeWidth={1.75} />Restaurar</Button>
      </div>
      {open && <RestorePanel list={list ?? []} onClose={() => { setOpen(false); void load(); }} />}
    </>
  );
}

interface Pick { from: Source; name: string }
function RestorePanel({ list, onClose }: { list: Backup[]; onClose: () => void }) {
  const { prefs, setPrefs, reload } = useStore(), decks = useDecks();
  const [pick, setPick] = useState<Pick | null>(null), [changes, setChanges] = useState<Changes | null>(null), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const extra = pick && prefChanges(pick.from, prefs), nothing = changes?.same && !extra;

  const look = async (p: Pick) => {
    setPick(p); setChanges(null); setError(null);
    try { setChanges(await restore(p.from, false)); } catch (e) { setError(errorText(e)); }
  };
  const choose = async (file: File | undefined) => {
    if (!file) return;
    try {
      const f = await readFile(file);
      void look({ from: { file: f }, name: f.made_at && !Number.isNaN(Date.parse(f.made_at)) ? shortDate(day(f.made_at)) : file.name });
    } catch (e) { setError(errorText(e)); }
  };
  const refresh = () => Promise.all([reload(), decks.reload()]);
  const undo = async (saved: string | null, before: typeof prefs) => {
    try {
      if (saved) await restore({ id: saved }, true);
      setPrefs(before);
      await refresh();
      toast("Todo vuelve a estar como antes");
    } catch (e) { toast.error(errorText(e)); }
  };
  const apply = async () => {
    if (!pick) return;
    setBusy(true); setError(null);
    const before = prefs;
    let saved: string | null = null;
    try {
      try { saved = (await restore(pick.from, true)).saved; } catch (e) {
        // Puede que se haya restaurado y solo se haya perdido la respuesta: se comprueba antes de decir que ha fallado.
        const now = await restore(pick.from, false).catch(() => null);
        if (!now?.same) throw e;
      }
      if (extra) setPrefs(extra);
      await refresh();
      window.history.back();
      toast("Copia restaurada", { duration: 12_000, position: "top-center", action: { label: "Deshacer", onClick: () => void undo(saved, before) } });
    } catch (e) { setError(errorText(e)); }
    setBusy(false);
  };

  if (pick) return (
    <Panel title={`Copia del ${pick.name}`} description={nothing ? undefined : "Todavía no ha cambiado nada."} onClose={onClose}
      footer={<><Button variant="outline" className="flex-1" disabled={busy} onClick={() => { setPick(null); setChanges(null); setError(null); }}>Elegir otra</Button>{changes && !nothing && <Button className="flex-1" disabled={busy} onClick={() => void apply()}>{busy ? "Restaurando…" : "Restaurar"}</Button>}</>}>
      <div className="restore flex flex-col gap-6">
        {error && <Notice>{error}{!changes && <Button variant="outline" onClick={() => void look(pick)}>Reintentar</Button>}</Notice>}
        {changes && <Lost c={changes} />}
        {!changes ? !error && <div className="flex flex-col gap-3" role="status" aria-label="Comparando con lo que tienes"><Skeleton className="h-5 w-2/3" /><Skeleton className="h-5 w-1/2" /><Skeleton className="h-5 w-3/5" /></div>
          : nothing ? <p className="text-sm text-muted-foreground">{changes.lost ? "Lo demás es" : "Es"} igual que lo que tienes ahora. No hay nada que restaurar.</p>
            : <><Summary c={changes} prefs={!!extra} language={prefs.language} /><p className="border-t pt-4 text-sm text-muted-foreground">Antes se guarda una copia de cómo está todo ahora, por si quieres volver.</p></>}
      </div>
    </Panel>
  );
  return (
    <Panel title="Restaurar una copia" description="Primero verás qué cambia. Nada se toca hasta que lo confirmes." onClose={onClose}>
      <div className="flex flex-col gap-6">
        {error && <Notice>{error}</Notice>}
        <input ref={input} type="file" accept=".json,application/json" className="hidden" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
        <Button variant="outline" onClick={() => input.current?.click()}><FileUp size={18} strokeWidth={1.75} />Elegir un archivo</Button>
        <section className="flex flex-col gap-2"><h2 className="text-base">Copias guardadas</h2>
          {list.length === 0 ? <p className="text-sm text-muted-foreground">Todavía no hay ninguna.</p>
            : <ul className="backups">{list.map((b) => (
              <li key={b.id} className="border-b last:border-0"><button type="button" onClick={() => void look({ from: { id: b.id }, name: dateTime(b.made_at) })} className="flex min-h-14 w-full items-center gap-3 rounded-md px-1 py-2 text-left transition-colors hover:bg-muted/60 active:bg-muted">
                <span className="min-w-0 flex-1"><span className="block text-sm font-medium first-letter:uppercase">{when(b.made_at)}</span><span className="block text-xs text-muted-foreground">{holds(b.copies, b.decks)}{b.kind === "before" ? ". Antes de restaurar" : day(b.checked_at) !== day(b.made_at) ? `. Sin cambios hasta el ${shortDate(day(b.checked_at))}` : ""}</span></span>
                <ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-muted-foreground" aria-hidden="true" /></button></li>))}</ul>}
        </section>
      </div>
    </Panel>
  );
}

const Lost = ({ c }: { c: Changes }) => c.lost > 0 && <Notice>{c.lost === 1 ? "Una carta de la copia ya no está en el catálogo y se queda fuera" : `${num(c.lost)} cartas de la copia ya no están en el catálogo y se quedan fuera`}: {few(c.lost_names)}.</Notice>;
/** Cinco nombres como mucho. */
const few = (l: string[]) => `${l.slice(0, 5).join(", ")}${l.length > 5 ? "…" : ""}`;
function Summary({ c, prefs, language }: { c: Changes; prefs: boolean; language: string }) {
  const names = (l: Changes["cards"]["gains"]) => few(l.map((x) => `${(language === "es" && x.name_es) || x.name}${x.n > 1 ? ` (${num(x.n)})` : ""}`));
  const rows: [string, string, React.ReactNode[]][] = [
    ["Cartas", c.cards.now === c.cards.after ? plural(c.cards.now, "carta", "cartas") : `Tienes ${num(c.cards.now)}, quedarán ${num(c.cards.after)}`, [
      c.cards.gain > 0 && <><b>{c.cards.gain === 1 ? "Vuelve 1" : `Vuelven ${num(c.cards.gain)}`}:</b> {names(c.cards.gains)}</>, c.cards.loss > 0 && <><b className="text-(--down)">{c.cards.loss === 1 ? "Se quita 1" : `Se quitan ${num(c.cards.loss)}`}:</b> {names(c.cards.losses)}</>,
      c.cards.moved > 0 && <>En {plural(c.cards.moved, "copia cambia", "copias cambian")} el coste, el sitio o las notas.</>]],
    ["Mazos", c.decks.now === c.decks.after ? plural(c.decks.now, "mazo", "mazos") : `Tienes ${num(c.decks.now)}, quedarán ${num(c.decks.after)}`, [
      c.decks.new.length > 0 && <><b>{c.decks.new.length === 1 ? "Vuelve" : "Vuelven"}:</b> {few(c.decks.new)}</>, c.decks.gone.length > 0 && <><b className="text-(--down)">{c.decks.gone.length === 1 ? "Se borra" : "Se borran"}:</b> {few(c.decks.gone)}</>, c.decks.changed.length > 0 && <><b>{c.decks.changed.length === 1 ? "Cambia" : "Cambian"}:</b> {few(c.decks.changed)}</>]],
    ["Mercado", "", [c.follows > 0 && <>En Siguiendo {c.follows === 1 ? "cambia 1 carta" : `cambian ${num(c.follows)} cartas`}.</>]],
    ["Ajustes", "", [prefs && <>El color, el idioma y las vistas de este dispositivo quedan como en la copia.</>]]
  ];
  return (
    <>
      {rows.map(([title, head, l]) => { const what = l.filter(Boolean); return what.length > 0 && (
        <section key={title} className="flex flex-col gap-1 text-sm"><h2 className="text-base">{title}</h2>{head && <p className="text-muted-foreground">{head}</p>}{what.map((x, i) => <p key={i} className="[&_b]:font-medium">{x}</p>)}</section>); })}
    </>
  );
}
