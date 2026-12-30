import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { errorText, supabase, type Card } from "../api";
import { cardKey, matchCards, useDecks } from "../decks";
import { readSaved, save } from "../saved";
import { useStore } from "../store";
import pack from "./pack.json";
import type { Api, Owned, Ready, Reply } from "./types";

type File = keyof typeof pack.files;
const CACHE = "creador", urlOf = (f: File) => new URL(`creador/${f}?v=${pack.files[f].hash}`, document.baseURI).href;
/** Cuándo se analizaron las cartas: las que han salido después no se proponen. */
export const CARDS_DAY = pack.day;
const FIRST: File[] = ["cartas.dat", "apoyo.dat", "claves.dat"];
export const FIRST_BYTES = FIRST.reduce((n, f) => n + pack.files[f].bytes, 0);

/** Lo guardado en el dispositivo o, la primera vez, lo descargado. */
async function read(f: File, onBytes: (n: number) => void = () => undefined): Promise<ArrayBuffer> {
  const url = urlOf(f), cache = await caches.open(CACHE).catch(() => null), had = await cache?.match(url);
  if (had) { onBytes(pack.files[f].bytes); return had.arrayBuffer(); }
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error("No se han podido descargar las cartas. Inténtalo de nuevo.");
  const parts: BlobPart[] = [], reader = res.body.getReader();
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value as BlobPart); onBytes(value.length); }
  const blob = new Blob(parts);
  if (blob.size !== pack.files[f].bytes) throw new Error("La descarga ha llegado incompleta. Inténtalo de nuevo.");
  // Al guardar la nueva se borran las de antes.
  if (cache) { await cache.put(url, new Response(blob)).catch(() => undefined); for (const r of await cache.keys()) if (!(Object.keys(pack.files) as File[]).some((x) => urlOf(x) === r.url)) await cache.delete(r); }
  return blob.arrayBuffer();
}

/** Los precios de hoy, una vez al día. Sin conexión valen los últimos que se leyeron. */
async function readPrices(user: string, day: string): Promise<ArrayBuffer | null> {
  const old = await readSaved<{ day: string; text: string }>(user, "precios-crear");
  let text = old?.data.day === day ? old.data.text : "";
  if (!text) {
    const { data, error } = await supabase.rpc("staple_prices");
    if (!error && data) { text = data as string; void save(user, "precios-crear", { day, text }); } else text = old?.data.text ?? "";
  }
  return text ? Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer : null;
}

/** El hilo que hace las cuentas. */
export class Forge {
  private worker = new Worker(new URL("./forger.ts", import.meta.url), { type: "module" });
  private waiting = new Map<number, { ok: (v: never) => void; bad: (e: Error) => void }>();
  private next = 0; private lines: Promise<string[]> | null = null;
  constructor() {
    this.worker.onmessage = ({ data }: MessageEvent<Reply>) => { const w = this.waiting.get(data.id); this.waiting.delete(data.id); if (!w) return; if ("bad" in data) w.bad(new Error(data.bad)); else w.ok(data.ok as never); };
    this.worker.onerror = () => { for (const w of this.waiting.values()) w.bad(new Error("El creador de mazos se ha parado. Vuelve a abrirlo.")); this.waiting.clear(); };
  }
  ask<K extends keyof Api>(what: K, given: Api[K]["with"], move: Transferable[] = []): Promise<Api[K]["gives"]> {
    return new Promise((ok, bad) => { const id = ++this.next; this.waiting.set(id, { ok, bad }); this.worker.postMessage({ id, do: what, with: given }, move); });
  }
  async open(user: string, day: string, onBytes: (n: number) => void): Promise<Ready> {
    const [cards, support, keys, prices] = await Promise.all([...FIRST.map((f) => read(f, onBytes)), readPrices(user, day).catch(() => null)]) as [ArrayBuffer, ArrayBuffer, ArrayBuffer, ArrayBuffer | null];
    return this.ask("open", { cards, support, keys, prices }, [cards, support, keys, ...(prices ? [prices] : [])]);
  }
  /** Qué hace cada carta, en una frase. Se descarga la primera vez que se pide una. */
  text(i: number): Promise<string> {
    this.lines ??= read("textos.dat").then((b) => this.ask("texts", b, [b]));
    this.lines.catch(() => { this.lines = null; });
    return this.lines.then((l) => l[i] ?? "");
  }
  close() { this.worker.terminate(); this.waiting.clear(); }
}

/** Abre el creador al entrar en la pantalla y lo cierra al salir, para no ocupar memoria. */
export function useForge() {
  const { userId, sync } = useStore(), day = useRef("");
  day.current = sync?.prices_day ?? "";
  const [state, setState] = useState<{ forge: Forge; ready: Ready } | null>(null), [bytes, setBytes] = useState(0), [error, setError] = useState<string | null>(null), [turn, setTurn] = useState(0);
  useEffect(() => {
    let live = true;
    const forge = new Forge();
    setBytes(0); setError(null); setState(null);
    forge.open(userId, day.current, (n) => live && setBytes((b) => b + n)).then((ready) => live && setState({ forge, ready })).catch((e) => live && setError(errorText(e)));
    return () => { live = false; forge.close(); };
  }, [userId, turn]);
  return { forge: state?.forge ?? null, ready: state?.ready ?? null, bytes, error, retry: useCallback(() => setTurn((n) => n + 1), []) };
}

/** Las cartas que se pueden usar: las que se tienen menos las reservadas en mazos montados. «except»: el mazo que se está mejorando. */
export function useFree(except?: string): Owned {
  const { items } = useStore(), { owned, holds } = useDecks();
  return useMemo(() => {
    const names = new Map(items.map((i) => [cardKey(i.card), i.card.name]));
    return [...owned].flatMap(([k, n]): Owned => { const free = n - (holds.get(k) ?? []).reduce((s, h) => s + (h.deck.id === except ? 0 : h.n), 0), name = names.get(k); return name && free > 0 ? [[name, free]] : []; });
  }, [items, owned, holds, except]);
}

const known = new Map<string, Card>();
/** Las fichas de esas cartas, por su nombre en inglés. Si se tiene alguna edición, esa. */
export async function cardsNamed(names: string[]): Promise<Map<string, Card>> {
  const missing = [...new Set(names)].filter((n) => !known.has(n));
  if (missing.length) { const found = await matchCards(missing.map((name) => ({ name }))); missing.forEach((n, i) => { const hit = found.get(i); if (hit) known.set(n, hit.card); }); }
  return new Map(names.flatMap((n) => { const c = known.get(n); return c ? [[n, c] as const] : []; }));
}
/** Lo mismo, para una pantalla: mientras llegan, o sin conexión, el mapa está vacío y se ven solo los nombres. */
export function useCards(names: string[]): Map<string, Card> {
  const { items } = useStore(), key = names.join("|"), [got, setGot] = useState<Map<string, Card>>(() => new Map());
  useEffect(() => {
    let live = true;
    if (names.length) cardsNamed(names).then((m) => live && setGot(m)).catch(() => undefined);
    return () => { live = false; };
  }, [key]);
  return useMemo(() => {
    const mine = new Map(items.map((i) => [cardKey(i.card), i.card]));
    return new Map([...got].map(([n, c]) => [n, mine.get(cardKey(c)) ?? c]));
  }, [got, items]);
}
