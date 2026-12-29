import { useEffect, useMemo, useState } from "react";
import { ChevronRight, ExternalLink, Shuffle } from "lucide-react";
import type { Card, Finish } from "../lib/api";
import { backupLate } from "../lib/backups";
import { copiesOf, coverUrl, dateTime, displayName, eur, groupOf, itemValue, num, plural, priceFor, shortDate, totalVariation } from "../lib/cards";
import { cn } from "../lib/cn";
import { artUrl } from "../lib/decks";
import { reached, useFollows } from "../lib/follows";
import { fetchMovers, fetchNews, fetchTournaments, FORMATS, SOURCES, STORES, useLoaded, type Headline, type Mover, type Tournament } from "../lib/portal";
import { useStore } from "../lib/store";
import { daysBetween, inPeriod, madridToday, moveOf } from "../lib/value";
import { CardPanel, type Stop } from "../components/CardPanel";
import { setHref } from "../components/SetRow";
import { EyeButton, useOwn } from "../components/Own";
import { TopActions } from "../components/TopActions";
import { Button } from "../components/ui/button";
import { Notice, Skeleton } from "../components/ui/display";
import { Chips, Segmented } from "../components/ui/fields";

type Open = (card: Card, finish: Finish, list: Stop[]) => void;
const pct = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${num(Math.abs(Math.round(n * 10) / 10))} %`;
const Move = ({ v, className }: { v: number; className?: string }) => <span className={cn("whitespace-nowrap", v > 0 ? "text-(--up)" : v < 0 ? "text-(--down)" : "text-muted-foreground", className)}>{v !== 0 && <span aria-hidden="true">{v > 0 ? "▲ " : "▼ "}</span>}{pct(v)}</span>;
const ROW = "rounded-md transition-colors hover:bg-muted/60 active:bg-muted";
const out = { target: "_blank", rel: "noopener noreferrer" } as const;
const Out = ({ className }: { className?: string }) => <><ExternalLink size={16} strokeWidth={1.75} className={cn("shrink-0 text-muted-foreground", className)} aria-hidden="true" /><span className="sr-only">(se abre en otra página)</span></>;

function Block({ title, href, more, className, children }: { title: string; href?: string; more?: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={cn("flex min-w-0 flex-col gap-3", className)}>
      <div className="flex min-h-11 items-center justify-between gap-4"><h2 className="section">{title}</h2>
        {href && <a href={href} className="-mr-2 inline-flex h-11 shrink-0 items-center gap-1 rounded-md px-2 text-sm text-muted-foreground transition-colors hover:text-foreground active:bg-muted">{more}<ChevronRight size={16} strokeWidth={1.75} /></a>}</div>
      {children}
    </section>
  );
}
const Lines = ({ rows, className }: { rows: number; className: string }) => <div className="flex flex-col gap-3" role="status" aria-label="Cargando">{Array.from({ length: rows }, (_, i) => <Skeleton key={i} className={className} />)}</div>;
const Failed = ({ error, run }: { error: string; run: () => Promise<void> }) => <Notice>{error}<Button variant="outline" onClick={() => void run()}>Reintentar</Button></Notice>;
const Art = ({ card, className }: { card: Card; className: string }) => { const src = artUrl(card); return <span className={cn("block shrink-0 overflow-hidden bg-muted", className)}>{src && <img src={src} alt="" loading="lazy" decoding="async" className="size-full object-cover" title={card.artist ? `Ilustración de ${card.artist}` : undefined} />}</span>; };

/** Valor, cambio y la línea de los últimos 30 días. Lleva al detalle. */
function MyCollection() {
  const { items, valuation, byCard, refs } = useStore(), own = useOwn();
  if (!items.length) return (
    <section className="mine glass flex flex-col items-start gap-4 rounded-2xl p-5"><div><h2>Tu colección está vacía</h2><p className="mt-1 text-sm text-muted-foreground">Añade tus cartas y verás aquí cuánto valen y cómo cambian.</p></div>
      <div className="flex flex-wrap gap-2"><Button asChild><a href="#/coleccion">Ver expansiones</a></Button><Button asChild variant="outline"><a href="#/escanear">Escanear</a></Button></div></section>
  );
  const total = items.reduce((n, i) => n + itemValue(i), 0), { points, full } = inPeriod(valuation, "30"), move = moveOf(points), daily = move ? null : totalVariation(items, refs);
  const v = points.map((p) => p.value), lo = Math.min(...v), hi = Math.max(...v), flat = hi === lo;
  const line = v.map((y, i) => `${i ? "L" : "M"}${((i / Math.max(1, v.length - 1)) * 200).toFixed(1)} ${flat ? 24 : (44 - ((y - lo) / (hi - lo)) * 40).toFixed(1)}`).join("");
  const change = move ? { v: move.pct * 100, since: full ? "en 30 días" : `desde el ${shortDate(points[0].day)}` } : daily ? { v: (daily.now / daily.prev - 1) * 100, since: `desde el ${shortDate(daily.since)}` } : null;
  return (
    <div className="mine relative">
    <a href="#/coleccion/valor" className="glass flex items-center gap-5 rounded-2xl px-5 py-4 transition-colors hover:border-input active:bg-muted">
      <span className="flex shrink-0 flex-col"><span className="text-xs text-muted-foreground">Tu colección</span><strong className="text-3xl leading-10 font-semibold tracking-tight">{own.eur(total)}</strong>
        <span className="text-sm">{change ? <><Move v={change.v} /> <span className="text-muted-foreground">{change.since}</span></> : <span className="text-muted-foreground">Mañana verás el primer cambio</span>}</span></span>
      {v.length > 1 ? <svg viewBox="0 0 200 48" preserveAspectRatio="none" className="h-14 min-w-0 flex-1" aria-hidden="true"><path d={`${line}L200 48L0 48Z`} fill="var(--primary)" fillOpacity=".08" /><path d={line} fill="none" stroke="var(--primary)" strokeWidth="1.75" vectorEffect="non-scaling-stroke" strokeLinejoin="round" /></svg> : <span className="flex-1" />}
      <span className={cn("shrink-0 flex-col", v.length > 1 ? "hidden sm:flex" : "flex")}><span className="text-xs text-muted-foreground">Cartas</span><strong className="text-xl leading-7 font-semibold">{num(copiesOf(items))}</strong><span className="text-xs text-muted-foreground">{plural(byCard.size, "distinta", "distintas")}</span></span>
    </a>
    <EyeButton className="absolute top-0.5 left-21" size={16} />
    </div>
  );
}

/** Las que sigues en Mercado. Primero, las que han llegado a tu precio. */
function Wanted({ onOpen }: { onOpen: Open }) {
  const { follows, error } = useFollows(), { prefs } = useStore();
  const list = [...(follows ?? [])].sort((a, b) => Number(!!b.hit_day) - Number(!!a.hit_day)).slice(0, 12);
  return (
    <Block title="Cartas que buscas" className="wanted" href={follows?.length ? "#/mercado/siguiendo" : undefined} more="Ver todas">
      {!follows ? error ? <p className="text-sm text-muted-foreground">{error}</p> : <div className="flex gap-3 overflow-hidden" role="status" aria-label="Cargando">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-44 w-40 shrink-0 rounded-lg" />)}</div>
        : !follows.length ? <div className="flex flex-col items-start gap-3"><p className="text-sm text-muted-foreground">Busca una carta en Mercado y toca su marcador. La verás aquí con su precio y te avisará cuando llegue al que tú pongas.</p><Button asChild variant="outline"><a href="#/mercado">Buscar una carta</a></Button></div>
          : <ul className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pt-0.5 pb-1 [scrollbar-width:none] md:-mx-0.5 md:scroll-px-0.5 md:px-0.5">{list.map((f) => { const hit = !!f.hit_day && reached(f); return (
            <li key={f.id} className="w-40 shrink-0 snap-start"><button type="button" onClick={() => onOpen(f.card, f.finish, list)} className="flex w-full flex-col gap-2 rounded-lg text-left active:opacity-80">
              <Art card={f.card} className={cn("aspect-[4/3] w-full rounded-lg", hit && "ring-2 ring-primary")} />
              <span className="flex w-full flex-col text-sm"><span className="truncate font-medium">{displayName(f.card, prefs.language)}</span><span>{eur(priceFor(f.card, f.finish))}</span>
                <span className={cn("text-xs", hit ? "text-primary" : "text-muted-foreground")}>{hit ? "Ha llegado a tu precio" : f.target !== null ? `La quieres a ${eur(Number(f.target))}` : "Sin precio puesto"}</span></span></button></li>); })}</ul>}
    </Block>
  );
}

const FEW = 5;
const TABS: { id: Mover["kind"]; label: string }[] = [{ id: "up", label: "Suben" }, { id: "down", label: "Bajan" }, { id: "random", label: "Al azar" }];
const longDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "long" });
const span = (a: string, b: string) => (a.slice(0, 7) === b.slice(0, 7) ? `del ${Number(a.slice(8))} al ${longDay(b)}` : `del ${longDay(a)} al ${longDay(b)}`);
function Movers({ onOpen }: { onOpen: Open }) {
  const { data, error, run } = useLoaded(fetchMovers), { setMap, prefs } = useStore();
  const [tab, setTab] = useState<Mover["kind"]>("up"), [all, setAll] = useState(false), [draw, setDraw] = useState(() => Math.random());
  const list = useMemo(() => {
    const l = (data ?? []).filter((m) => m.kind === tab);
    if (tab !== "random") return l;
    const from = Math.floor(draw * l.length);
    return [...l.slice(from), ...l.slice(0, from)];
  }, [data, tab, draw]);
  const shown = list.slice(0, tab !== "random" && all ? undefined : FEW);
  return (
    <Block title="El mercado esta semana" className="movers" href="#/mercado" more="Mercado">
      {!data ? error ? <Failed error={error} run={run} /> : <Lines rows={5} className="h-14" /> : !data.length ? <p className="text-sm text-muted-foreground">Aún no hay precios de hace una semana con los que comparar.</p> : <>
        <Segmented label="Qué cartas" value={tab} onValue={(t) => { setTab(t); setAll(false); }} options={TABS} />
        {!shown.length ? <p className="text-sm text-muted-foreground">Esta semana ninguna se ha movido lo suficiente.</p> : <ul>{shown.map((m) => (
          <li key={m.card.id} className="border-b last:border-0"><button type="button" onClick={() => onOpen(m.card, "nonfoil", shown.map((x) => ({ card: x.card, finish: "nonfoil" })))} className={cn("flex min-h-18 w-full items-center gap-4 py-2 text-left", ROW)}>
            <Art card={m.card} className="h-13 w-18 rounded-md" />
            <span className="min-w-0 flex-1"><span className="block truncate font-medium">{displayName(m.card, prefs.language)}</span><span className="block truncate text-xs text-muted-foreground">{setMap.get(m.card.set_code)?.name ?? m.card.set_code.toUpperCase()}</span></span>
            <span className="flex shrink-0 flex-col items-end"><span className="font-medium">{eur(m.price)}</span><Move v={(m.price / m.prev - 1) * 100} className="text-sm" /></span></button></li>))}</ul>}
        {tab === "random" ? <Button variant="outline" className="self-start" onClick={() => setDraw((draw + FEW / Math.max(FEW, list.length)) % 1)}><Shuffle size={18} strokeWidth={1.75} />Otras cartas</Button>
          : list.length > FEW && <Button variant="outline" className="self-start" onClick={() => setAll(!all)}>{all ? "Ver menos" : `Ver las ${num(list.length)}`}</Button>}
        <p className="text-xs text-muted-foreground">Cartas de 5 € o más, {span(data[0].prev_day, data[0].day)}. Precios de Cardmarket.</p></>}
    </Block>
  );
}

const month = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("es-ES", { month: "short" });
const dayOf = (iso: string) => Number(iso.slice(8));
/** «12-14 feb» o, si cambia de mes, «30 ene - 1 feb». */
function When({ e }: { e: Tournament }) {
  if (!e.starts || !e.ends) return null;
  const same = month(e.starts) === month(e.ends), one = e.starts === e.ends, year = e.starts.slice(0, 4);
  return <span className="flex w-13 shrink-0 flex-col items-center text-center"><b className={cn("leading-7 font-semibold", one ? "text-2xl" : "text-base")}>{one || !same ? dayOf(e.starts) : `${dayOf(e.starts)}-${dayOf(e.ends)}`}</b><span className="text-xs text-muted-foreground">{month(e.starts)}</span>{year !== madridToday().slice(0, 4) && <span className="text-xs text-muted-foreground">{year}</span>}</span>;
}
const EventRow = ({ e }: { e: Tournament }) => (
  <li className="border-b last:border-0"><a href={e.url} {...out} className={cn("flex items-start gap-4 py-4", ROW)}>
    <When e={e} />
    <span className="min-w-0 flex-1"><span className="block text-lg leading-6 font-semibold text-primary">{e.format}</span>{FORMATS[e.format] && <span className="block text-xs text-muted-foreground">{FORMATS[e.format]}</span>}
      <span className="mt-2 block font-medium">{e.name}</span><span className="block text-sm text-muted-foreground">{[e.city, e.place].filter(Boolean).join(", ")}</span>{e.note && <span className="mt-1 block text-sm">{e.note}</span>}</span>
    <Out className="mt-1" /></a></li>
);
function Tournaments() {
  const { data, error, run } = useLoaded(fetchTournaments), [pick, setPick] = useState("all"), today = madridToday();
  const live = (data ?? []).filter((e) => !e.ends || e.ends >= today), formats = [...new Set(live.map((e) => e.format))].sort(), f = formats.includes(pick) ? pick : "all";
  const list = live.filter((e) => f === "all" || e.format === f), dated = list.filter((e) => e.starts), leagues = list.filter((e) => !e.starts);
  return (
    <Block title="Torneos en España" className="events">
      {!data ? error ? <Failed error={error} run={run} /> : <Lines rows={3} className="h-24" /> : <>
        {formats.length > 1 && <div className="min-w-0 md:[&>*]:flex-wrap"><Chips label="Tipo de juego" value={f} onValue={setPick} options={[{ id: "all", label: "Todos" }, ...formats.map((id) => ({ id, label: id }))]} /></div>}
        {dated.length > 0 && <div className="mt-2"><h3 className="text-sm font-medium text-muted-foreground">Grandes torneos</h3><ul>{dated.map((e) => <EventRow key={e.id} e={e} />)}</ul></div>}
        {leagues.length > 0 && <div className="mt-2"><h3 className="text-sm font-medium text-muted-foreground">Ligas por toda España</h3><ul>{leagues.map((e) => <EventRow key={e.id} e={e} />)}</ul></div>}</>}
      <div className="stores mt-2"><h3 className="text-sm font-medium text-muted-foreground">Torneos en tiendas</h3><ul>{STORES.map((s) => (
        <li key={s.url} className="border-b last:border-0"><a href={s.url} {...out} className={cn("flex min-h-16 items-center gap-4 py-2", ROW)}><span className="min-w-0 flex-1"><span className="block font-medium">{s.name}</span><span className="block text-sm text-muted-foreground">{s.text}</span></span><Out /></a></li>))}</ul></div>
    </Block>
  );
}

const ago = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
function News() {
  const { data, error, run } = useLoaded(fetchNews), [all, setAll] = useState(false);
  const shown = useMemo(() => {
    if (!data || all) return data ?? [];
    // De entrada, más en español que en inglés: la página inglesa publica mucho más y taparía a la otra.
    const top = (lang: "es" | "en", n: number) => data.filter((h) => SOURCES[h.source].lang === lang).slice(0, n);
    return [...top("es", 4), ...top("en", 2)].sort((a, b) => b.published_at.localeCompare(a.published_at));
  }, [data, all]);
  const row = (h: Headline) => (
    <li key={h.id} className="border-b last:border-0"><a href={h.url} {...out} className={cn("flex min-h-16 items-start gap-4 py-3", ROW)}>
      <span className="flex min-w-0 flex-1 flex-col gap-1"><span className="font-medium text-pretty" lang={SOURCES[h.source].lang}>{h.title}</span>
        <span className="text-xs text-muted-foreground">{h.rumor && <span className="text-foreground">Rumor. </span>}{SOURCES[h.source].name}, {ago(h.published_at)}{SOURCES[h.source].lang === "en" && ", en inglés"}</span></span><Out className="mt-1" /></a></li>
  );
  return (
    <Block title="Noticias" className="news">
      {!data ? error ? <Failed error={error} run={run} /> : <Lines rows={4} className="h-14" /> : !data.length ? <p className="text-sm text-muted-foreground">Todavía no hay titulares.</p> : <><ul>{shown.map(row)}</ul>
        {data.length > shown.length || all ? <Button variant="outline" className="self-start" onClick={() => setAll(!all)}>{all ? "Ver menos" : "Ver más noticias"}</Button> : null}</>}
    </Block>
  );
}

function Next() {
  const { sets } = useStore(), today = madridToday();
  const list = sets.filter((s) => s.released_at && s.released_at > today && groupOf(s) === "main").sort((a, b) => a.released_at!.localeCompare(b.released_at!)).slice(0, 4);
  if (!list.length) return null;
  return (
    <Block title="Próximas expansiones" className="next" href="#/coleccion" more="Todas">
      <ul className="grid grid-cols-2 gap-3">{list.map((s) => { const src = coverUrl(s), days = daysBetween(today, s.released_at!); return (
        <li key={s.code}><a href={setHref(s.code)} className="relative flex aspect-[4/3] flex-col justify-end overflow-hidden rounded-xl bg-muted active:opacity-80">
          {src && <img src={src} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover" title={s.cover_artist ? `Ilustración de ${s.cover_artist}` : undefined} />}<span className="absolute inset-0 bg-linear-to-t from-black/85 via-black/40 to-transparent" />
          <span className="relative flex flex-col p-3 text-white"><b className="text-sm leading-5 font-semibold">{s.name}</b><span className="text-xs text-white/80">{shortDate(s.released_at)}, {days === 1 ? "mañana" : `faltan ${plural(days, "día", "días")}`}</span></span></a></li>); })}</ul>
    </Block>
  );
}

/** Si la copia de cada noche deja de hacerse, se dice en la pantalla de entrada: nadie abre Ajustes para comprobarlo. */
function BackupWarning() {
  const { items } = useStore(), oldest = items.reduce<string | null>((a, i) => (!a || i.created_at < a ? i.created_at : a), null), [last, setLast] = useState<string | null>(null);
  useEffect(() => { void backupLate(oldest).then(setLast).catch(() => undefined); }, [oldest]);
  return last && <Notice>Tu copia de seguridad automática lleva sin hacerse desde el {dateTime(last)}.<Button asChild variant="outline"><a href="#/ajustes">Ver copias</a></Button></Notice>;
}

export function PortalView() {
  const [open, setOpen] = useState<{ card: Card; finish: Finish; list: Stop[] } | null>(null), go: Open = (card, finish, list) => setOpen({ card, finish, list });
  return (
    <div className="portal-view flex flex-col gap-10">
      <div className="-mb-4 flex items-center justify-between"><h1>Portal</h1><TopActions /></div>
      <BackupWarning />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-14">
        <div className="flex min-w-0 flex-col gap-10"><MyCollection /><Wanted onOpen={go} /><Movers onOpen={go} /><News /></div>
        <div className="flex min-w-0 flex-col gap-10"><Tournaments /><Next /></div>
      </div>
      {open && <CardPanel card={open.card} list={open.list} start={open.finish} tab="precio" onClose={() => setOpen(null)} />}
    </div>
  );
}
