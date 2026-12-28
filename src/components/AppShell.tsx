import { ROOMS, type NavRoute } from "../lib/rooms";
import { Emblem, Wordmark } from "./Marca";

const ORDER: NavRoute[] = ["home", "expansions", "collection", "search", "prices"];

const Brand = ({ emblem, word }: { emblem: number; word: number }) => (
  <a className="brand" href="#/inicio" aria-label="Grimorio, ir al inicio"><Emblem size={emblem} /><Wordmark height={word} /></a>
);

export function AppShell({ activeRoute, status, children }: { activeRoute: NavRoute; status: string; children: React.ReactNode }) {
  const current = (r: NavRoute) => (activeRoute === r ? "page" : undefined);
  return (
    <div className="shell">
      <aside className="side">
        <Brand emblem={44} word={34} />
        <nav aria-label="Principal">
          {[...ORDER, "system" as const].map((id) => {
            const { Icon, href, name, what } = ROOMS[id];
            return <a key={id} href={href} aria-current={current(id)}><Icon size={24} /><span><b>{name}</b><small>{what}</small></span></a>;
          })}
        </nav>
        <p>{status}</p>
      </aside>
      <header className="top">
        <Brand emblem={40} word={29} />
        <a className="icon-btn" href={ROOMS.system.href} aria-label="Ajustes" aria-current={current("system")}><ROOMS.system.Icon size={24} /></a>
      </header>
      <main>
        {children}
        <footer>Datos e imágenes de Scryfall. Ilustraciones © Wizards of the Coast; el autor de cada una figura en su expansión y en su carta. Grimorio es una app personal, no oficial.</footer>
      </main>
      <nav className="tabs" aria-label="Principal">
        {ORDER.map((id) => {
          const { Icon, href, short, what } = ROOMS[id];
          return <a key={id} href={href} aria-current={current(id)} aria-label={`${short}: ${what}`}><Icon size={24} /><span>{short}</span></a>;
        })}
      </nav>
    </div>
  );
}
