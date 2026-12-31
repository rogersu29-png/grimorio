import { Suspense, useEffect, useRef, useState } from "react";
import { isBroken } from "./lib/outbox";
import { Toaster } from "sonner";
import { auth, storedUser, type User } from "./lib/session";
import { StoreProvider, useStore } from "./lib/store";
import { DecksProvider } from "./lib/decks";
import { FollowsProvider, useFollows } from "./lib/follows";
import { AppShell, type NavRoute } from "./components/AppShell";
import { Button } from "./components/ui/button";
import { Notice, RowsSkeleton } from "./components/ui/display";
import { LoginView } from "./views/LoginView";
import { CollectionView, type CollectionTab, type DeckPart } from "./views/CollectionView";
import { SetView } from "./views/SetView";
import { PortalView } from "./views/PortalView";
import { MarketView } from "./views/MarketView";
import { ScansProvider } from "./lib/scan/list";
import { DeckView } from "./views/DeckView";
import { SettingsView } from "./views/SettingsView";
import { AppearanceView } from "./views/AppearanceView";
import { dateTime, num, plural, shortDate } from "./lib/cards";
import { clearFilters } from "./lib/filters";
import { later } from "./lib/later";
import { paletteOf } from "./lib/uiPrefs";

const ValueView = later(() => import("./views/ValueView").then((m) => ({ default: m.ValueView })));
const ScanView = later(() => import("./views/ScanView").then((m) => ({ default: m.ScanView })));
const ForgeView = later(() => import("./views/ForgeView").then((m) => ({ default: m.ForgeView })));
const ImproveView = later(() => import("./views/ImproveView").then((m) => ({ default: m.ImproveView })));
const ShelfDeckView = later(() => import("./views/ShelfDeckView").then((m) => ({ default: m.ShelfDeckView })));
const ArchivistView = later(() => import("./views/ArchivistView").then((m) => ({ default: m.ArchivistView })));

const ROUTES: Record<string, NavRoute> = { coleccion: "collection", expansiones: "expansions", mazos: "decks", portal: "portal", mercado: "market", buscar: "market", archivista: "archivist", ajustes: "settings", escanear: "scan", crear: "forge", mejorar: "improve", catalogo: "shelf" };
/** Los apartados de Mazos que no son los propios. */
const DECK_PARTS = ["preconstruidos", "torneos"];

interface Loc { route: NavRoute; param: string | null }
function parse(hash: string): Loc {
  const [path, param] = hash.replace(/^#\/?/, "").split("/");
  if (path === "valoracion") return { route: "collection", param: "valor" };
  // Las listas de expansiones y de mazos están en Álbum. Sus fichas siguen teniendo pantalla propia.
  if (path === "expansiones" && !param) return { route: "collection", param: null };
  if (path === "mazos" && (!param || DECK_PARTS.includes(param))) return { route: "collection", param: param || "mazos" };
  return { route: ROUTES[path] ?? "portal", param: param ? decodeURIComponent(param) : null };
}
const isDetail = (l: Loc) => ((l.route === "expansions" || l.route === "decks" || l.route === "shelf") && l.param !== null) || l.param === "valor";

/** En qué apartado se está. La ficha de una expansión o de un mazo es del apartado desde el que se abrió. */
const sectionOf = (l: Loc): string => (isDetail(l) ? sectionOf(parse(list)) : l.route === "collection" ? `collection/${l.param ?? ""}` : l.route);

// Al volver de una expansión o un mazo, la lista sigue por donde estaba.
window.history.scrollRestoration = "manual";
const scrolls = new Map<string, number>();
let hash = window.location.hash;
let list = "#/coleccion";
window.addEventListener("scroll", () => { if (window.location.hash === hash) scrolls.set(hash, window.scrollY); }, { passive: true });

const OPENING_MS = 900, SLOW_MS = 4000;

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
  // Se entra con la sesión de este dispositivo sin esperar a renovarla: sin conexión también se abre.
  const [user, setUser] = useState<User | null>(storedUser);
  const [recovering, setRecovering] = useState(false), last = useRef(user?.id);

  useEffect(() => {
    const { data } = auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      // Si no se ha podido renovar por falta de red, la sesión sigue guardada. Solo se sale cuando deja de estarlo.
      const now = storedUser();
      // Entra otra cuenta sin haber cerrado la app: se empieza de cero, sin búsquedas ni filtros de la anterior.
      if (now && last.current && now.id !== last.current) return window.location.reload();
      last.current = now?.id ?? last.current;
      setUser((old) => (old?.id === now?.id && old?.email === now?.email ? old : now));
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useOpened(!user || recovering);

  if (!user || recovering) return <LoginView recovering={recovering} onRecovered={() => setRecovering(false)} />;
  return (
    <StoreProvider key={user.id} userId={user.id}>
      <DecksProvider><FollowsProvider><ScansProvider userId={user.id}><Main email={user.email} userId={user.id} /></ScansProvider></FollowsProvider></DecksProvider>
    </StoreProvider>
  );
}

function Main({ email, userId }: { email: string; userId: string }) {
  const { loading, error, freshness, sets, sync, reload, prefs, pending, refused, stuck } = useStore(), { news } = useFollows();
  const [{ route, param }, setLoc] = useState(() => parse(hash));
  const [online, setOnline] = useState(navigator.onLine);
  // Si el servidor tarda, se quita la portada y se dice qué se está viendo.
  const [slow, setSlow] = useState(false), waiting = freshness.state === "waiting";
  useEffect(() => { if (!waiting) { setSlow(false); return; } const t = setTimeout(() => setSlow(true), SLOW_MS); return () => clearTimeout(t); }, [waiting]);
  useOpened(!loading || slow);

  useEffect(() => {
    const onHash = () => {
      const from = parse(hash), prev = hash, was = sectionOf(from);
      hash = window.location.hash;
      const to = parse(hash);
      if (isDetail(to) && !isDetail(from)) list = from.route === "collection" && prev ? prev : "#/coleccion";
      if (sectionOf(to) !== was) clearFilters();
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

  const at = freshness.at && new Date(freshness.at), seen = !at ? "" : `Ves lo guardado ${at.toDateString() === new Date().toDateString() ? `hoy a las ${at.toLocaleTimeString("es-ES", { hour: "numeric", minute: "2-digit" })}` : `el ${dateTime(at.toISOString())}`}.`;
  const broken = pending.length > 0 && pending.every(isBroken);
  const queued = pending.length ? `${plural(pending.length, "cambio sin guardar: se guardará solo", "cambios sin guardar: se guardarán solos")}.` : "";
  const status = pending.length && (stuck || !online) ? plural(pending.length, "cambio sin guardar", "cambios sin guardar") : !online ? "Sin conexión" : sync?.prices_day ? `Precios: ${shortDate(sync.prices_day)}` : "Conectado";

  return (
    <AppShell active={route} status={status} news={news ? { market: "hay cartas que han llegado a tu precio" } : undefined}>
      {(!online || error || slow || stuck) && <div className="net mb-4"><Notice>{!online ? `Sin conexión. ${seen} ${queued || "Puedes sumar y quitar cartas: se guardarán al volver."}` : error ? `${error}${freshness.at ? ` ${seen} Se actualizará solo.` : ""} ${queued}` : stuck ? (broken ? `El servidor falla con ${plural(pending.length, "cambio", "cambios")}. Lo demás se guarda con normalidad. Lo tienes en Ajustes.` : `El servidor tarda en contestar. ${queued}`) : freshness.at ? `La conexión va lenta. ${seen}` : "La conexión va lenta. Sigo intentándolo."}
        {online && <Button variant="outline" onClick={() => void reload()}>Reintentar</Button>}</Notice></div>}
      {refused.length > 0 && route !== "settings" && <div className="refused-notice mb-4"><Notice>{refused.length === 1 ? "Un cambio no se ha podido guardar." : `${num(refused.length)} cambios no se han podido guardar.`}<Button asChild variant="outline"><a href="#/ajustes">Ver cuál{refused.length > 1 && "es"}</a></Button></Notice></div>}
      {loading ? <RowsSkeleton /> : sets.length === 0 ? null : (
        <Suspense fallback={<RowsSkeleton />}>
          {route === "collection" && (param === "valor" ? <ValueView /> : <CollectionView tab={DECK_PARTS.includes(param ?? "") ? "mazos" : (["cartas", "repetidas", "mazos"].includes(param ?? "") ? param : "expansiones") as CollectionTab} part={DECK_PARTS.includes(param ?? "") ? (param as DeckPart) : "mios"} />)}
          {route === "expansions" && param && <SetView key={param} code={param} back={list} />}
          {route === "decks" && param && <DeckView key={param} id={param} />}
          {route === "shelf" && param && <ShelfDeckView key={param} id={Number(param) || 0} />}
          {route === "forge" && <ForgeView part={param} />}
          {route === "improve" && param && <ImproveView key={param} id={param} />}
          {route === "portal" && <PortalView />}
          {route === "market" && <MarketView following={param === "siguiendo"} />}
          {route === "archivist" && <ArchivistView part={param} userId={userId} />}
          {route === "scan" && <ScanView part={param} />}
          {route === "settings" && (param === "apariencia" ? <AppearanceView /> : <SettingsView email={email} userId={userId} />)}
        </Suspense>
      )}
      <Toaster theme={paletteOf(prefs.theme) === "claro" ? "light" : "dark"} position="bottom-center" mobileOffset={{ bottom: "calc(5rem + env(safe-area-inset-bottom))" }}
        toastOptions={{ style: { background: "var(--card)", borderColor: "var(--input)", color: "var(--foreground)", fontFamily: "var(--font-sans)" }, actionButtonStyle: { background: "var(--primary)", color: "var(--primary-foreground)", height: 32, padding: "0 12px" } }} />
    </AppShell>
  );
}
