import { IconCollection, IconExpansions, IconHome, IconMarket, IconSearch, IconSystem } from "./ui";

export type NavRoute = "home" | "collection" | "expansions" | "search" | "prices" | "system";

const NAV: { id: NavRoute; href: string; label: string; short: string; Icon: React.FC<{ size?: number }> }[] = [
  { id: "home", href: "#/inicio", label: "Inicio", short: "Inicio", Icon: IconHome },
  { id: "expansions", href: "#/expansiones", label: "Expansiones", short: "Expansiones", Icon: IconExpansions },
  { id: "collection", href: "#/coleccion", label: "Mi colección", short: "Colección", Icon: IconCollection },
  { id: "search", href: "#/buscar", label: "Buscar cartas", short: "Buscar", Icon: IconSearch },
  { id: "prices", href: "#/valoracion", label: "Valoración", short: "Valor", Icon: IconMarket },
  { id: "system", href: "#/ajustes", label: "Ajustes", short: "Ajustes", Icon: IconSystem }
];

const Brand = () => (
  <a className="brand" href="#/inicio">
    <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <path d="M14 2.5L23.5 8v12L14 25.5 4.5 20V8L14 2.5Z" stroke="currentColor" strokeWidth="1.8" />
      <path d="M14 8L18.6 14 14 20 9.4 14 14 8Z" fill="currentColor" />
    </svg>
    <span>Grimorio</span>
  </a>
);

export function AppShell({ activeRoute, status, children }: { activeRoute: NavRoute; status: string; children: React.ReactNode }) {
  const link = (n: (typeof NAV)[number], text: string, size: number) => (
    <a key={n.id} href={n.href} aria-current={activeRoute === n.id ? "page" : undefined}><n.Icon size={size} /><span>{text}</span></a>
  );
  return (
    <div className="shell">
      <aside className="side">
        <Brand />
        <nav aria-label="Principal">{NAV.map((n) => link(n, n.label, 19))}</nav>
        <p>{status}</p>
      </aside>
      <header className="top">
        <Brand />
        <a className="icon-btn" href="#/ajustes" aria-label="Ajustes" aria-current={activeRoute === "system" ? "page" : undefined}><IconSystem size={21} /></a>
      </header>
      <main>
        {children}
        <footer>Datos e imágenes de Scryfall. Ilustraciones © Wizards of the Coast; el autor de cada una figura en su expansión y en su carta. App personal, no oficial.</footer>
      </main>
      <nav className="tabs" aria-label="Principal">{NAV.slice(0, 5).map((n) => link(n, n.short, 22))}</nav>
    </div>
  );
}
