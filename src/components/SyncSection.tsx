import { useState } from "react";
import { Check, CloudOff, RefreshCw, TriangleAlert } from "lucide-react";
import { dateTime, displayName, plural } from "../lib/cards";
import { useDecks } from "../lib/decks";
import { isBroken, type Entry } from "../lib/outbox";
import { useStore } from "../lib/store";
import { Button } from "./ui/button";

const FEW = 8;
const signed = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);

/** Qué falta por guardar, qué no se ha podido guardar y de cuándo es lo que se ve. */
export function SyncSection() {
  const { pending: all, refused, stuck, freshness, flush, dismiss, forget, prefs, reload } = useStore(), { decks, reload: reloadDecks } = useDecks();
  const [sure, setSure] = useState("");
  const broken = all.filter(isBroken), pending = all.filter((e) => !isBroken(e));
  const send = (now?: boolean) => void flush(now).then((ok) => { if (ok) void reload(); });
  const where = (e: Entry) => (e.op === "set_deck_card" ? `en ${decks?.find((d) => d.id === e.p.deck)?.name ?? "un mazo"}` : "en tu colección"), rest = pending.length - FEW;
  return (
    <div className="sync flex flex-col gap-4 text-sm">
      {!pending.length ? !broken.length && <p className="flex items-center gap-2"><Check size={18} strokeWidth={1.75} className="shrink-0 text-(--up)" aria-hidden="true" />Todo guardado.{freshness.at && <span className="text-muted-foreground">Última lectura: {dateTime(freshness.at)}.</span>}</p> : <>
        <p className="flex items-center gap-2 font-medium"><CloudOff size={18} strokeWidth={1.75} className="shrink-0 text-primary" aria-hidden="true" />{plural(pending.length, "cambio sin guardar", "cambios sin guardar")}</p>
        <p className="text-muted-foreground">Están en este dispositivo y se envían solos al volver la conexión. No cierres sesión hasta entonces.</p>
        <ul>{pending.slice(0, FEW).map((e) => <li key={e.key} className="flex min-h-11 items-center gap-3 border-b py-2 last:border-0"><b className="w-8 shrink-0 font-semibold">{signed(Number(e.p.delta))}</b><span className="min-w-0 flex-1"><span className="block truncate">{displayName(e.card, prefs.language)}</span><span className="block truncate text-xs text-muted-foreground">{where(e)}, {dateTime(e.at)}</span></span></li>)}</ul>
        {rest > 0 && <p className="text-muted-foreground">Y {plural(rest, "cambio más", "cambios más")}.</p>}
        <Button variant="outline" className="self-start" disabled={!navigator.onLine} onClick={() => send()}><RefreshCw size={18} strokeWidth={1.75} />{stuck ? "Reintentar" : "Enviar ahora"}</Button></>}
      {broken.length > 0 && <div className="broken flex flex-col gap-3 rounded-lg border border-primary/50 p-4">
        <p className="flex items-center gap-2 font-medium"><TriangleAlert size={18} strokeWidth={1.75} className="shrink-0 text-primary" aria-hidden="true" />{plural(broken.length, "cambio con el que falla el servidor", "cambios con los que falla el servidor")}</p>
        <p className="text-muted-foreground">Siguen apuntados en este dispositivo y se vuelven a probar solos. Los de otras cartas se guardan con normalidad.</p>
        <ul>{broken.map((e) => <li key={e.key} className="flex flex-col gap-2 border-b py-3 last:border-0">
          <span className="min-w-0"><span className="block truncate">{signed(Number(e.p.delta))} {displayName(e.card, prefs.language)}</span><span className="block text-xs text-muted-foreground">{where(e)}, {dateTime(e.at)}. {plural(e.tries, "intento", "intentos")}.{e.after && ` Próximo: ${dateTime(e.after)}.`}</span></span>
          {sure === e.key ? <span className="flex flex-wrap items-center gap-2"><span className="w-full text-xs text-muted-foreground">{e.sent ? "No se sabe si llegó a guardarse. Al descartarlo, verás lo que tenga el servidor." : "Este cambio no se guardará. Al descartarlo, verás lo que tenga el servidor."}</span>
              <Button variant="destructive" onClick={() => { forget(e.key); void reload(); if (e.op === "set_deck_card") void reloadDecks(); }}>Sí, descartar</Button><Button variant="ghost" onClick={() => setSure("")}>Cancelar</Button></span>
            : <Button variant="ghost" className="-ml-3 self-start px-3" onClick={() => setSure(e.key)}>Descartar</Button>}
        </li>)}</ul>
        <Button variant="outline" className="self-start" disabled={!navigator.onLine} onClick={() => send(true)}><RefreshCw size={18} strokeWidth={1.75} />Probar ahora</Button></div>}
      {refused.length > 0 && <div className="refused flex flex-col gap-2 rounded-lg border border-destructive/50 p-4">
        <p className="font-medium">{plural(refused.length, "cambio no se ha podido guardar", "cambios no se han podido guardar")}</p>
        <ul>{refused.map((r) => <li key={r.key} className="flex items-center gap-3 border-b py-2 last:border-0"><span className="min-w-0 flex-1"><span className="block truncate">{signed(r.delta)} {displayName(r.card, prefs.language)}</span><span className="block text-xs text-muted-foreground">{r.why}</span></span><Button variant="ghost" className="px-3" onClick={() => dismiss(r.key)}>Entendido</Button></li>)}</ul></div>}
    </div>
  );
}
