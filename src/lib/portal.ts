import { useCallback, useEffect, useState } from "react";
import { CARD_COLS, errorText, supabase, type Card } from "./api";
import { useStore } from "./store";

/** Una carta que se mueve: precio de la última lectura y el de siete días antes. */
export interface Mover { kind: "up" | "down" | "random"; price: number; prev: number; day: string; prev_day: string; card: Card }
export interface Headline { id: number; source: keyof typeof SOURCES; title: string; url: string; rumor: boolean; published_at: string }
/** Un torneo con fecha o, sin ella, una liga con varias citas al año. */
export interface Tournament { id: number; name: string; format: string; city: string; place: string | null; starts: string | null; ends: string | null; note: string | null; url: string }

export const SOURCES = { godcards: { name: "GodCards", lang: "es" }, mtggoldfish: { name: "MTGGoldfish", lang: "en" } } as const;
/** Qué se juega en cada formato, dicho en corto. */
export const FORMATS: Record<string, string> = {
  Commander: "Mazos de 100 cartas sin repetir, en mesas de cuatro", Standard: "Mazos de 60 cartas, solo expansiones recientes", Modern: "Mazos de 60 cartas, desde 2003",
  Pioneer: "Mazos de 60 cartas, desde 2012", Legacy: "Mazos de 60 cartas de cualquier época", Pauper: "Mazos de 60 cartas, solo comunes", Limitado: "Abres sobres y juegas con lo que te toca"
};
/** Dónde se buscan los torneos de tienda. Grimorio no copia sus listas: solo lleva a ellas. */
export const STORES = [
  { name: "Buscador oficial de Magic", text: "Tiendas y torneos cerca de ti", url: "https://locator.wizards.com/" },
  { name: "Oazis", text: "Torneos de tienda por ciudad y día", url: "https://oazis.app/es" },
  { name: "DeckLab", text: "Calendario de torneos de Magic", url: "https://decklab.es/torneos-magic/" }
];

export async function fetchMovers(): Promise<Mover[]> {
  const { data, error } = await supabase.from("market_movers").select(`kind,price,prev,day,prev_day,card:cards(${CARD_COLS})`).order("kind").order("pos");
  if (error) throw error;
  const list = data as unknown as Mover[], last = list.reduce((d, m) => (m.day > d ? m.day : d), "");
  // Las filas de una lectura anterior son huecos sin rellenar.
  return list.filter((m) => m.day === last);
}
export async function fetchNews(): Promise<Headline[]> {
  const { data, error } = await supabase.from("news").select("id,source,title,url,rumor,published_at").order("published_at", { ascending: false }).limit(40);
  if (error) throw error;
  return data as Headline[];
}
export async function fetchTournaments(): Promise<Tournament[]> {
  const { data, error } = await supabase.from("events").select("id,name,format,city,place,starts,ends,note,url").order("starts", { nullsFirst: false }).order("id");
  if (error) throw error;
  return data as Tournament[];
}

const cache = new Map<unknown, unknown>(), asked = new Map<unknown, number>();
/** Enseña al momento lo último que se cargó y lo renueva al entrar y al volver a la app. */
export function useLoaded<T>(load: () => Promise<T>) {
  const { stamp } = useStore(), [data, setData] = useState<T | null>(() => (cache.get(load) as T | undefined) ?? null), [error, setError] = useState<string | null>(null);
  const run = useCallback(async () => {
    try { const d = await load(); cache.set(load, d); asked.set(load, Date.now()); setData(d); setError(null); } catch (e) { setError(errorText(e)); }
  }, [load]);
  // Al abrir, la colección termina de leerse un momento después: no hace falta pedirlo otra vez.
  useEffect(() => { if (Date.now() - (asked.get(load) ?? 0) > 10_000) void run(); }, [run, load, stamp]);
  return { data, error, run };
}
