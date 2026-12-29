// Lo que se ve antes de que la mesa cambie: golpes, hechizos que vuelan, cartas que caen.
import { flushSync } from "react-dom";
import { aimed, def, type Aim, type Event, type Match, type Side } from "../lib/match/engine.ts";
import { bolt, cardEl, fly, impact, itemEl, lunge, middle, pileEl, pop, pulse, seatEl, vanish, wait } from "./motion.ts";

const COLOR: Record<string, string> = { pump: "#b8f28a", counters: "#b8f28a", untap: "#b8f28a", bounce: "#8ecbff", counter: "#8ecbff", tap: "#8ecbff", exile: "#fff3c4" };
const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);
export const elOf = (a: Aim) => ("player" in a ? seatEl(a.player) : "spell" in a ? itemEl(a.spell) : cardEl(a.creature));

export async function perform(m: Match, events: Event[], s: Side, ui: { bump: (side: Side, n: number) => void; setFocus: (id: number) => void }) {
  const land = (e: Extract<Event, { t: "hit" }>) => { const t = elOf(e.to); impact(t, e.amount); pop(t, `−${e.amount}`, "hurt"); if ("player" in e.to) { const side = e.to.player; flushSync(() => ui.bump(side, -e.amount)); } };
  const fights = !events.some((e) => e.t === "resolve"), strikes = events.filter((e) => e.t === "hit").length, pace = strikes > 6 ? 0.6 : 1;
  let source: HTMLElement | null = null, thrown = false, spent: Promise<unknown> = Promise.resolve();
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (e.t === "cast" || e.t === "land") { if (s === 1) ui.setFocus(e.id); }
    else if (e.t === "use" || e.t === "trigger") { if (e.side === 1) ui.setFocus(e.id); await pulse(cardEl(e.id)); }
    else if (e.t === "resolve") {
      const item = m.stack.find((x) => x.n === e.n), kind = def(m, e.id).kind, effect = item && aimed(item.effects), to = e.target ? elOf(e.target) : null;
      source = itemEl(e.n); thrown = false;
      if (e.lost) { pop(source, "Sin objetivo", "hurt"); await vanish(source); continue; }
      if (source && to && effect && effect.kind !== "attach") { await bolt(middle(source), middle(to), COLOR[effect.kind] ?? "#ffb35c"); thrown = true; if (effect.kind === "destroy") impact(to, 5); }
      // Un hechizo gastado va al cementerio mientras ocurre lo que hace.
      if (item?.kind === "spell" && (kind === "instant" || kind === "sorcery") && !def(m, e.id).asks) spent = fly(source, pileEl(`grave${m.owner[e.id]}`));
    } else if (e.t === "stop") { const c = cardEl(e.id); pop(c, "Anulada", "hurt"); await vanish(c); }
    else if (e.t === "hit") {
      const f = fights ? m.fights.find((x) => x.attacker === e.from || x.blockers.includes(e.from)) : undefined;
      if (!f) {
        const from = source ?? cardEl(e.from), to = elOf(e.to);
        if (!thrown && from && to) await bolt(middle(from), middle(to), "#ffb35c");
        land(e);
        const n = events[i + 1]; if (n?.t === "life" && n.amount < 0) i++;
        await wait(380); continue;
      }
      const group = [e];
      for (let j = i + 1; j < events.length; j++) {
        const n = events[j];
        if (n.t === "life" && n.amount < 0) { i = j; continue; }
        if (n.t !== "hit" || !(n.from === f.attacker || f.blockers.includes(n.from))) break;
        group.push(n); i = j;
      }
      const lead = group.find((h) => h.from === f.attacker) ?? group[0];
      await lunge(cardEl(lead.from), elOf(lead.to), () => group.forEach(land), pace);
      await wait(90 * pace);
    } else if (e.t === "pump") {
      // Las que cambian a la vez se ven a la vez.
      for (let n: Event | undefined = e; n?.t === "pump"; n = events[++i]) { const c = cardEl(n.id); if (n.power || n.toughness) pop(c, `${signed(n.power)}/${signed(n.toughness)}`, n.power + n.toughness < 0 ? "hurt" : "good"); void pulse(c); }
      i--;
      await wait(380);
    } else if (e.t === "life") { const { side, amount } = e; pop(seatEl(side), signed(amount), amount > 0 ? "good" : "hurt"); flushSync(() => ui.bump(side, amount)); await wait(330); }
    else if (e.t === "leave") { const c = cardEl(e.id); if (e.to === "exile") await vanish(c); else if (m.owner[e.id] === 1 || m.tokens.includes(e.id)) await fly(c, pileEl("hand1")?.offsetParent ? pileEl("hand1") : seatEl(1)); }
    else if (e.t === "die") {
      const all = [e.id];
      while (events[i + 1]?.t === "die") all.push((events[++i] as { id: number }).id);
      await wait(120);
      await Promise.all(all.map((id) => vanish(cardEl(id))));
    }
  }
  await spent;
}
