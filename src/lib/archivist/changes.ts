import { storedUser } from "../session";
import { supabase } from "../api";
import type { Board } from "../decks";

/** Qué puede hacer el Archivista en cada zona. «Ejecutar» sin preguntar no existe. */
export interface Permissions {
  enabled: boolean;
  read_catalog: boolean; read_prices: boolean; read_collection: boolean; read_decks: boolean;
  propose_collection: boolean; propose_decks: boolean;
}
export const ALL_ON: Permissions = { enabled: true, read_catalog: true, read_prices: true, read_collection: true, read_decks: true, propose_collection: true, propose_decks: true };
const COLS = Object.keys(ALL_ON).join(",");

export interface CopyOp { card: string; name: string; /** «The Hobbit 116» */ print?: string; finish: string; language: string; condition: string; before: number; after: number }
export interface DeckOp { card: string; name: string; board: Board; before: number; after: number; pinned?: boolean }
export interface NewDeckOp { name: string; format: string; cards: { card: string; board: Board; quantity: number; pinned: boolean }[] }
interface Base { id: string; deck_id: string | null; deck_name: string | null; status: "pending" | "applied" | "discarded" | "stale" | "undone"; result: string | null; created_at: string; closed_at: string | null }
export type Change = Base & ({ area: "collection"; ops: CopyOp[] } | { area: "deck"; ops: DeckOp[] } | { area: "new_deck"; ops: NewDeckOp[] });
type Draft<T> = Omit<T, "before" | "name" | "pinned">;

async function call(name: string, args: Record<string, unknown>): Promise<Change> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data as Change;
}
export const proposeCopies = (ops: Draft<CopyOp>[]) => call("archivist_propose", { p_area: "collection", p_deck: null, p_ops: ops });
export const proposeDeck = (deck: string, ops: Draft<DeckOp>[]) => call("archivist_propose", { p_area: "deck", p_deck: deck, p_ops: ops });
export const proposeNewDeck = (op: NewDeckOp) => call("archivist_propose", { p_area: "new_deck", p_deck: null, p_ops: [op] });
export const applyChange = (id: string) => call("archivist_apply", { p_id: id });
export const discardChange = (id: string) => call("archivist_discard", { p_id: id });
export const undoChange = (id: string) => call("archivist_undo", { p_id: id });

export async function fetchChanges(): Promise<Change[]> {
  const { data, error } = await supabase.from("archivist_changes").select("id,area,deck_id,deck_name,ops,status,result,created_at,closed_at").order("created_at", { ascending: false }).limit(200);
  if (error) throw error;
  return data as Change[];
}
export async function fetchPermissions(): Promise<Permissions> {
  const { data, error } = await supabase.from("archivist_settings").select(COLS).maybeSingle();
  if (error) throw error;
  return (data as Permissions | null) ?? ALL_ON;
}
export async function savePermissions(p: Permissions) {
  const user = storedUser();
  const { error } = await supabase.from("archivist_settings").upsert({ ...p, user_id: user?.id, updated_at: new Date().toISOString() });
  if (error) throw error;
}
