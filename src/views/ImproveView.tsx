import { useEffect, useRef, useState } from "react";
import { Copy, SearchX, WandSparkles } from "lucide-react";
import { toast } from "sonner";
import { errorText } from "../lib/api";
import { plural } from "../lib/cards";
import { useDecks, type Deck } from "../lib/decks";
import { cardsNamed, useForge, useFree } from "../lib/forge/client";
import { NO_TWEAK, cents, type Tweak } from "../lib/forge/order";
import type { Improved, Owned } from "../lib/forge/types";
import { LevelField, Money, StyleField } from "../components/forge/Form";
import { ResultSkeleton, SwapsResult, chosenCards } from "../components/forge/Results";
import { Button } from "../components/ui/button";
import { Empty, Notice, RowsSkeleton } from "../components/ui/display";
import { Field, Input, SwitchField } from "../components/ui/fields";
import { BackLink, Opening, toList, useMine } from "./ForgeView";

export function ImproveView({ id }: { id: string }) {
  const { decks, error, reload } = useDecks(), deck = decks?.find((d) => d.id === id);
  if (deck) return <Improve key={id} deck={deck} />;
  if (error) return <Notice>{error}<Button variant="outline" onClick={() => void reload()}>Reintentar</Button></Notice>;
  if (!decks) return <RowsSkeleton />;
  return <Empty icon={<SearchX size={32} strokeWidth={1.5} />} title="No encuentro ese mazo" text="Puede que lo hayas borrado."><Button asChild><a href="#/mazos">Ver mazos</a></Button></Empty>;
}

const rows = (d: Deck, board: "commander" | "main"): Owned => d.cards.filter((r) => r.board === board).map((r) => [r.card.name, r.quantity]);

/** Qué quitar y qué poner en un mazo propio de Commander. Nada cambia hasta que se elige y se aplica. */
function Improve({ deck }: { deck: Deck }) {
  const { forge, ready, bytes, error, retry } = useForge(), free = useFree(deck.id), { changeCard, create } = useDecks(), mine = useMine();
  const [style, setStyle] = useState("equilibrado"), [spend, setSpend] = useState("20"), [changes, setChanges] = useState("10"), [onlyMine, setOnlyMine] = useState(false), [level, setLevel] = useState(""), [noCombos, setNoCombos] = useState(false);
  const [result, setResult] = useState<Improved | null>(null), [tweak, setTweak] = useState(NO_TWEAK), [off, setOff] = useState<Set<number>>(() => new Set()), [busy, setBusy] = useState(false), [saving, setSaving] = useState(false), [failed, setFailed] = useState<string | null>(null), run = useRef(0);
  const compute = async (t: Tweak) => {
    if (!forge) return;
    const now = ++run.current;
    setTweak(t); setBusy(true); setFailed(null);
    try {
      const r = await forge.ask("improve", { from: { chiefs: rows(deck, "commander").map(([n]) => n), cards: rows(deck, "main") }, owned: free, changes: Math.min(40, Number(changes) || 10), wish: { style, themes: [], budget: onlyMine ? null : cents(spend), cardMax: null, avoid: [], noCombos, onlyMine, level: Number(level) || null, no: t.no, keep: t.keep, add: t.add, seed: 7 } });
      if (now !== run.current) return;
      if (r.kind === "no-lead") setFailed("No conozco al comandante de este mazo, así que no puedo mejorarlo."); else { setResult(r); setOff(new Set()); }
    } catch (e) { if (now === run.current) setFailed(errorText(e)); }
    if (now === run.current) setBusy(false);
  };
  useEffect(() => { if (forge) void compute(NO_TWEAK); }, [forge]);

  const chosen = result?.swaps.filter((_, k) => !off.has(k)) ?? [];
  const apply = async () => {
    setSaving(true);
    try {
      const found = await cardsNamed(chosen.flatMap((s) => (s.in ? [s.in.n] : []))), lost = chosen.filter((s) => s.in && !found.has(s.in.n)), own = mine();
      if (lost.length) throw new Error(`No encuentro ${lost.map((s) => s.in!.n).join(", ")}. Quita ese cambio y vuelve a probar.`);
      const front = (n: string) => n.split(" // ")[0], steps = chosen.flatMap((s) => {
        const row = s.out && deck.cards.find((r) => r.board === "main" && front(r.card.name) === front(s.out!.n)), card = s.in && found.get(s.in.n)!;
        return [...(row ? [{ card: row.card, d: -1 }] : []), ...(card ? [{ card: { ...card, id: own.get(card.oracle_id ?? card.id) ?? card.id }, d: 1 }] : [])];
      });
      for (const s of steps) changeCard(deck.id, s.card, "main", s.d);
      toast(`${plural(chosen.length, "cambio hecho", "cambios hechos")} en ${deck.name}`, { duration: 10_000, action: { label: "Deshacer", onClick: () => { for (const s of [...steps].reverse()) changeCard(deck.id, s.card, "main", -s.d); } } });
      window.location.hash = `#/mazos/${deck.id}`;
    } catch (e) { toast.error(errorText(e)); } finally { setSaving(false); }
  };
  const separate = async () => {
    if (!result) return;
    setSaving(true);
    try {
      const { list, lost } = await toList(chosenCards(result, off), mine());
      if (lost.length) throw new Error(`No encuentro ${lost.slice(0, 3).join(", ")}.`);
      const made = await create(`${deck.name}, mejorado`.slice(0, 80), "commander", list, { plan: "want", about: `Mejora de ${deck.name}, hecha con Grimorio.` });
      if (made) window.location.hash = `#/mazos/${made}`;
    } catch (e) { toast.error(errorText(e)); } finally { setSaving(false); }
  };

  return (
    <div className="improve flex flex-col gap-6">
      <BackLink href={`#/mazos/${deck.id}`}>{deck.name}</BackLink>
      <header className="flex flex-col gap-2"><h1>Mejorar el mazo</h1><p className="max-w-prose text-sm text-muted-foreground">Miro si le falta o le sobra algo, si lleva las tierras que necesita y qué cartas rinden menos. También puedo llevarlo a otro nivel de mesa. No cambio nada hasta que tú lo digas.</p></header>
      {!ready || !forge ? <Opening bytes={bytes} error={error} retry={retry} /> : <div className="lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start lg:gap-12">
        <form className="mb-8 flex flex-col gap-6 lg:mb-0" onSubmit={(e) => { e.preventDefault(); if (!busy) void compute(tweak); }}>
          <StyleField value={style} onValue={setStyle} />
          <LevelField value={level} onValue={setLevel} />
          <div className="flex flex-col gap-2"><SwitchField label="Solo con cartas que tengo" checked={onlyMine} onChecked={setOnlyMine} /><SwitchField label="Sin combos" checked={noCombos} onChecked={setNoCombos} /></div>
          <div className="grid grid-cols-2 gap-4">{!onlyMine && <Money label="Para gastar" value={spend} onValue={setSpend} />}<Field label="Cambios, como mucho"><Input className="text-foreground" inputMode="numeric" maxLength={2} value={changes} onChange={(e) => setChanges(e.target.value.replace(/\D/g, ""))} /></Field></div>
          <Button type="submit" variant="outline" className="go" disabled={busy}>{busy ? "Un momento…" : "Buscar cambios"}</Button>
        </form>
        <div className="min-w-0">{failed ? <Notice>{failed}</Notice> : !result ? <ResultSkeleton /> : <SwapsResult improved={result} forge={forge} busy={busy || saving} noCombos={noCombos} tweak={tweak} onTweak={(f) => void compute(f(tweak))} off={off} onOff={(k) => setOff((s) => { const n = new Set(s); if (!n.delete(k)) n.add(k); return n; })}>
          {result.swaps.length > 0 && <><Button className="apply grow sm:grow-0" disabled={busy || saving || !chosen.length} onClick={() => void apply()}><WandSparkles size={18} strokeWidth={1.75} />{chosen.length === 1 ? "Hacer el cambio" : `Hacer los ${chosen.length} cambios`}</Button>
            {!result.warnings.some((w) => w.startsWith("No conozco")) && <Button variant="outline" className="separate grow sm:grow-0" disabled={busy || saving} onClick={() => void separate()}><Copy size={18} strokeWidth={1.75} />En un mazo aparte</Button>}</>}</SwapsResult>}</div>
      </div>}
    </div>
  );
}
