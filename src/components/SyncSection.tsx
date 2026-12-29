import { Check, CloudOff, RefreshCw } from "lucide-react";
import { dateTime, displayName, plural } from "../lib/cards";
import { useDecks } from "../lib/decks";
import type { Entry } from "../lib/outbox";
import { useStore } from "../lib/store";
import { Button } from "./ui/button";

const FEW = 8;
const signed = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);

/** Qué falta por guardar, qué no se ha podido guardar y de cuándo es lo que se ve. */
export function SyncSection() {
  const { pending, refused, stuck, freshness, flush, dismiss, prefs, reload } = useStore(), { decks } = useDecks();
  const where = (e: Entry) => (e.op === "set_deck_card" ? `en ${decks?.find((d) => d.id === e.p.deck)?.name ?? "un mazo"}` : "en tu colección"), rest = pending.length - FEW;
  return (
    <div className="sync flex flex-col gap-4 text-sm">
      {!pending.length ? <p className="flex items-center gap-2"><Check size={18} strokeWidth={1.75} className="shrink-0 text-(--up)" aria-hidden="true" />Todo guardado.{freshness.at && <span className="text-muted-foreground">Última lectura: {dateTime(freshness.at)}.</span>}</p> : <>
        <p className="flex items-center gap-2 font-medium"><CloudOff size={18} strokeWidth={1.75} className="shrink-0 text-primary" aria-hidden="true" />{plural(pending.length, "cambio sin guardar", "cambios sin guardar")}</p>
        <p className="text-muted-foreground">Están en este dispositivo y se envían solos al volver la conexión. No cierres sesión hasta entonces.</p>
        <ul>{pending.slice(0, FEW).map((e) => <li key={e.key} className="flex min-h-11 items-center gap-3 border-b py-2 last:border-0"><b className="w-8 shrink-0 font-semibold">{signed(Number(e.p.delta))}</b><span className="min-w-0 flex-1"><span className="block truncate">{displayName(e.card, prefs.language)}</span><span className="block truncate text-xs text-muted-foreground">{where(e)}, {dateTime(e.at)}</span></span></li>)}</ul>
        {rest > 0 && <p className="text-muted-foreground">Y {plural(rest, "cambio más", "cambios más")}.</p>}
        <Button variant="outline" className="self-start" disabled={!navigator.onLine} onClick={() => void flush().then((ok) => { if (ok) void reload(); })}><RefreshCw size={18} strokeWidth={1.75} />{stuck ? "Reintentar" : "Enviar ahora"}</Button></>}
      {refused.length > 0 && <div className="refused flex flex-col gap-2 rounded-lg border border-destructive/50 p-4">
        <p className="font-medium">{plural(refused.length, "cambio no se ha podido guardar", "cambios no se han podido guardar")}</p>
        <ul>{refused.map((r) => <li key={r.key} className="flex items-center gap-3 border-b py-2 last:border-0"><span className="min-w-0 flex-1"><span className="block truncate">{signed(r.delta)} {displayName(r.card, prefs.language)}</span><span className="block text-xs text-muted-foreground">{r.why}</span></span><Button variant="ghost" className="px-3" onClick={() => dismiss(r.key)}>Entendido</Button></li>)}</ul></div>}
    </div>
  );
}
