import { ChevronDown, Search, X } from "lucide-react";
import { Switch as SwitchPrimitive, ToggleGroup } from "radix-ui";
import { cn } from "../../lib/cn";
import { Button } from "./button";

const control = "h-11 w-full min-w-0 rounded-lg border border-input bg-card px-3 text-base transition-colors placeholder:text-muted-foreground hover:border-primary focus-visible:border-ring disabled:opacity-50";

export const Input = ({ className, ...props }: React.ComponentProps<"input">) => <input className={cn(control, className)} {...props} />;

export function SearchInput({ value, onValue, label, ...props }: { value: string; onValue: (v: string) => void; label: string; autoFocus?: boolean }) {
  return (
    <div className="relative min-w-0 flex-1">
      <Search size={18} strokeWidth={1.75} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-primary" aria-hidden="true" />
      <Input type="search" enterKeyHint="search" placeholder={label} aria-label={label} className="px-10" value={value} onChange={(e) => onValue(e.target.value)} {...props} />
      {value && <Button variant="ghost" size="icon" className="absolute top-0 right-0" aria-label="Borrar búsqueda" onClick={() => onValue("")}><X size={18} strokeWidth={1.75} /></Button>}
    </div>
  );
}

export interface Option { code: string; label: string }

export const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label className="flex min-w-0 flex-col gap-2 text-sm text-muted-foreground">{label}{children}</label>
);

/** Desplegable nativo: en el móvil abre el selector del sistema. */
export function SelectField({ label, value, options, onValue }: { label: string; value: string; options: Option[]; onValue: (v: string) => void }) {
  return (
    <Field label={label}>
      <span className="relative text-foreground">
        <select className={cn(control, "appearance-none pr-10")} value={value} onChange={(e) => onValue(e.target.value)}>
          {options.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}
        </select>
        <ChevronDown size={16} strokeWidth={1.75} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      </span>
    </Field>
  );
}

export const Toggle = ({ checked, onChecked, label, disabled }: { checked: boolean; onChecked: (v: boolean) => void; label?: string; disabled?: boolean }) => (
  <SwitchPrimitive.Root checked={checked} onCheckedChange={onChecked} aria-label={label} disabled={disabled}
    className="inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-input bg-muted px-0.5 transition-colors disabled:opacity-40 data-[state=checked]:border-primary data-[state=checked]:bg-primary">
    <SwitchPrimitive.Thumb className="block size-4 rounded-full bg-muted-foreground transition-transform data-[state=checked]:translate-x-[22px] data-[state=checked]:bg-primary-foreground" />
  </SwitchPrimitive.Root>
);

export const SwitchField = ({ label, checked, onChecked }: { label: string; checked: boolean; onChecked: (v: boolean) => void }) => (
  <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 text-base">{label}<Toggle checked={checked} onChecked={onChecked} /></label>
);

export function Segmented<T extends string>({ label, value, options, onValue, className }: {
  label: string; value: T; options: { id: T; label: React.ReactNode; count?: string }[]; onValue: (v: T) => void; className?: string;
}) {
  const tall = options.some((o) => o.count !== undefined);
  return (
    <ToggleGroup.Root type="single" aria-label={label} value={value} onValueChange={(v) => v && onValue(v as T)} className={cn("flex w-full gap-1 rounded-xl border border-(--line) bg-(--bar) p-1", className)}>
      {options.map((o) => (
        <ToggleGroup.Item key={o.id} value={o.id}
          className={cn("flex min-w-0 flex-1 items-center justify-center rounded-lg border border-transparent px-1 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground active:bg-(--tint) data-[state=on]:lit", tall ? "h-12 flex-col sm:h-10 sm:flex-row sm:gap-2" : "h-10")}>
          {o.label}{o.count !== undefined && <span className="text-xs font-normal text-muted-foreground">{o.count}</span>}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}

/** Fila de opciones que se desliza en el móvil. */
export function Chips<T extends string>({ label, value, options, onValue }: { label: string; value: T; options: { id: T; label: string }[]; onValue: (v: T) => void }) {
  return (
    <ToggleGroup.Root type="single" aria-label={label} value={value} onValueChange={(v) => v && onValue(v as T)}
      className="-mx-4 -my-2 flex gap-2 overflow-x-auto px-4 py-2 [scrollbar-width:none] md:mx-0 md:-ml-1 md:px-1">
      {options.map((o) => (
        <ToggleGroup.Item key={o.id} value={o.id}
          className="h-11 shrink-0 rounded-full border border-(--line) bg-(--glass) px-4 text-sm font-medium text-muted-foreground transition-colors -outline-offset-2 hover:border-input hover:text-foreground active:bg-(--tint) data-[state=on]:lit">
          {o.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
