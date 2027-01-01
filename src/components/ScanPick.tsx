import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { errorText, searchCards, type Card, type Finish } from "../lib/api";
import { copiesOf, defaults, finishLabel, langLabel, plural } from "../lib/cards";
import { cn } from "../lib/cn";
import { CARD_LANGUAGES, RARITY_LABEL_MAP } from "../lib/mtg";
import { useScans, type Scan } from "../lib/scan/list";
import { useStore } from "../lib/store";
import { CardImage } from "./CardList";
import { NumberedName } from "./Mana";
import { Button } from "./ui/button";
import { Notice, RowsSkeleton } from "./ui/display";
import { SearchInput, SelectField } from "./ui/fields";

/** Cómo se cuenta en una línea lo que se sabe de un escaneo. */
export function scanText(s: Scan): { title: string; detail: string } {
  if (s.state === "ready") return { title: s.card!.name, detail: `${langLabel(s.language).toLowerCase()}, ${finishLabel(s.finish).toLowerCase()}` };
  if (s.state === "wait") return { title: "Sin conexión", detail: "Se sabrá qué carta es cuando vuelva internet" };
  if (s.state === "none") return { title: "No se reconoce", detail: "Prueba con más luz y sin reflejos, o búscala por su nombre" };
  const n = plural(s.options.length, "versión", "versiones");
  if (s.why === "versions") return { title: s.options[0].name, detail: `La ilustración sale en ${n}` };
  return { title: s.options.length === 1 ? "¿Es esta carta?" : "Hay varias posibles", detail: s.why === "text" ? "La ilustración no se ve bien, pero sí el número" : "La foto no se ve bien del todo" };
}

const YEAR = (d: string | null | undefined) => (d ? d.slice(0, 4) : "");

export function ScanPick({ scan, onDone }: { scan: Scan; onDone: () => void }) {
  const { byCard, setMap, prefs } = useStore(), { update } = useScans();
  const [card, setCard] = useState<Card | null>(scan.card), [finish, setFinish] = useState<Finish>(scan.finish), [language, setLanguage] = useState(scan.language), [search, setSearch] = useState(scan.state === "none");
  const [q, setQ] = useState(""), [found, setFound] = useState<Card[] | null>(null), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) { setFound(null); setBusy(false); return; }
    let live = true;
    const stop = new AbortController();
    setBusy(true);
    const t = setTimeout(() => searchCards(text, stop.signal).then((c) => { if (live) { setFound(c); setError(null); } }).catch((e) => live && setError(errorText(e))).finally(() => live && setBusy(false)), 300);
    return () => { live = false; stop.abort(); clearTimeout(t); };
  }, [q]);

  const options = search ? (found ?? []).slice(0, 60) : scan.options, mixed = search || (scan.state === "pick" && scan.why !== "versions") || new Set(options.map((c) => c.oracle_id)).size > 1, { title, detail } = scanText(scan);
  const pick = (c: Card) => {
    setCard(c);
    if (!c.finishes.includes(finish)) setFinish(defaults(c, prefs.language).finish);
    // De esa versión no hubo en español.
    if (language === "es" && !c.id_es) setLanguage(c.lang);
  };
  const save = () => { update(scan.id, { state: "ready", card, finish, language, stamped: false, options: scan.options.some((c) => c.id === card!.id) ? scan.options : [card!, ...scan.options] }); onDone(); };
  const why = scan.state === "ready" ? (scan.stamped ? "Hay otra igual con un sello, de promoción o de The List. Si la tuya lo lleva, elígela." : "Puedes cambiar la versión, el idioma o el acabado.")
    : scan.why === "versions" ? `${detail} y ${scan.seen?.printed.number ? "el número de abajo no basta para saber cuál" : "el número de abajo no se lee bien"}.` : scan.state === "none" ? "Prueba con más luz y sin reflejos, o búscala por su nombre." : `${detail}. Comprueba cuál es.`;
  return (
    <div className="scan-pick flex max-w-2xl flex-col gap-6 pb-24 md:pb-0">
      <h1>{search ? "Buscar la carta" : scan.state === "ready" ? "Cambiar datos" : mixed ? "¿Qué carta es?" : "¿Qué versión es?"}</h1>
      <div className="flex items-center gap-4">
        {scan.photo && <img src={scan.photo} alt="Tu foto" className="aspect-[63/88] w-28 shrink-0 rounded-[4.75%/3.4%] object-cover" />}
        <div className="flex min-w-0 flex-col gap-2"><p className="font-medium">{!mixed && options[0] ? <NumberedName card={card ?? options[0]} /> : title}</p><p className="text-sm text-muted-foreground">{why}</p></div>
      </div>
      {search && <div className="flex"><SearchInput label="Nombre de la carta" autoFocus value={q} onValue={setQ} /></div>}
      {error && <Notice>{error}</Notice>}
      {busy && !found && <RowsSkeleton rows={3} />}
      {search && found?.length === 0 && !busy && <p className="text-sm text-muted-foreground">No hay ninguna carta con ese nombre.</p>}
      {options.length > 0 && <div role="radiogroup" aria-label="Versiones" className="flex flex-col gap-2">{options.map((c) => {
        const set = setMap.get(c.set_code), n = copiesOf(byCard.get(c.id)), on = card?.id === c.id;
        return (
          <button key={c.id} type="button" role="radio" aria-checked={on} onClick={() => pick(c)} className={cn("flex min-h-16 w-full items-center gap-3 rounded-lg border px-4 py-3 text-left transition-colors hover:bg-muted/60 active:bg-muted", on ? "border-primary" : "border-border")}>
            {mixed && <CardImage card={c} lang={language} size="small" className="w-11 shrink-0" />}
            <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{mixed ? <NumberedName card={c} /> : set?.name ?? c.set_code.toUpperCase()}</span>
              <span className="block text-xs text-muted-foreground">{mixed ? set?.name ?? c.set_code.toUpperCase() : c.collector_number}, {(RARITY_LABEL_MAP[c.rarity] ?? c.rarity).toLowerCase()}{set?.released_at && `, ${YEAR(set.released_at)}`}{n > 0 && <span className="text-foreground">. Tienes {plural(n, "copia", "copias")}</span>}</span></span>
            <span className={cn("grid size-5 shrink-0 place-items-center rounded-full border", on ? "border-primary" : "border-input")} aria-hidden="true">{on && <i className="size-2.5 rounded-full bg-primary" />}</span></button>
        );
      })}</div>}
      {card && <div className="grid grid-cols-2 gap-4">
        <SelectField label="Idioma" value={language} onValue={setLanguage} options={CARD_LANGUAGES} />
        <SelectField label="Acabado" value={finish} onValue={(v) => setFinish(v as Finish)} options={card.finishes.map((f) => ({ code: f, label: finishLabel(f) }))} />
      </div>}
      <div className="flex flex-col gap-2">
        <Button disabled={!card} onClick={save}>{!card ? "Elige una versión" : scan.state === "ready" ? "Guardar" : "Poner en la lista"}</Button>
        {search ? scan.options.length > 0 && <Button variant="outline" onClick={() => { setSearch(false); setCard(scan.card); }}>Volver a las propuestas</Button>
          : <Button variant="outline" onClick={() => { setSearch(true); setCard(null); }}><Search size={18} strokeWidth={1.75} />No es ninguna, buscar por nombre</Button>}
      </div>
    </div>
  );
}
