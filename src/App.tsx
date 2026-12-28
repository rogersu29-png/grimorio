import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/api";
import { StoreProvider, useStore } from "./lib/store";
import { AppShell, type NavRoute } from "./components/AppShell";
import { LoginView } from "./views/LoginView";
import { HomeView } from "./views/HomeView";
import { ExpansionsView } from "./views/ExpansionsView";
import { SetView } from "./views/SetView";
import { CollectionView } from "./views/CollectionView";
import { SearchView } from "./views/SearchView";
import { ValuationView } from "./views/ValuationView";
import { SettingsView } from "./views/SettingsView";
import { shortDate } from "./lib/cards";

const ROUTES: Record<string, NavRoute> = {
  inicio: "home", coleccion: "collection", expansiones: "expansions", buscar: "search", valoracion: "prices", ajustes: "system"
};
const HASHES = Object.fromEntries(Object.entries(ROUTES).map(([h, r]) => [r, h])) as Record<NavRoute, string>;

function readHash(): { route: NavRoute; param: string | null } {
  const [path, param] = window.location.hash.replace(/^#\/?/, "").split("/");
  return { route: ROUTES[path] ?? "home", param: param ? decodeURIComponent(param) : null };
}
export const go = (route: NavRoute, param?: string) => {
  window.location.hash = `/${HASHES[route]}${param ? `/${encodeURIComponent(param)}` : ""}`;
};

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [recovering, setRecovering] = useState(false);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (session === undefined) return <div className="boot">Abriendo Grimorio…</div>;
  if (!session || recovering) return <LoginView recovering={recovering} onRecovered={() => setRecovering(false)} />;
  return (
    <StoreProvider key={session.user.id}>
      <Main email={session.user.email ?? ""} />
    </StoreProvider>
  );
}

function Main({ email }: { email: string }) {
  const { loading, error, sets, sync, reload } = useStore();
  const [{ route, param }, setLoc] = useState(readHash);
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    const onHash = () => {
      setLoc(readHash());
      window.scrollTo(0, 0);
    };
    const onNet = () => setOnline(navigator.onLine);
    window.addEventListener("hashchange", onHash);
    window.addEventListener("online", onNet);
    window.addEventListener("offline", onNet);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("online", onNet);
      window.removeEventListener("offline", onNet);
    };
  }, []);

  const status = !online ? "Sin conexión" : sync?.last_run_at ? `Precios: ${shortDate(sync.last_run_at)}` : "Conectado";

  return (
    <AppShell activeRoute={route} onNavigate={(r) => go(r)} status={status}>
      {!online && <div className="notice notice-bronze gap-below">Sin conexión: puedes consultar lo que ya habías abierto, pero no guardar cambios.</div>}
      {error && (
        <div className="notice notice-bronze gap-below" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-sm" onClick={() => void reload()}>Reintentar</button>
        </div>
      )}
      {loading ? (
        <div className="boot">Cargando tu colección…</div>
      ) : sets.length === 0 ? null : (
        <>
          {route === "home" && <HomeView />}
          {route === "expansions" && (param ? <SetView key={param} code={param} /> : <ExpansionsView />)}
          {route === "collection" && <CollectionView />}
          {route === "search" && <SearchView />}
          {route === "prices" && <ValuationView />}
          {route === "system" && <SettingsView email={email} />}
        </>
      )}
    </AppShell>
  );
}
