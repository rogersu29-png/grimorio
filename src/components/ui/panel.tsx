import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { Dialog } from "radix-ui";
import { Drawer } from "vaul";
import { cn } from "../../lib/cn";
import { Button } from "./button";

function useDesktop() {
  const [wide, setWide] = useState(() => window.matchMedia("(min-width: 768px)").matches);
  useEffect(() => {
    const m = window.matchMedia("(min-width: 768px)");
    const f = () => setWide(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return wide;
}

/** Título y cierre para los paneles que ponen su propia barra: cada tipo de panel usa los suyos. */
const Kind = createContext<Pick<typeof Dialog, "Title" | "Close">>(Dialog);
export const PanelTitle = (props: { className?: string; children: React.ReactNode }) => { const P = useContext(Kind); return <P.Title {...props} />; };
export const PanelClose = ({ children }: { children: React.ReactNode }) => { const P = useContext(Kind); return <P.Close asChild>{children}</P.Close>; };

/** El botón «atrás» del móvil cierra el panel en vez de salir de la pantalla. Si «inside» devuelve true, solo se ha vuelto un paso dentro del panel. */
function useBackCloses(close: () => void, inside?: () => boolean) {
  const id = useId();
  const latest = useRef(close), step = useRef(inside);
  latest.current = close;
  step.current = inside;
  useEffect(() => {
    window.history.pushState({ panel: id }, "");
    const onPop = () => { if (step.current?.()) window.history.pushState({ panel: id }, ""); else latest.current(); };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if ((window.history.state as { panel?: string } | null)?.panel === id) window.history.back();
    };
  }, [id]);
}

const overlay = "fixed inset-0 z-40 bg-black/70";

/** Filigrana de una esquina. Las otras son la misma dada la vuelta. */
export const Corner = ({ className }: { className: string }) => (
  <svg viewBox="0 0 32 32" className={cn("corner size-7", className)} fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" aria-hidden="true">
    <path d="M1 30V11C1 5 5 1 11 1H30M5 21C4 11 8 6 13.5 6 17 6 18.6 8.2 18.6 10.2 18.6 12 17.3 13.2 15.8 13.2 14.5 13.2 13.7 12.3 13.7 11.3M21 5C11 4 6 8 6 13.5 6 17 8.2 18.6 10.2 18.6 12 18.6 13.2 17.3 13.2 15.8 13.2 14.5 12.3 13.7 11.3 13.7" /><circle cx="25.5" cy="4.7" r="1.3" fill="currentColor" stroke="none" /><circle cx="4.7" cy="25.5" r="1.3" fill="currentColor" stroke="none" />
  </svg>
);

/** Panel que sube desde abajo en el móvil; en el PC es una ventana centrada o un lateral. */
export function Panel({ title, named, description, wide, bar, onBack, onClose, footer, children }: {
  title: string; /** El título es el nombre de una carta o de un mazo, no un rótulo de la app. */ named?: boolean; description?: string; wide?: boolean; onClose: () => void; footer?: React.ReactNode; children: React.ReactNode;
  /** Barra propia en vez del título. El contenido pone entonces su «PanelTitle» y el panel no cambia de alto. */ bar?: React.ReactNode;
  /** «Atrás» y Escape: true si se ha vuelto un paso dentro del panel y no hay que cerrarlo. */ onBack?: () => boolean;
}) {
  const desktop = useDesktop();
  const [open, setOpen] = useState(true);
  const latestClose = useRef(onClose);
  latestClose.current = onClose;
  useBackCloses(() => (desktop ? onClose() : setOpen(false)), onBack);
  const onEscapeKeyDown = (e: KeyboardEvent) => { if (onBack?.()) e.preventDefault(); };
  // El cajón baja antes de desaparecer; no siempre avisa al terminar, así que se cuenta el tiempo.
  useEffect(() => {
    if (open) return;
    const t = setTimeout(() => latestClose.current(), 350);
    return () => clearTimeout(t);
  }, [open]);

  const P = desktop ? Dialog : Drawer;
  const inner = (
    <Kind.Provider value={P}>
      {bar ? <><P.Description className="sr-only">{description ?? title}</P.Description>{bar}</> : <header className="flex items-start gap-4 px-4 pt-4 pb-2 md:px-6 md:pt-6">
        <div className="min-w-0 flex-1">
          <P.Title className={cn("text-xl leading-7 text-balance", named ? "font-semibold" : "gilt w-fit font-display font-bold tracking-wide")}>{title}</P.Title>
          <P.Description className={cn("text-sm text-muted-foreground", !description && "sr-only")}>{description ?? title}</P.Description>
        </div>
        <P.Close asChild><Button variant="ghost" size="icon" className="-mt-2 -mr-2" aria-label="Cerrar"><X size={20} strokeWidth={1.75} /></Button></P.Close>
      </header>}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-2 pb-6 md:px-6">{children}</div>
      {footer && <footer className="flex gap-2 border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:px-6">{footer}</footer>}
    </Kind.Provider>
  );

  if (!desktop) {
    return (
      <Drawer.Root open={open} onOpenChange={setOpen}>
        <Drawer.Portal>
          <Drawer.Overlay className={overlay} />
          <Drawer.Content onEscapeKeyDown={onEscapeKeyDown} className={cn("fixed inset-x-0 bottom-0 z-50 flex flex-col rounded-t-2xl border-t border-input bg-background bg-(image:--sheet) outline-none", bar ? "h-[92dvh]" : "max-h-[92dvh]")}>
            <span className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-input" aria-hidden="true" />
            {inner}
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    );
  }
  return (
    <Dialog.Root open onOpenChange={(o) => { if (!o) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className={cn(overlay, "animate-in duration-150 fade-in-0")} />
        <Dialog.Content onEscapeKeyDown={onEscapeKeyDown} className={cn("fixed z-50 flex animate-in flex-col border-input bg-background bg-(image:--sheet) outline-none",
          wide ? cn(bar ? "h-[min(88dvh,54rem)]" : "max-h-[88dvh]", "top-1/2 left-1/2 w-[min(58rem,calc(100vw-4rem))] -translate-x-1/2 -translate-y-1/2 rounded-2xl border duration-150 fade-in-0 zoom-in-98")
            : "inset-y-0 right-0 w-96 border-l duration-200 slide-in-from-right")}>
          {inner}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
