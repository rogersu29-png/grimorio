import { useEffect, useRef, useState } from "react";
import { ChevronLeft, FolderPlus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { errorText } from "../lib/api";
import { shortDate } from "../lib/cards";
import { cn } from "../lib/cn";
import { useDecks, type ListCard } from "../lib/decks";
import { CARDS_DAY, FIRST_BYTES, cardsNamed, useForge, useFree } from "../lib/forge/client";
import { NO_TWEAK, colorsOf, firstOrder, keepOrder, leadOf, readOrder, session, wishOf, type Order, type Tweak } from "../lib/forge/order";
import type { Improved, Made, Placed, Understood } from "../lib/forge/types";
import { useStore } from "../lib/store";
import { ForgeForm } from "../components/forge/Form";
import { Leads, MadeResult, ResultSkeleton, SwapsResult } from "../components/forge/Results";
import { Button } from "../components/ui/button";
import { Empty, Notice, Progress, RowsSkeleton } from "../components/ui/display";

const mb = (n: number) => (n / 1e6).toFixed(1).replace(".", ",");
/** La primera vez descarga las cartas analizadas; después, se abre al momento. */
export const Opening = ({ bytes, error, retry }: { bytes: number; error: string | null; retry: () => void }) => error ? <Notice>{error}<Button variant="outline" onClick={retry}>Reintentar</Button></Notice>
  : <div className="opening flex flex-col gap-6"><div className="flex flex-col gap-2"><p className="text-sm text-muted-foreground" role="status">{bytes < FIRST_BYTES ? `Preparando las cartas: ${mb(bytes)} de ${mb(FIRST_BYTES)} MB` : "Preparando las cartas"}</p><Progress pct={(bytes / FIRST_BYTES) * 100} label="Descarga de las cartas" /></div><RowsSkeleton rows={4} /></div>;

const back = "-ml-2 inline-flex h-11 items-center gap-1 self-start rounded-md px-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground active:bg-muted";
export const BackLink = ({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) => <a href={href} className={cn(back, className)}><ChevronLeft size={20} strokeWidth={1.75} />{children}</a>;

/** Las cartas de un resultado, listas para guardarse como mazo. «lost»: las que Grimorio no encuentra. */
export async function toList(cards: Placed[], mine: Map<string, string>): Promise<{ list: ListCard[]; lost: string[] }> {
  const found = await cardsNamed(cards.map((c) => c.n)), lost: string[] = [];
  const list = cards.flatMap((c): ListCard[] => { const card = found.get(c.n); if (!card) { lost.push(c.n); return []; } return [{ card: mine.get(card.oracle_id ?? card.id) ?? card.id, board: c.use === "comandante" ? "commander" : "main", quantity: c.copies, pinned: false }]; });
  return { list, lost };
}
/** Qué edición se tiene de cada carta. */
export function useMine() { const { items } = useStore(); return () => new Map(items.map((i) => [i.card.oracle_id ?? i.card.id, i.card_id])); }

/** Crear un mazo de Commander: se pide, se elige comandante si hace falta y sale entero, con el porqué de cada carta. */
export function ForgeView({ part }: { part: string | null }) {
  const { forge, ready, bytes, error, retry } = useForge(), free = useFree(), { create } = useDecks(), { prefs } = useStore(), mine = useMine();
  const [first] = useState(firstOrder), [order, setOrder] = useState(readOrder), [understood, setUnderstood] = useState<Understood | null>(null), [busy, setBusy] = useState(false), [saving, setSaving] = useState(false), [failed, setFailed] = useState<string | null>(null);
  const [leads, setLeads] = useState(session.leads), [result, setResult] = useState(session.result), [tweak, setTweak] = useState(session.tweak), [saved, setSaved] = useState(session.saved), run = useRef(0);
  useEffect(() => { keepOrder(order); }, [order]);
  useEffect(() => { Object.assign(session, { leads, result, tweak, saved }); }, [leads, result, tweak, saved]);
  // La primera vez, si no se tiene ningún comandante, se empieza por el camino que sí se puede andar.
  useEffect(() => { if (first && ready && !ready.leads.some((c) => free.some(([n]) => n === c.n))) setOrder((o) => (o.mode === "mine" ? { ...o, mode: "want" } : o)); }, [ready]);
  // Sin nada que enseñar (por ejemplo, al volver a abrir la app en esa dirección), se empieza por lo que se pide.
  const nothing = part === "mazo" ? !result : part === "comandantes" ? !leads : false;
  useEffect(() => { if (nothing && !busy && !failed) window.location.replace("#/crear"); }, [nothing, busy, failed]);
  const at = part === "mazo" || part === "comandantes" ? part : null, go = (to: string) => { if (window.location.hash !== `#/crear/${to}`) window.location.hash = `#/crear/${to}`; else if (window.innerWidth >= 1024) return; window.scrollTo(0, 0); };

  const attempt = async (job: () => Promise<void>) => {
    const now = ++run.current;
    setBusy(true); setFailed(null);
    try { await job(); } catch (e) { if (now === run.current) setFailed(errorText(e)); }
    if (now === run.current) setBusy(false);
  };
  const compute = (o: Order, t: Tweak, understoodNow = understood) => {
    if (!forge || !ready) return;
    const now = run.current + 1, wish = wishOf(o, understoodNow, t), lead = leadOf(o, ready), ok = () => run.current === now;
    setTweak(t); setSaved(null);
    void attempt(async () => {
      let z: Made | Improved;
      if (o.mode === "shop") {
        const pre = ready.precons.find((p) => p.name === o.precon) ?? ready.precons[0], r = await forge.ask("improve", { from: { precon: pre.id }, wish, owned: free, changes: Math.min(40, Number(o.changes) || 10) });
        if (r.kind === "no-lead") throw new Error("Ese mazo no tiene comandante.");
        z = r;
      } else z = await forge.ask("make", { lead: lead!.i, wish, owned: free });
      if (ok()) setResult(z);
    });
  };
  const submit = async () => {
    if (!forge || !ready) return;
    // Lo escrito puede no haberse leído todavía: se lee ahora.
    const u = order.mode !== "shop" && order.notes.trim() ? await forge.ask("understand", order.notes).catch(() => understood) : null, lead = leadOf(order, ready);
    setUnderstood(u);
    if (order.mode === "shop" || (lead && (order.mode !== "mine" || free.some(([n]) => n === lead.n)))) { setResult(null); compute(order, NO_TWEAK, u); go("mazo"); return; }
    setLeads(null); go("comandantes");
    const now = run.current + 1;
    void attempt(async () => { const l = await forge.ask("leads", { colors: colorsOf(order, u), wish: wishOf(order, u, NO_TWEAK), owned: free }); if (run.current === now) setLeads(l); });
  };
  const change = (o: Order) => { setOrder(o); return o; };
  const store = async () => {
    if (!result) return;
    setSaving(true);
    try {
      const { list, lost } = await toList(result.cards, mine()), first = result.chiefs[0], name = (prefs.language === "es" ? first.es : first.n).split(" // ")[0], shop = order.mode === "shop", themes = result.themes.map((t) => t.name).join(", ");
      const id = await create(shop ? `${order.precon || ready?.precons[0].name}, mejorado` : name, "commander", list, { plan: order.mode === "mine" ? "own" : "want", about: `Hecho con Grimorio${themes && `. Va de: ${themes}`}.` });
      if (!id) return;
      setSaved(id); session.saved = id;
      if (lost.length) toast.error(`No encuentro ${lost.length === 1 ? lost[0] : `${lost.length} cartas (${lost.slice(0, 3).join(", ")}…)`}: el mazo se ha guardado sin ${lost.length === 1 ? "ella" : "ellas"}.`);
      window.location.hash = `#/mazos/${id}`;
    } catch (e) { toast.error(errorText(e)); } finally { setSaving(false); }
  };
  const noCombos = order.avoid.includes("combos") || !!understood?.noCombos, tune = (f: (t: Tweak) => Tweak) => compute(order, f(tweak));

  return (
    <div className="forge flex flex-col gap-6">
      <BackLink href="#/mazos" className={cn(at && "max-lg:hidden")}>Mazos</BackLink>
      {at && <BackLink href="#/crear" className="-mb-2 lg:hidden">Cambiar lo que pido</BackLink>}
      <header className={cn("flex flex-col gap-2", at && "max-lg:hidden")}><h1>Crear un mazo</h1><p className="max-w-prose text-sm text-muted-foreground">Commander, cien cartas. {ready && !ready.fresh && `No he podido leer los precios de hoy: uso los del ${shortDate(CARDS_DAY)}. `}Las cartas que han salido después del {shortDate(CARDS_DAY)} no se proponen.</p></header>
      {!ready || !forge ? <Opening bytes={bytes} error={error} retry={retry} /> : (
        <div className="lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start lg:gap-12">
          <div className={cn(at && "hidden lg:block")}><ForgeForm order={order} onOrder={(p) => setOrder((o) => ({ ...o, ...p }))} ready={ready} forge={forge} free={free} busy={busy} understood={understood} onUnderstood={setUnderstood} onSubmit={() => void submit()} /></div>
          <div className={cn("min-w-0", !at && "hidden lg:block")}>
            {failed && <Notice>{failed}<Button variant="outline" onClick={() => void submit()}>Reintentar</Button></Notice>}
            {!failed && at === "comandantes" && (leads ? <Leads list={leads} onPick={(l) => { setResult(null); compute(change({ ...order, lead: l.n }), NO_TWEAK); go("mazo"); }} /> : <ResultSkeleton />)}
            {!failed && at === "mazo" && (!result ? <ResultSkeleton /> : result.kind === "made"
              ? <MadeResult key={result.chiefs[0].i} made={result} forge={forge} busy={busy || saving} noCombos={noCombos} saved={saved} onSave={() => void store()} onTheme={(k) => compute(change({ ...order, themes: [...order.themes, k].slice(-3) }), { ...tweak, keep: [] })} onAgain={() => compute(order, { ...tweak, keep: [], seed: 1 + Math.floor(Math.random() * 1e6) })} onTweak={tune} />
              : <SwapsResult improved={result} forge={forge} busy={busy || saving} noCombos={noCombos} tweak={tweak} onTweak={tune}>{saved ? <Button asChild className="grow sm:grow-0"><a href={`#/mazos/${saved}`}>Abrir el mazo guardado</a></Button> : <Button className="save grow sm:grow-0" disabled={busy || saving} onClick={() => void store()}><FolderPlus size={18} strokeWidth={1.75} />Guardar en mis mazos</Button>}</SwapsResult>)}
            {!at && <Empty icon={<Sparkles size={32} strokeWidth={1.5} />} title="Aquí saldrá tu mazo" text="Las cien cartas, por qué va cada una, lo que ya tienes y lo que falta por comprar." />}
          </div>
        </div>
      )}
    </div>
  );
}
