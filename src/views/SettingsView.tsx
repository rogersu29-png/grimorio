import { useEffect, useState } from "react";
import { Download, LogOut } from "lucide-react";
import { forgetOutbox } from "../lib/outbox";
import { forget } from "../lib/saved";
import { forgetScans, useScans } from "../lib/scan/list";
import { auth } from "../lib/session";
import { useStore } from "../lib/store";
import { num, plural, pricesLate, shortDate } from "../lib/cards";
import { forgetTalks } from "../lib/archivist/talk";
import { PALETTES } from "../lib/uiPrefs";
import { Button } from "../components/ui/button";
import { SelectField, SwitchField } from "../components/ui/fields";
import { VersionField, ViewField } from "../components/FilterBar";
import { BackupSection } from "../components/BackupSection";
import { SyncSection } from "../components/SyncSection";

interface InstallEvent extends Event { prompt: () => Promise<void> }
let installEvent: InstallEvent | null = null;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvent = e as InstallEvent; window.dispatchEvent(new Event("grimorio-install")); });

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="flex flex-col gap-4 border-t pt-6"><h2 className="section">{title}</h2>{children}</section>
);

export function SettingsView({ email, userId }: { email: string; userId: string }) {
  const { prefs, setPrefs, sets, sync, pending } = useStore(), { scans } = useScans();
  const [leaving, setLeaving] = useState(false), lose = [pending.length && plural(pending.length, "cambio sin guardar", "cambios sin guardar"), scans.length && plural(scans.length, "carta escaneada sin añadir", "cartas escaneadas sin añadir")].filter(Boolean).join(" y ");
  const [canInstall, setCanInstall] = useState(installEvent !== null);
  useEffect(() => {
    const f = () => setCanInstall(true);
    window.addEventListener("grimorio-install", f);
    return () => window.removeEventListener("grimorio-install", f);
  }, []);
  const ready = sets.filter((s) => s.cards_synced_at).length;
  const logout = async () => {
    await auth.signOut({ scope: "local" });
    forgetTalks();
    forgetOutbox(userId);
    forgetScans(userId);
    await forget();
    // Se empieza de cero: búsquedas, filtros y pruebas a medias también eran de esta cuenta.
    window.location.hash = "";
    window.location.reload();
  };
  return (
    <div className="flex max-w-xl flex-col gap-6">
      <h1>Ajustes</h1>
      <fieldset className="palettes">
        <legend className="section mb-4 font-semibold">Color</legend>
        <div className="grid grid-cols-2 gap-2">
          {PALETTES.map((p) => (
            <label key={p.id} className="flex h-14 cursor-pointer items-center gap-3 rounded-md border border-border px-3 text-sm font-medium transition-colors hover:border-input active:bg-muted has-checked:border-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
              <input type="radio" name="paleta" className="sr-only" checked={prefs.theme === p.id} onChange={() => setPrefs({ theme: p.id })} />
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-input" style={{ background: p.colors[0] }} aria-hidden="true"><i className="size-3 rounded-full" style={{ background: p.colors[2] }} /></span>
              {p.name}
            </label>
          ))}
        </div>
      </fieldset>
      <Section title="Cartas">
        <SelectField label="Idioma" value={prefs.language} onValue={(v) => setPrefs({ language: v as "es" | "en" })} options={[{ code: "es", label: "Español cuando exista" }, { code: "en", label: "Inglés" }]} />
        <ViewField /><VersionField />
        <SwitchField label="Dar por hechas las tierras básicas en los mazos" checked={prefs.basics} onChecked={(basics) => setPrefs({ basics })} />
        <SwitchField label="Animaciones" checked={prefs.effects} onChecked={(effects) => setPrefs({ effects })} />
      </Section>
      <Section title="Instalar en este dispositivo">
        {window.matchMedia("(display-mode: standalone)").matches ? <p className="text-sm text-muted-foreground">Ya la estás usando instalada.</p>
          : canInstall ? <Button className="self-start" onClick={() => void installEvent?.prompt()}><Download size={18} strokeWidth={1.75} />Instalar Grimorio</Button>
          : <p className="text-sm text-muted-foreground">Abre el menú de Chrome y elige «Instalar» o «Añadir a pantalla de inicio».</p>}
      </Section>
      <Section title="Precios y catálogo">
        <p className="text-sm text-muted-foreground">
          {sync?.prices_day ? <>Los precios son los de Cardmarket del {shortDate(sync.prices_day)}{pricesLate(sync.prices_day) && <strong className="font-medium text-destructive"> (atrasados)</strong>}. </> : null}
          Se leen una vez al día y se guarda cada cambio. {num(ready)} de {num(sets.length)} expansiones descargadas.
          {(sync?.db_mb ?? 0) > 400 && <strong className="font-medium text-destructive"> El histórico ocupa {num(sync!.db_mb!)} de los 500 MB disponibles.</strong>}
          {sync?.last_error && <> Último aviso: {sync.last_error}</>}
        </p>
      </Section>
      <Section title="Sincronización"><SyncSection /></Section>
      <Section title="Copia de seguridad"><BackupSection /></Section>
      <Section title="Cuenta">
        <div className="flex flex-wrap items-center justify-between gap-4"><span className="min-w-0 truncate text-sm">{email}</span><Button variant="outline" onClick={() => (lose ? setLeaving(true) : void logout())}><LogOut size={18} strokeWidth={1.75} />Cerrar sesión</Button></div>
        {leaving && <div className="leaving flex flex-col gap-3 rounded-lg border border-destructive/50 p-4 text-sm"><p>Tienes {lose}. Si cierras sesión ahora, se pierden.</p><div className="flex flex-wrap gap-2"><Button variant="destructive" onClick={() => void logout()}>Sí, cerrar y perderlos</Button><Button variant="ghost" onClick={() => setLeaving(false)}>Cancelar</Button></div></div>}
      </Section>
      <p className="border-t pt-6 text-xs text-muted-foreground">Precios de Cardmarket. Datos e imágenes de Scryfall; histórico anterior al 28 dic 2026, de MTGJSON. El escáner usa modelos de dhvazquez (MIT), un índice con datos de maxhille (CC-BY 4.0) y el lector PaddleOCR (Apache 2.0). Ilustraciones, textos y símbolos de las cartas © Wizards of the Coast; el autor de cada ilustración figura en su carta. Grimorio es contenido de aficionado no oficial: Wizards ni lo aprueba ni lo respalda.</p>
    </div>
  );
}
