import { useState } from "react";
import {
  IconClose,
  IconCollection,
  IconExpansions,
  IconHome,
  IconMarket,
  IconMenu,
  IconSearch,
  IconSystem
} from "./ui";

export type NavRoute = "home" | "collection" | "expansions" | "search" | "prices" | "system";

interface NavItem {
  id: NavRoute;
  label: string;
  shortLabel: string;
  Icon: React.FC<{ size?: number }>;
}

const DESKTOP_NAV: NavItem[] = [
  { id: "home", label: "Inicio", shortLabel: "Inicio", Icon: IconHome },
  { id: "expansions", label: "Expansiones", shortLabel: "Expansiones", Icon: IconExpansions },
  { id: "collection", label: "Mi colección", shortLabel: "Colección", Icon: IconCollection },
  { id: "search", label: "Buscar cartas", shortLabel: "Buscar", Icon: IconSearch },
  { id: "prices", label: "Valoración", shortLabel: "Valor", Icon: IconMarket },
  { id: "system", label: "Ajustes", shortLabel: "Ajustes", Icon: IconSystem }
];

const MOBILE_LEFT: NavRoute[] = ["home", "collection"];
const MOBILE_RIGHT: NavRoute[] = ["search", "prices"];

interface AppShellProps {
  activeRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  status: string;
  children: React.ReactNode;
}

export function AppShell({ activeRoute, onNavigate, status, children }: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleNav = (route: NavRoute) => {
    onNavigate(route);
    setDrawerOpen(false);
  };

  const currentItem = DESKTOP_NAV.find((item) => item.id === activeRoute) ?? DESKTOP_NAV[0];

  const crest = (
    <span className="crest-mark" aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 28 28" fill="none">
        <path d="M14 2.5L23.5 8v12L14 25.5 4.5 20V8L14 2.5Z" stroke="var(--gold)" strokeWidth="1.6" />
        <path
          d="M14 7.5L19 14l-5 6.5L9 14l5-6.5Z"
          stroke="var(--emerald-bright)"
          strokeWidth="1.5"
          fill="rgba(46,143,107,0.22)"
        />
      </svg>
    </span>
  );

  return (
    <div className="app-shell">
      {/* Navegación lateral de escritorio */}
      <aside className="sidebar" aria-label="Navegación principal">
        <div>
          <button type="button" className="brand-lockup" onClick={() => handleNav("home")}>
            {crest}
            <div>
              <p className="brand-wordmark">GRIMORIO</p>
              <p className="brand-tag">Colección de Magic</p>
            </div>
          </button>

          <nav className="sidebar-nav">
            {DESKTOP_NAV.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                className={`nav-item-desktop ${activeRoute === id ? "active" : ""}`}
                aria-current={activeRoute === id ? "page" : undefined}
                onClick={() => handleNav(id)}
              >
                <Icon size={17} />
                <span>{label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="sidebar-footer">
          <span className="muted" style={{ fontSize: "11.5px" }}>{status}</span>
        </div>
      </aside>

      {/* Cabecera compacta Android */}
      <header className="mobile-topbar">
        <button type="button" className="brand-lockup" onClick={() => handleNav("home")}>
          {crest}
          <div>
            <p className="brand-wordmark">GRIMORIO</p>
            <p className="brand-tag">{currentItem.shortLabel}</p>
          </div>
        </button>

        <div className="mobile-topbar-actions">
          <button
            type="button"
            className={`btn btn-icon btn-sm ${activeRoute === "system" ? "btn-gold" : "btn-ghost"}`}
            onClick={() => handleNav("system")}
            aria-label="Ajustes"
            title="Ajustes"
          >
            <IconSystem size={17} />
          </button>
          <button
            type="button"
            className="btn btn-icon btn-sm btn-ghost"
            onClick={() => setDrawerOpen(true)}
            aria-label="Abrir menú completo"
          >
            <IconMenu size={18} />
          </button>
        </div>
      </header>

      {/* Menú lateral desplegable móvil  */}
      {drawerOpen && (
        <div className="drawer-backdrop" role="dialog" aria-modal="true" aria-label="Menú GRIMORIO" onClick={() => setDrawerOpen(false)}>
          <div className="drawer-sheet" onClick={(e) => e.stopPropagation()}>
            <div>
              <div className="row-between" style={{ marginBottom: "18px" }}>
                <div className="brand-lockup">
                  {crest}
                  <div>
                    <p className="brand-wordmark">GRIMORIO</p>
                    <p className="brand-tag">Colección de Magic</p>
                  </div>
                </div>
                <button type="button" className="btn btn-icon btn-sm btn-ghost" onClick={() => setDrawerOpen(false)} aria-label="Cerrar menú">
                  <IconClose size={17} />
                </button>
              </div>
              <nav className="sidebar-nav" style={{ marginTop: 0 }}>
                {DESKTOP_NAV.map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    className={`nav-item-desktop ${activeRoute === id ? "active" : ""}`}
                    onClick={() => handleNav(id)}
                  >
                    <Icon size={17} />
                    <span>{label}</span>
                  </button>
                ))}
              </nav>
            </div>
            <div className="sidebar-footer">
              <span className="muted" style={{ fontSize: "11.5px" }}>{status}</span>
            </div>
          </div>
        </div>
      )}

      {/* Contenido principal */}
      <main className="main-area">
        {children}
        <footer className="app-footer">
          Datos e imágenes de Scryfall. Magic: The Gathering es propiedad de Wizards of the Coast. App personal no oficial.
        </footer>
      </main>

      {/* Barra inferior Android  */}
      <nav className="bottom-nav" aria-label="Navegación inferior Android">
        {MOBILE_LEFT.map((routeId) => {
          const item = DESKTOP_NAV.find((n) => n.id === routeId)!;
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-tab-mobile ${activeRoute === item.id ? "active" : ""}`}
              aria-current={activeRoute === item.id ? "page" : undefined}
              onClick={() => handleNav(item.id)}
            >
              <item.Icon size={19} />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}

        <div className="nav-tab-scanner-wrap">
          <button
            type="button"
            className={`nav-scanner-fab ${activeRoute === "expansions" ? "active" : ""}`}
            aria-label="Expansiones"
            aria-current={activeRoute === "expansions" ? "page" : undefined}
            onClick={() => handleNav("expansions")}
          >
            <IconExpansions size={23} />
          </button>
          <span className="nav-scanner-label">Expansiones</span>
        </div>

        {MOBILE_RIGHT.map((routeId) => {
          const item = DESKTOP_NAV.find((n) => n.id === routeId)!;
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-tab-mobile ${activeRoute === item.id ? "active" : ""}`}
              aria-current={activeRoute === item.id ? "page" : undefined}
              onClick={() => handleNav(item.id)}
            >
              <item.Icon size={19} />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
