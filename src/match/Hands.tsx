// Los botones para hacer a mano lo que la app no sabe hacer. La app solo aplica lo que la persona le dice.
import { useState, type ReactNode } from "react";
import { Minus, Plus, X } from "lucide-react";
import { def, find, isCreature, powerOf, toughnessOf, type Match, type Tool } from "../lib/match/engine.ts";
import { usePic } from "./pics.ts";

export function Hands({ m, chosen, clear, tool, done, close, open }: { m: Match; chosen: number | null; clear: () => void; tool: (op: Tool) => void; done: () => void; close: () => void; open: (what: "library" | "grave0" | "grave1" | "hand") => void }) {
  const [n, setN] = useState(1), pending = m.pending ? m.pending.id : null, card = pending === null ? null : def(m, pending), pic = usePic(card?.key ?? "");
  const id = chosen !== null && m.defs[chosen] ? chosen : null, d = id === null ? null : def(m, id), p = id === null ? undefined : find(m, id), creature = !!p && isCreature(m, p), plus = `+${n}/+${n}`, less = `−${n}/−${n}`;
  const B = ({ do: go, children }: { do: () => void; children: ReactNode }) => <button type="button" className="m-leather" onClick={go}>{children}</button>;
  return <section className="m-hands m-skin" aria-label="Resolver a mano">
    <header><h2>{card ? `Resuelve ${card.name}` : "Ajustar a mano"}</h2>{card ? <button type="button" className="m-brass" onClick={done}>Hecho</button> : <button type="button" className="m-leather" aria-label="Cerrar" onClick={close}><X size={20} strokeWidth={1.75} /></button>}</header>
    <div className="m-hands-body">
      {card && <p className="m-rule">{pic?.text || card.text}</p>}
      <div className="m-count"><span>Cantidad</span><button type="button" className="m-leather" aria-label="Menos" disabled={n <= 1} onClick={() => setN(n - 1)}><Minus size={18} strokeWidth={1.75} /></button><b aria-live="polite">{n}</b><button type="button" className="m-leather" aria-label="Más" disabled={n >= 30} onClick={() => setN(n + 1)}><Plus size={18} strokeWidth={1.75} /></button></div>
      <h3>{d ? <>{d.name}{creature && ` ${powerOf(m, p!)}/${toughnessOf(m, p!) - p!.damage}`}<button type="button" className="m-plain" onClick={clear}>Quitar</button></> : "Toca una carta de la mesa, de tu mano o de un cementerio"}</h3>
      {d && id !== null && <div className="m-tools">
        {p && <>
          {creature && <><B do={() => tool({ do: "damage", id, amount: n })}>{n} de daño</B><B do={() => tool({ do: "change", id, power: n, toughness: n, stays: false })}>{plus} este turno</B><B do={() => tool({ do: "change", id, power: -n, toughness: -n, stays: false })}>{less} este turno</B>
            <B do={() => tool({ do: "change", id, power: n, toughness: n, stays: true })}>{n === 1 ? "Contador +1/+1" : `${n} contadores +1/+1`}</B><B do={() => tool({ do: "change", id, power: -n, toughness: -n, stays: true })}>{n === 1 ? "Contador −1/−1" : `${n} contadores −1/−1`}</B></>}
          {d.variable && <B do={() => tool({ do: "set", id, power: n, toughness: n })}>Ponla {n}/{n}</B>}
          <B do={() => tool({ do: "tap", id })}>{p.tapped ? "Enderezar" : "Girar"}</B></>}
        {!p && <><B do={() => { tool({ do: "move", id, to: "table", side: 0 }); clear(); }}>A tu mesa</B><B do={() => { tool({ do: "move", id, to: "table", side: 1 }); clear(); }}>A la del rival</B></>}
        <B do={() => { tool({ do: "move", id, to: "hand" }); clear(); }}>A la mano</B><B do={() => { tool({ do: "move", id, to: "grave" }); clear(); }}>Al cementerio</B><B do={() => { tool({ do: "move", id, to: "exile" }); clear(); }}>Al exilio</B><B do={() => { tool({ do: "move", id, to: "top" }); clear(); }}>Encima del mazo</B><B do={() => { tool({ do: "move", id, to: "bottom" }); clear(); }}>Debajo del mazo</B>
      </div>}
      <h3>Vidas: tú {m.players[0].life}, rival {m.players[1].life}</h3>
      <div className="m-tools"><B do={() => tool({ do: "life", side: 0, amount: n })}>Ganas {n}</B><B do={() => tool({ do: "life", side: 0, amount: -n })}>Pierdes {n}</B><B do={() => tool({ do: "life", side: 1, amount: n })}>Rival gana {n}</B><B do={() => tool({ do: "life", side: 1, amount: -n })}>Rival pierde {n}</B><B do={() => tool({ do: "draw", side: 0, amount: n })}>Robas {n}</B><B do={() => tool({ do: "draw", side: 1, amount: n })}>Rival roba {n}</B></div>
      <h3>Más</h3>
      <div className="m-tools"><B do={() => tool({ do: "token", side: 0, name: "Ficha", power: n, toughness: n, keywords: [] })}>Ficha {n}/{n}</B><B do={() => open("library")}>Buscar en tu mazo</B><B do={() => tool({ do: "shuffle", side: 0 })}>Barajar</B><B do={() => open("hand")}>Tu mano</B><B do={() => open("grave0")}>Tu cementerio</B><B do={() => open("grave1")}>El del rival</B></div>
    </div>
  </section>;
}
