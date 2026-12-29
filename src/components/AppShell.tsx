import { Layers, LibraryBig, MessageCircleQuestion, Settings, SquareStack, Store, type LucideIcon } from "lucide-react";
import { Emblem, Wordmark } from "./Marca";

export type NavRoute = "collection" | "expansions" | "decks" | "market" | "scan" | "play" | "archivist" | "settings";

const NAV: { id: NavRoute; href: string; label: string; Icon: LucideIcon }[] = [
  { id: "collection", href: "#/coleccion", label: "Colección", Icon: Layers },
  { id: "expansions", href: "#/expansiones", label: "Expansiones", Icon: LibraryBig },
  { id: "decks", href: "#/mazos", label: "Mazos", Icon: SquareStack },
  { id: "market", href: "#/mercado", label: "Mercado", Icon: Store },
  { id: "archivist", href: "#/archivista", label: "Archivista", Icon: MessageCircleQuestion },
  { id: "settings", href: "#/ajustes", label: "Ajustes", Icon: Settings }
];

/** Icono del menú. El punto dice que hay algo nuevo dentro. */
const NavIcon = ({ Icon, dot }: { Icon: LucideIcon; dot: boolean }) => (
  <span className="relative"><Icon size={20} strokeWidth={1.75} aria-hidden="true" />{dot && <i className="nav-dot absolute -top-1 -right-1.5 size-2 rounded-full bg-primary ring-2 ring-background" />}</span>
);

export function AppShell({ active, status, news, children }: { active: NavRoute; status: string; /** Secciones con un aviso sin ver. */ news?: Partial<Record<NavRoute, string>>; children: React.ReactNode }) {
  const current = (r: NavRoute) => ((active === "scan" ? "collection" : active === "play" ? "decks" : active) === r ? ("page" as const) : undefined);
  return (
    <div className="md:grid md:min-h-dvh md:grid-cols-[14rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-8 border-r p-4 md:flex">
        <a href="#/coleccion" className="flex items-center gap-2 px-2 pt-2 text-primary" aria-label="Grimorio, ir a tu colección">
          <Emblem size={32} /><span className="text-foreground"><Wordmark height={28} /></span>
        </a>
        <nav aria-label="Principal" className="flex flex-col gap-1">
          {NAV.map(({ id, href, label, Icon }) => (
            <a key={id} href={href} aria-current={current(id)}
              className="flex h-11 items-center gap-3 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground active:bg-muted aria-[current]:bg-muted aria-[current]:text-foreground [&[aria-current]_svg]:text-primary">
              <NavIcon Icon={Icon} dot={!!news?.[id]} />{label}{news?.[id] && <span className="sr-only">, {news[id]}</span>}
            </a>
          ))}
        </nav>
        <p className="mt-auto px-3 text-xs text-muted-foreground">{status}</p>
      </aside>
      <main className="mx-auto w-full max-w-6xl px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[calc(6rem+env(safe-area-inset-bottom))] md:px-8 md:py-8">{children}</main>
      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-background/80 backdrop-blur-xl pb-[env(safe-area-inset-bottom)] md:hidden">
        {NAV.filter((n) => n.id !== "settings").map(({ id, href, label, Icon }) => (
          <a key={id} href={href} aria-current={current(id)}
            className="flex h-16 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground transition-colors -outline-offset-2 active:bg-muted aria-[current]:text-primary">
            <NavIcon Icon={Icon} dot={!!news?.[id]} />{label}{news?.[id] && <span className="sr-only">, {news[id]}</span>}
          </a>
        ))}
      </nav>
    </div>
  );
}
