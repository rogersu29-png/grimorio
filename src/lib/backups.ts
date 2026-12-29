import { supabase } from "./api";
import { PALETTES, type UiPrefs } from "./uiPrefs";

/** Una copia guardada en la nube. «daily» es la automática; «before», cómo estaba todo antes de restaurar. */
export interface Backup { id: string; kind: "daily" | "before"; copies: number; decks: number; made_at: string; checked_at: string }
/** Lo que va en el archivo. La base de datos lee colección, mazos y seguimiento; los ajustes son de este dispositivo. */
export interface BackupFile { app: "grimorio"; version: number; made_at?: string; items: { quantity: number }[]; decks: unknown[]; follows: unknown[]; prefs?: Partial<UiPrefs> }
interface Named { name: string; name_es: string | null; n: number }
/** Qué cambia al restaurar. «saved» es la copia de cómo estaba, para poder deshacer. */
export interface Changes {
  same: boolean; saved: string | null;
  cards: { now: number; after: number; gain: number; loss: number; moved: number; gains: Named[]; losses: Named[] };
  decks: { now: number; after: number; new: string[]; gone: string[]; changed: string[] };
  follows: number; lost: number; lost_names: string[];
}
export type Source = { file: BackupFile } | { id: string };

export async function fetchBackups(): Promise<Backup[]> {
  const { data, error } = await supabase.from("backups").select("id,kind,copies,decks,made_at,checked_at").order("made_at", { ascending: false }).limit(100);
  if (error) throw error;
  return data as Backup[];
}

/** La copia automática pasa cada madrugada. Si la última revisión tiene más de dos días, algo falla. */
export async function backupLate(oldest: string | null): Promise<string | null> {
  const { data, error } = await supabase.from("backups").select("checked_at").eq("kind", "daily").order("checked_at", { ascending: false }).limit(1);
  if (error) throw error;
  const last = (data[0]?.checked_at as string | undefined) ?? oldest;
  return last && isLate(last) ? last : null;
}
export const isLate = (iso: string) => Date.now() - Date.parse(iso) > 2 * 864e5;

export async function makeBackup(prefs: UiPrefs): Promise<BackupFile> {
  const { data, error } = await supabase.rpc("backup_data");
  if (error) throw error;
  const { app, version, ...rest } = data as BackupFile;
  return { app, version, made_at: new Date().toISOString(), ...rest, prefs };
}
export const copiesIn = (f: BackupFile) => f.items.reduce((n, i) => n + i.quantity, 0);

/** Con el día en el nombre, para distinguirlas en la carpeta de descargas. */
export function saveFile(f: BackupFile) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(f, null, 1)], { type: "application/json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `grimorio-copia-${new Date().toLocaleDateString("sv-SE")}.json` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function readFile(file: File): Promise<BackupFile> {
  let data: unknown;
  try { data = JSON.parse(await file.text()); } catch { data = null; }
  const f = data as BackupFile | null;
  if (!f || f.app !== "grimorio" || !Array.isArray(f.items) || !Array.isArray(f.decks) || !Array.isArray(f.follows)) throw new Error("Este archivo no es una copia de Grimorio o está incompleto.");
  return f;
}

/** Sin «apply» solo cuenta qué cambiaría. */
export async function restore(from: Source, apply: boolean): Promise<Changes> {
  let content: Partial<BackupFile> | null = null;
  if ("file" in from) { content = { ...from.file }; delete content.prefs; }
  const { data, error } = await supabase.rpc("restore_data", { p_content: content, p_backup: "id" in from ? from.id : null, p_apply: apply });
  if (error) throw error;
  return data as Changes;
}

/** Los ajustes del archivo que valen y son distintos de los de ahora. */
export function prefChanges(from: Source, now: UiPrefs): Partial<UiPrefs> | null {
  const p = "file" in from ? from.file.prefs : undefined;
  if (!p || typeof p !== "object") return null;
  const out = Object.fromEntries(Object.entries(p).filter(([k, v]) => k in now && typeof v === typeof now[k as keyof UiPrefs] && v !== now[k as keyof UiPrefs])) as Partial<UiPrefs>;
  if (out.theme && !PALETTES.some((x) => x.id === out.theme)) delete out.theme;
  return Object.keys(out).length ? out : null;
}
