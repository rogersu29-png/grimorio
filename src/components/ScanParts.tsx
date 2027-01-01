import { useState } from "react";
import { CameraOff, Check, ChevronDown, LoaderCircle, X, Zap, ZapOff } from "lucide-react";
import { normalize } from "../lib/cards";
import { cn } from "../lib/cn";
import type { Quad } from "../lib/scan/geometry";
import { setMatches } from "../lib/setNames";
import { useStore } from "../lib/store";
import { SearchInput } from "./ui/fields";
import { Panel } from "./ui/panel";

/** Con el móvil tumbado, la cámara también ocupa toda la pantalla, aunque sea ancha como la de un ordenador. */
export const LYING = "lying:fixed! lying:h-auto! lying:w-auto! lying:max-w-none! lying:rounded-none! lying:border-0!";
/** Botones que flotan sobre la cámara. */
export const dark = "bg-black/55 text-white backdrop-blur-md transition-colors hover:bg-black/75 active:bg-black/85 disabled:opacity-40";
export const Round = ({ className, ...props }: React.ComponentProps<"button">) => <button type="button" className={cn("grid size-11 place-items-center rounded-full", dark, className)} {...props} />;

/** Barra de arriba de la cámara: cerrar, expansión fijada y luz. Sin «onChoose», no se elige expansión. */
export function TopBar({ set, onChoose, torch, onTorch, onClose, closeLabel }: { set: string; onChoose?: () => void; torch: boolean | null; onTorch: () => void; onClose: () => void; closeLabel: string }) {
  const { setMap } = useStore();
  return (
    <div className="absolute inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-10 flex items-center justify-between gap-2">
      <Round aria-label={closeLabel} onClick={onClose}><X size={20} strokeWidth={1.75} /></Round>
      {onChoose && <button type="button" onClick={onChoose} className={cn("flex h-11 min-w-0 items-center gap-1 rounded-full px-4 text-sm font-medium", dark)}><span className="truncate">{set ? setMap.get(set)?.name ?? set.toUpperCase() : "Cualquier expansión"}</span><ChevronDown size={16} strokeWidth={1.75} className="shrink-0" /></button>}
      {torch === null ? <span className="size-11" /> : <Round aria-label="Luz" aria-pressed={torch} onClick={onTorch}>{torch ? <ZapOff size={20} strokeWidth={1.75} /> : <Zap size={20} strokeWidth={1.75} />}</Round>}
    </div>
  );
}
export const Problem = ({ text }: { text: string }) => <div role="alert" className="absolute inset-x-6 top-1/3 flex flex-col items-center gap-4 text-center"><CameraOff size={32} strokeWidth={1.5} aria-hidden="true" /><p className="max-w-xs text-sm">{text}</p></div>;

export const Working = ({ children }: { children: string }) => <p className="flex min-h-14 items-center justify-center gap-2 text-sm"><LoaderCircle size={18} strokeWidth={1.75} className="animate-spin" />{children}</p>;
export const Message = ({ text, children }: { text: string; children?: React.ReactNode }) => (
  <div className="scan-message flex min-h-14 items-center gap-3 rounded-xl border border-input bg-(--card)/95 p-3 text-sm text-foreground backdrop-blur-xl"><p className={cn("min-w-0 flex-1", !children && "text-center")}>{text}</p>{children}</div>
);

/** Borde de la carta: dorado y continuo cuando ya se sabe cuál es. */
export const Outline = ({ quad, w, h, sure, fit }: { quad: Quad; w: number; h: number; sure: boolean; fit: "meet" | "slice" }) => (
  <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio={`xMidYMid ${fit}`} className="quad pointer-events-none absolute inset-0 size-full" aria-hidden="true"><polygon points={quad.map((p) => p.map((v) => v.toFixed(1)).join()).join(" ")} fill="none" stroke={sure ? "var(--primary)" : "white"} strokeWidth="3" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeDasharray={sure ? undefined : "10 8"} /></svg>
);

export function SetPicker({ value, onValue, onClose }: { value: string; onValue: (v: string) => void; onClose: () => void }) {
  const { sets } = useStore(), [q, setQ] = useState("");
  const text = normalize(q), list = sets.filter((s) => !text || setMatches(s, text)).slice(0, 80);
  const row = (code: string, name: string) => (
    <li key={code}><button type="button" aria-pressed={value === code} onClick={() => onValue(code)} className="flex min-h-12 w-full items-center gap-3 rounded-md px-2 text-left text-sm transition-colors hover:bg-muted/60 active:bg-muted"><span className="min-w-0 flex-1 truncate">{name}</span>{value === code && <Check size={18} strokeWidth={2} className="shrink-0 text-primary" />}</button></li>
  );
  return (
    <Panel title="Expansión" description="Si todas las cartas son de la misma, no tendrás que elegir versión cada vez." onClose={onClose}>
      <div className="flex min-h-[50dvh] flex-col gap-4">
        <div className="flex"><SearchInput label="Nombre de la expansión" value={q} onValue={setQ} /></div>
        <ul>{!text && row("", "Cualquier expansión")}{list.map((s) => row(s.code, s.name))}</ul>
      </div>
    </Panel>
  );
}
