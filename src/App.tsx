import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { Toaster } from "sonner";
import { supabase } from "./lib/api";
import { StoreProvider, useStore } from "./lib/store";
import { DecksProvider } from "./lib/decks";
import { FollowsProvider, useFollows } from "./lib/follows";
import { AppShell, type NavRoute } from "./components/AppShell";
import { Button } from "./components/ui/button";
import { Notice, RowsSkeleton } from "./components/ui/display";
import { LoginView } from "./views/LoginView";
import { CollectionView, type CollectionTab } from "./views/CollectionView";
import { ValueView } from "./views/ValueView";
import { SetView } from "./views/SetView";
import { PortalView } from "./views/PortalView";
import { MarketView } from "./views/MarketView";
import { ScanView } from "./views/ScanView";
import { ScansProvider } from "./lib/scan/list";
import { SimulationView } from "./views/SimulationView";
import { DeckView } from "./views/DeckView";
import { PlayView } from "./views/PlayView";
import { ArchivistView } from "./views/ArchivistView";
import { SettingsView } from "./views/SettingsView";
import { shortDate } from "./lib/cards";

const ROUTES: Record<string, NavRoute> = { coleccion: "collection", expansiones: "expansions", mazos: "decks", simulacion: "simulation", portal: "portal", mercado: "market", buscar: "market", archivista: "archivist", ajustes: "settings", escanear: "scan", probar: "play" };

interface Loc { route: NavRoute; param: string | null }
function parse(hash: string): Loc {
  const [path, param] = hash.replace(/^#\/?/, "").split("/");
  if (path === "valoracion") return { route: "collection", param: "valor" };
  // Las listas de expansiones y de mazos están en Colección. Sus fichas siguen teniendo pantalla propia.
  if (path === "expansiones" && !param) return { route: "collection", param: null };
  if (path === "mazos" && !param) return { route: "collection", param: "mazos" };
  return { route: ROUTES[path] ?? "portal", param: param ? decodeURIComponent(param) : null };
}
const isDetail = (l: Loc) => ((l.route === "expansions" || l.route === "decks") && l.param !== null) || l.param === "valor";

// Al volver de una expansión o un mazo, la lista sigue por donde estaba.
window.history.scrollRestoration = "manual";
const scrolls = new Map<string, number>();
let hash = window.location.hash;
let list = "#/coleccion";
// La prueba de un mazo vuelve a su ficha o a Simulación, según de dónde se venga.
let playFromDeck = false;
window.addEventListener("scroll", () => { if (window.location.hash === hash) scrolls.set(hash, window.scrollY); }, { passive: true });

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
      <DecksProvider><FollowsProvider><ScansProvider userId={session.user.id}><Main email={session.user.email ?? ""} userId={session.user.id} /></ScansProvider></FollowsProvider></DecksProvider>
    </StoreProvider>
  );
}

function Main({ email, userId }: { email: string; userId: string }) {
  const { loading, error, sets, sync, reload, prefs } = useStore(), { news } = useFollows();
  const [{ route, param }, setLoc] = useState(() => parse(hash));
  const [online, setOnline] = useState(navigator.onLine);
  useOpened(!loading);

  useEffect(() => {
    const onHash = () => {
      const from = parse(hash), prev = hash;
      hash = window.location.hash;
      const to = parse(hash);
      if (isDetail(to) && !isDetail(from)) list = from.route === "collection" && prev ? prev : "#/coleccion";
      if (to.route === "play" && from.route !== "play") playFromDeck = from.route === "decks";
      setLoc(to);
      const y = isDetail(from) && !isDetail(to) ? scrolls.get(hash) ?? 0 : 0;
      requestAnimationFrame(() => window.scrollTo(0, y));
    };
    const onNet = () => setOnline(navigator.onLine);
    window.addEventListener("hashchange", onHash);
    // Si la dirección ha cambiado mientras la app arrancaba, se atiende ahora.
    if (window.location.hash !== hash) onHash();
    window.addEventListener("online", onNet);
    window.addEventListener("offline", onNet);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("online", onNet);
      window.removeEventListener("offline", onNet);
    };
  }, []);

  const status = !online ? "Sin conexión" : sync?.prices_day ? `Precios: ${shortDate(sync.prices_day)}` : "Conectado";

  return (
    <AppShell active={route} status={status} news={news ? { market: "hay cartas que han llegado a tu precio" } : undefined}>
      {(!online || error) && (
        <div className="mb-4 flex flex-col gap-2">
          {!online && <Notice>Sin conexión: puedes ver lo que ya habías abierto, pero no guardar cambios.</Notice>}
          {error && <Notice>{error}<Button variant="outline" onClick={() => void reload()}>Reintentar</Button></Notice>}
        </div>
      )}
      {loading ? <RowsSkeleton /> : sets.length === 0 ? null : (
        <>
          {route === "collection" && (param === "valor" ? <ValueView /> : <CollectionView tab={(["cartas", "repetidas", "mazos"].includes(param ?? "") ? param : "expansiones") as CollectionTab} />)}
          {route === "expansions" && param && <SetView key={param} code={param} back={list} />}
          {route === "decks" && param && <DeckView key={param} id={param} />}
          {route === "simulation" && <SimulationView />}
          {route === "play" && <PlayView key={param} id={param ?? ""} fromDeck={playFromDeck} />}
          {route === "portal" && <PortalView />}
          {route === "market" && <MarketView following={param === "siguiendo"} />}
          {route === "archivist" && <ArchivistView part={param} userId={userId} />}
          {route === "scan" && <ScanView part={param} />}
          {route === "settings" && <SettingsView email={email} />}
        </>
      )}
      <Toaster theme={prefs.theme === "claro" ? "light" : "dark"} position="bottom-center" mobileOffset={{ bottom: "calc(5rem + env(safe-area-inset-bottom))" }}
        toastOptions={{ style: { background: "var(--card)", borderColor: "var(--input)", color: "var(--foreground)", fontFamily: "var(--font-sans)" }, actionButtonStyle: { background: "var(--primary)", color: "var(--primary-foreground)", height: 32, padding: "0 12px" } }} />
    </AppShell>
  );
}
