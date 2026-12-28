import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/api";
import { StoreProvider, useStore } from "./lib/store";
import { AppShell } from "./components/AppShell";
import type { NavRoute } from "./lib/rooms";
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

function readHash(): { route: NavRoute; param: string | null } {
  const [path, param] = window.location.hash.replace(/^#\/?/, "").split("/");
  return { route: ROUTES[path] ?? "home", param: param ? decodeURIComponent(param) : null };
}

const OPENING_MS = 900;

/** Retira la portada de apertura cuando hay algo que enseñar. Deja terminar el dibujo (0,9 s como mucho); un toque la salta. */
function useOpened(ready: boolean) {
  useEffect(() => {
    const el = document.getElementById("apertura");
    if (!ready || !el) return;
    let gone = 0;
    const close = () => {
      el.classList.add("lista");
      gone = window.setTimeout(() => el.remove(), 260);
    };
    const still = document.documentElement.dataset.effects === "off" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const wait = window.setTimeout(close, still ? 0 : Math.max(0, OPENING_MS - performance.now()));
    el.addEventListener("pointerdown", close, { once: true });
    return () => { clearTimeout(wait); clearTimeout(gone); el.removeEventListener("pointerdown", close); };
  }, [ready]);
}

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

  useOpened(session === null || recovering);

  if (session === undefined) return null;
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
  useOpened(!loading);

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
    <AppShell activeRoute={route} status={status}>
      {!online && <div className="notice">Sin conexión: puedes consultar lo que ya habías abierto, pero no guardar cambios.</div>}
      {error && (
        <div className="notice" role="alert">
          <span>{error}</span>
          <button type="button" className="btn" onClick={() => void reload()}>Reintentar</button>
        </div>
      )}
      {loading ? (
        <div className="boot">Abriendo tu grimorio…</div>
      ) : sets.length === 0 ? null : (
        <div className="room-in" key={`${route}/${param ?? ""}`}>
          {route === "home" && <HomeView />}
          {route === "expansions" && (param ? <SetView key={param} code={param} /> : <ExpansionsView />)}
          {route === "collection" && <CollectionView />}
          {route === "search" && <SearchView />}
          {route === "prices" && <ValuationView />}
          {route === "system" && <SettingsView email={email} />}
        </div>
      )}
    </AppShell>
  );
}
