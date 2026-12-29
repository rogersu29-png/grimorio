import { useState } from "react";
import { ChevronRight, ExternalLink, MapPin } from "lucide-react";
import { eur, imageUrl, itemValue, num, priceFor } from "../lib/cards";
import { copiesOf, displayName } from "../lib/cards";
import { cn } from "../lib/cn";
import { useFollows } from "../lib/follows";
import { DOWN, EVENTS, FORMATS, NEWS, NEXT, RANDOM, UP, type Format, type Mover } from "../lib/portalMock";
import { useStore } from "../lib/store";
import { inPeriod, moveOf } from "../lib/value";
import { TopActions } from "../components/TopActions";
import { Button } from "../components/ui/button";
import { Chips, Segmented } from "../components/ui/fields";

const art = (id: string) => `https://cards.scryfall.io/art_crop/front/${id[0]}/${id[1]}/${id}.jpg`;
const pct = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${num(Math.abs(Math.round(n * 10) / 10))} %`;
const Move = ({ v, className }: { v: number; className?: string }) => <span className={cn("whitespace-nowrap", v > 0 ? "text-(--up)" : v < 0 ? "text-(--down)" : "text-muted-foreground", className)}>{v !== 0 && <span aria-hidden="true">{v > 0 ? "▲ " : "▼ "}</span>}{pct(v)}</span>;

function Block({ title, href, more, children }: { title: string; href?: string; more?: string; children: React.ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <div className="flex min-h-11 items-center justify-between gap-4"><h2 className="font-display text-2xl leading-7">{title}</h2>
        {href && <a href={href} className="-mr-2 inline-flex h-11 items-center gap-1 rounded-md px-2 text-sm text-muted-foreground transition-colors hover:text-foreground active:bg-muted">{more}<ChevronRight size={16} strokeWidth={1.75} /></a>}</div>
      {children}
    </section>
  );
}

/** Valor, cambio en 30 días y una línea que lo resume. Lleva al detalle. */
function MyCollection() {
  const { items, valuation, byCard } = useStore(), total = items.reduce((n, i) => n + itemValue(i), 0), { points } = inPeriod(valuation, "30"), move = moveOf(points);
  const v = points.map((p) => p.value), lo = Math.min(...v), hi = Math.max(...v), line = v.map((y, i) => `${i ? "L" : "M"}${(i / Math.max(1, v.length - 1)) * 200} ${44 - ((y - lo) / (hi - lo || 1)) * 40}`).join("");
  return (
    <a href="#/coleccion/valor" className="mine glass flex items-center gap-5 rounded-2xl px-5 py-4 transition-colors hover:border-input active:bg-muted">
      <span className="flex shrink-0 flex-col"><span className="text-xs text-muted-foreground">Tu colección</span><strong className="text-3xl leading-10 font-semibold tracking-tight">{eur(total)}</strong>
        <span className="text-sm">{move && <Move v={move.pct * 100} />} <span className="text-muted-foreground">en 30 días</span></span></span>
      <svg viewBox="0 0 200 48" preserveAspectRatio="none" className="h-14 min-w-0 flex-1" aria-hidden="true"><path d={`${line}L200 48L0 48Z`} fill="var(--primary)" fillOpacity=".08" /><path d={line} fill="none" stroke="var(--primary)" strokeWidth="1.75" vectorEffect="non-scaling-stroke" strokeLinejoin="round" /></svg>
      <span className="hidden shrink-0 flex-col sm:flex"><span className="text-xs text-muted-foreground">Cartas</span><strong className="text-xl leading-7 font-semibold">{num(copiesOf(items))}</strong><span className="text-xs text-muted-foreground">{num(byCard.size)} distintas</span></span>
    </a>
  );
}

/** Las que sigues en Mercado. Primero, las que han llegado a tu precio. */
function Wanted() {
  const { follows } = useFollows(), { prefs } = useStore();
  const list = [...(follows ?? [])].sort((a, b) => Number(!!b.hit_day) - Number(!!a.hit_day));
  return (
    <Block title="Cartas que buscas" href="#/mercado/siguiendo" more="Ver todas">
      <ul className="wanted -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pt-0.5 pb-1 [scrollbar-width:none] md:-mx-0.5 md:px-0.5">{list.map((f) => (
        <li key={f.id} className="w-40 shrink-0 snap-start"><button type="button" className="group flex w-full flex-col gap-2 rounded-lg text-left">
          <span className={cn("block overflow-hidden rounded-lg", f.hit_day && "ring-2 ring-primary")}><img src={imageUrl(f.card, "normal")?.replace("/normal/", "/art_crop/")} alt="" className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-103" /></span>
          <span className="flex flex-col text-sm"><span className="truncate font-medium">{displayName(f.card, prefs.language)}</span><span>{eur(priceFor(f.card, f.finish))}</span>
            <span className={cn("text-xs", f.hit_day ? "text-primary" : "text-muted-foreground")}>{f.hit_day ? "Ha llegado a tu precio" : f.target ? `La quieres a ${eur(f.target)}` : "Sin precio puesto"}</span></span></button></li>))}</ul>
    </Block>
  );
}

function Movers() {
  const [tab, setTab] = useState<"up" | "down" | "random">("up"), list: Mover[] = { up: UP, down: DOWN, random: RANDOM }[tab];
  return (
    <Block title="El mercado esta semana" href="#/mercado" more="Mercado">
      <Segmented label="Qué cartas" value={tab} onValue={setTab} options={[{ id: "up", label: "Suben" }, { id: "down", label: "Bajan" }, { id: "random", label: "Al azar" }]} />
      <ul className="movers">{list.map((m) => (
        <li key={m.name} className="border-b last:border-0"><button type="button" className="flex min-h-18 w-full items-center gap-4 rounded-md py-2 text-left transition-colors hover:bg-muted/60 active:bg-muted">
          <img src={art(m.id)} alt="" className="h-13 w-18 shrink-0 rounded-md bg-muted object-cover" />
          <span className="min-w-0 flex-1"><span className="block truncate font-medium">{m.name}</span><span className="block truncate text-xs text-muted-foreground">{m.set}</span></span>
          <span className="flex shrink-0 flex-col items-end"><span className="font-medium">{eur(m.price)}</span><Move v={m.pct} className="text-sm" /></span></button></li>))}</ul>
      <p className="text-xs text-muted-foreground">Cartas de 5 € o más, del 22 al 29 de diciembre. Precios de Cardmarket.</p>
    </Block>
  );
}

const EventRow = ({ e }: { e: (typeof EVENTS)[number] }) => (
  <li className="border-b last:border-0"><a href="#/portal" className="flex items-start gap-4 rounded-md py-4 transition-colors hover:bg-muted/60 active:bg-muted">
    <span className="flex w-13 shrink-0 flex-col items-center"><b className={cn("leading-7 font-semibold", e.day.length > 2 ? "text-base" : "text-2xl")}>{e.day}</b><span className="text-xs text-muted-foreground">{e.month}</span></span>
    <span className="min-w-0 flex-1"><span className="block text-lg leading-6 font-semibold text-primary">{e.format}</span><span className="block text-xs text-muted-foreground">{FORMATS[e.format]}</span>
      <span className="mt-2 block font-medium">{e.name === e.format ? e.place : e.name}</span><span className="block text-sm text-muted-foreground">{[e.city, e.name === e.format ? null : e.place, e.time].filter(Boolean).join(", ")}</span>{e.big && <span className="mt-1 block text-sm">{e.big}</span>}</span>
    <ExternalLink size={16} strokeWidth={1.75} className="mt-1 shrink-0 text-muted-foreground" aria-hidden="true" /></a></li>
);
function Tournaments() {
  const [f, setF] = useState<Format | "all">("all"), list = EVENTS.filter((e) => f === "all" || e.format === f), big = list.filter((e) => e.big), shops = list.filter((e) => !e.big);
  return (
    <Block title="Torneos en España">
      <Chips label="Tipo de juego" value={f} onValue={setF} options={[{ id: "all" as const, label: "Todos" }, ...(Object.keys(FORMATS) as Format[]).map((id) => ({ id, label: id }))]} />
      <div className="events mt-2 flex flex-col gap-4">
        {big.length > 0 && <div><h3 className="text-sm font-medium text-muted-foreground">Grandes torneos</h3><ul>{big.map((e) => <EventRow key={e.name} e={e} />)}</ul></div>}
        {shops.length > 0 && <div><h3 className="text-sm font-medium text-muted-foreground">En tiendas</h3><ul>{shops.slice(0, 3).map((e) => <EventRow key={e.name} e={e} />)}</ul></div>}
      </div>
      <Button variant="outline" className="self-start"><MapPin size={18} strokeWidth={1.75} />Buscar en las tiendas de tu zona</Button>
    </Block>
  );
}

const News = () => (
  <Block title="Noticias">
    <ul className="news">{NEWS.map((n) => (
      <li key={n.title} className="border-b last:border-0"><a href="#/portal" className="flex min-h-16 flex-col justify-center gap-1 rounded-md py-3 transition-colors hover:bg-muted/60 active:bg-muted">
        <span className="font-medium text-pretty">{n.title}</span><span className="text-xs text-muted-foreground">{n.rumor && <span className="text-foreground">Rumor. </span>}{n.source}, {n.date}{n.lang === "en" && ", en inglés"}</span></a></li>))}</ul>
  </Block>
);

const Next = () => (
  <Block title="Próximas expansiones">
    <ul className="next grid grid-cols-2 gap-3">{NEXT.map((s) => (
      <li key={s.id}><a href="#/expansiones" className="relative flex aspect-[4/3] flex-col justify-end overflow-hidden rounded-xl">
        <img src={art(s.id)} alt="" className="absolute inset-0 size-full object-cover" /><span className="absolute inset-0 bg-linear-to-t from-black/85 via-black/30 to-transparent" />
        <span className="relative flex flex-col p-3 text-white"><b className="text-sm leading-5 font-semibold">{s.name}</b><span className="text-xs text-white/80">{s.date}, faltan {s.days} días</span></span></a></li>))}</ul>
  </Block>
);

export const PortalView = () => (
  <div className="flex flex-col gap-10">
    <div className="flex items-center justify-between"><h1>Portal</h1><TopActions /></div>
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-14">
      <div className="flex min-w-0 flex-col gap-10"><MyCollection /><Wanted /><Movers /><div className="hidden lg:block"><Next /></div></div>
      <div className="flex min-w-0 flex-col gap-10"><Tournaments /><News /><div className="lg:hidden"><Next /></div></div>
    </div>
  </div>
);
