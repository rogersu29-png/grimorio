import { Settings } from "lucide-react";
import { cn } from "../lib/cn";
import { Emblem, Wordmark } from "./Marca";
import { NavGlyphIcon, type NavGlyph } from "./NavIcons";

export type NavRoute = "collection" | "expansions" | "decks" | "portal" | "market" | "scan" | "forge" | "improve" | "archivist" | "settings" | "shelf";

const NAV: { id: NavRoute; href: string; label: string; glyph: NavGlyph; holds: NavRoute[] }[] = [
  { id: "collection", href: "#/coleccion", label: "Álbum", glyph: "collection", holds: ["collection", "expansions", "decks", "shelf", "forge", "improve"] },
  { id: "portal", href: "#/portal", label: "Portal", glyph: "portal", holds: ["portal"] },
  { id: "market", href: "#/mercado", label: "Mercado", glyph: "market", holds: ["market"] },
  { id: "scan", href: "#/escanear", label: "Escáner", glyph: "scan", holds: ["scan"] }
];
/** El punto dice que hay algo nuevo dentro. */
const Dot = () => <i className="nav-dot absolute -top-1 -right-1.5 size-2 rounded-full bg-primary ring-2 ring-background" />;

export function AppShell({ active, status, news, children }: { active: NavRoute; status: string; /** Secciones con un aviso sin ver. */ news?: Partial<Record<NavRoute, string>>; children: React.ReactNode }) {
  const side = "flex h-11 items-center gap-3 rounded-lg border border-transparent px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-(--tint) hover:text-foreground active:bg-(--tint) aria-[current]:lit [&[aria-current]_svg]:text-primary";
  return (
    <div className="md:grid md:min-h-dvh md:grid-cols-[14rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-8 border-r border-(--edge) bg-(--bar) p-4 md:flex">
        <a href="#/portal" className="flex items-center gap-2 px-2 pt-2 text-primary" aria-label="Grimorio, ir al Portal">
          <Emblem size={32} /><span className="text-foreground"><Wordmark height={28} /></span>
        </a>
        <nav aria-label="Principal" className="flex flex-col gap-1">
          {NAV.map(({ id, href, label, glyph, holds }) => { const on = holds.includes(active); return (
            <a key={id} href={href} aria-current={on ? "page" : undefined} className={side}>
              <span className="relative"><NavGlyphIcon id={glyph} on={on} />{news?.[id] && <Dot />}</span>{label}{news?.[id] && <span className="sr-only">, {news[id]}</span>}
            </a>); })}
        </nav>
        <div className="mt-auto flex flex-col gap-3">
          <a href="#/ajustes" aria-current={active === "settings" ? "page" : undefined} className={side}><Settings size={20} strokeWidth={1.75} aria-hidden="true" />Ajustes</a>
          <p className="px-3 text-xs text-muted-foreground">{status}</p>
        </div>
      </aside>
      <main className="mx-auto w-full max-w-6xl 2xl:max-w-[92rem] px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:px-8 md:py-8">{children}</main>
      {/* Álbum ocupa dos sitios: así el Portal queda en el centro. */}
      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-(--edge) bg-(--bar) pb-[env(safe-area-inset-bottom)] md:hidden">
        {NAV.map(({ id, href, label, glyph, holds }) => { const on = holds.includes(active), center = id === "portal"; return (
          <a key={id} href={href} aria-current={on ? "page" : undefined}
            className={cn("flex h-16 flex-col items-center justify-end gap-1 pb-2 text-xs font-medium text-muted-foreground transition-colors -outline-offset-2 active:text-foreground aria-[current]:text-(--title-soft)", id === "collection" ? "flex-2" : "flex-1", on && !center && "tab-on")}>
            {center
              ? <span className={cn("portal -mt-5 grid size-13 place-items-center rounded-full border transition-[background-color,border-color,box-shadow]", on ? "border-(--metal-edge) bg-(image:--metal) text-primary-foreground shadow-[0_0_24px_-4px_var(--primary)]" : "border-input bg-(image:--disc) text-primary shadow-[0_0_0_4px_var(--background),inset_0_1px_1px_rgb(255_255_255/.12)]")}><NavGlyphIcon id={glyph} size={28} /></span>
              : <span className="relative"><NavGlyphIcon id={glyph} size={24} on={on} />{news?.[id] && <Dot />}</span>}
            {label}{news?.[id] && <span className="sr-only">, {news[id]}</span>}
          </a>); })}
      </nav>
    </div>
  );
}
