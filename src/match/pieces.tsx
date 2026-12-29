// Las piezas que se repiten en la mesa y antes de empezar.
import { useState } from "react";
import type { CardDef, Cost as Price } from "../lib/match/cards.ts";
import { keysOf, powerOf, toughnessOf, type Match, type Permanent, type Side } from "../lib/match/engine.ts";
import { CardArt } from "./art.tsx";
import { usePic } from "./pics.ts";
import { kindText, shortKeys } from "./words.ts";

export const colorOf = (d: CardDef) => d.cost.pips[0]?.[0] ?? d.mana[0] ?? "C";
export const Corners = () => <>{[0, 90, 180, 270].map((r) => <svg key={r} className={`m-corner r${r}`} viewBox="0 0 54 54" aria-hidden="true"><path d="M2 2h50q-3 9-13 10-9 1-11 8 1 7-6 9-8 2-9 11-1 9-11 12z" fill="url(#m-brass)" stroke="#4a3309" /><path d="M7 7h33q-4 4-11 5-6 2-7 8-5 1-8 6-4 7-7 14z" fill="none" stroke="#5f430f" strokeWidth="1.2" /></svg>)}</>;
const star = (x: number, y: number, k: number) => `M${x} ${y - k}Q${x + k * 0.14} ${y - k * 0.14} ${x + k} ${y}Q${x + k * 0.14} ${y + k * 0.14} ${x} ${y + k}Q${x - k * 0.14} ${y + k * 0.14} ${x - k} ${y}Q${x - k * 0.14} ${y - k * 0.14} ${x} ${y - k}z`;
const SKIES: [number, number][][][] = [[[[60, 250], [130, 190], [110, 110], [196, 70]], [[716, 60], [770, 128], [846, 110], [872, 214], [800, 276]]], [[[54, 60], [120, 120], [96, 210], [150, 268], [206, 250]], [[702, 270], [756, 200], [842, 238], [866, 130], [786, 70]]]];
export const Sky = ({ n }: { n: 0 | 1 }) => <svg className="m-sky" viewBox="0 0 1088 330" preserveAspectRatio="xMidYMid slice" aria-hidden="true">{SKIES[n].map((l, i) => <g key={i}><path d={`M${l.map((p) => p.join(" ")).join("L")}`} fill="none" stroke="#d9b45a" opacity=".3" />{l.map(([x, y], j) => <path key={j} d={star(x, y, [7, 5, 9, 5, 7][j])} fill="#d9b45a" opacity=".55" />)}</g>)}</svg>;
export const Spark = ({ flip = false }) => <svg className="m-spark" viewBox="0 0 150 54" aria-hidden="true" style={flip ? { transform: "scaleX(-1)" } : undefined}><path d="M0 27h92M0 21h70M0 33h70" stroke="#d9b45a" opacity=".7" /><path d={star(112, 27, 17) + star(138, 27, 6)} fill="#d9b45a" /></svg>;

/** Los símbolos de un coste. */
export const Mana = ({ cost }: { cost: Price }) => <span className="m-cost">{(cost.generic > 0 || (!cost.pips.length && !cost.x)) && <i className="C">{cost.generic}</i>}{cost.pips.map((p, i) => <i key={i} className={p[0]} />)}</span>;
export const Cost = ({ d }: { d: CardDef }) => d.kind === "land" || d.key === "ficha" ? null : <Mana cost={d.cost} />;
/** Una carta pequeña, en la mano o en la mesa. */
export function Face({ d, m, p }: { d: CardDef; m?: Match; p?: Permanent }) {
  const hurt = !!p && p.damage > 0, up = !!p && !!m && !d.variable && powerOf(m, p) + toughnessOf(m, p) > d.power + d.toughness, pic = usePic(d.key), [bad, setBad] = useState(false);
  const size = d.kind === "creature" && <span className={`m-pt${hurt ? " hurt" : up ? " up" : ""}`}>{p && m ? (d.variable && !p.base ? "?/?" : `${powerOf(m, p)}/${toughnessOf(m, p) - p.damage}`) : d.variable ? "*/*" : `${d.power}/${d.toughness}`}</span>;
  if (pic?.url && !bad) return <span className={`m-face pic ${colorOf(d)} ${d.kind}`}><img src={pic.url} alt="" draggable={false} decoding="async" onError={() => setBad(true)} />{p && size}{p && d.support !== "auto" && <i className="m-help" title="Tiene algo que haces tú" />}</span>;
  return <span className={`m-face ${colorOf(d)} ${d.kind}`}>
    <span className="m-name"><span>{d.name}</span>{!p && <Cost d={d} />}</span>
    <CardArt art={d.key} color={colorOf(d)} />
    {d.kind === "creature" ? <><span className="m-keys">{shortKeys(m && p ? keysOf(m, p) : d.keywords)}</span>{size}</> : d.kind !== "land" && <span className="m-keys">{kindText(d)}</span>}
  </span>;
}
export const Banner = ({ life, side, next = 0 }: { life: number; side: Side; /** Lo que cambiaría con el combate tal como está. */ next?: number }) => <span className={`m-banner s${side}`} aria-label={`${side === 0 ? "Tus vidas" : "Vidas del rival"}: ${life}`}>
  <svg viewBox="0 0 74 84" aria-hidden="true"><rect x="1" y="3" width="72" height="5" rx="2.5" fill="#d9b45a" /><path className="b1" d="M7 8h60v70L52 68 37 80 22 68 7 78z" /><path className="b2" d="M7 8h14v61L7 78zM53 8h14v70l-14-9z" /><path d="M12 12h50v56l-10-6-15 11-15-11-10 6z" fill="none" stroke="#d9b45a" strokeWidth="1.2" /></svg>
  <b key={life}>{life}</b><small>vidas</small>{next < 0 && <em aria-label={`Perdería ${-next}`}>−{-next}</em>}</span>;

