import { useEffect, useId, useRef, useState } from "react";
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

/** Panel que sube desde abajo en el móvil; en el PC, un lateral. */
export function Panel({ title, named, description, onClose, footer, children }: {
  title: string; /** El título es el nombre de una carta o de un mazo, no un rótulo de la app. */ named?: boolean; description?: string; onClose: () => void; footer?: React.ReactNode; children: React.ReactNode;
}) {
  const desktop = useDesktop();
  const [open, setOpen] = useState(true);
  const latestClose = useRef(onClose);
  latestClose.current = onClose;
  useBackCloses(() => (desktop ? onClose() : setOpen(false)));
  // El cajón baja antes de desaparecer; no siempre avisa al terminar, así que se cuenta el tiempo.
  useEffect(() => {
    if (open) return;
    const t = setTimeout(() => latestClose.current(), 350);
    return () => clearTimeout(t);
  }, [open]);

  const P = desktop ? Dialog : Drawer;
  const inner = (
    <>
      <header className="flex items-start gap-4 px-4 pt-4 pb-2 md:px-6 md:pt-6">
        <div className="min-w-0 flex-1">
          <P.Title className={cn("text-xl leading-7 text-balance", named ? "font-semibold" : "gilt w-fit font-display font-bold tracking-wide")}>{title}</P.Title>
          <P.Description className={cn("text-sm text-muted-foreground", !description && "sr-only")}>{description ?? title}</P.Description>
        </div>
        <P.Close asChild><Button variant="ghost" size="icon" className="-mt-2 -mr-2" aria-label="Cerrar"><X size={20} strokeWidth={1.75} /></Button></P.Close>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-2 pb-6 md:px-6">{children}</div>
      {footer && <footer className="flex gap-2 border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:px-6">{footer}</footer>}
    </>
  );

  if (!desktop) {
    return (
      <Drawer.Root open={open} onOpenChange={setOpen}>
        <Drawer.Portal>
          <Drawer.Overlay className={overlay} />
          <Drawer.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-2xl border-t border-input bg-background bg-(image:--sheet) outline-none">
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
        <Dialog.Content className="fixed inset-y-0 right-0 z-50 flex w-96 animate-in flex-col border-l border-input bg-background bg-(image:--sheet) duration-200 outline-none slide-in-from-right">
          {inner}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Capa a pantalla completa y sin recuadro: lo que lleva queda puesto encima de la pantalla en la que se estaba. El contenido pone su «LayerTitle». */
export function Layer({ title, description, onBack, onClose, children }: {
  title: string; description: string; onClose: () => void; children: React.ReactNode; /** «Atrás» y Escape: true si se ha vuelto un paso dentro de la capa y no hay que cerrarla. */ onBack?: () => boolean;
}) {
  useBackCloses(onClose, onBack);
  return (
    <Dialog.Root open onOpenChange={(o) => { if (!o) onClose(); }}>
      <Dialog.Portal>
        {/* Sin «Overlay» de Radix: el suyo vigila cada gesto para bloquear el fondo y quita fluidez al arrastre. El fondo lo para la hoja de estilos. */}
        <Dialog.Content aria-label={title} onEscapeKeyDown={(e) => { if (onBack?.()) e.preventDefault(); }} className="layer fixed inset-0 z-50 animate-in overflow-x-hidden overflow-y-auto overscroll-contain duration-150 outline-none fade-in-0"
          onClick={(e) => { if (e.target instanceof HTMLElement && e.target.dataset.veil !== undefined) onClose(); }} data-veil="">
          <Dialog.Description className="sr-only">{description}</Dialog.Description>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export const LayerTitle = Dialog.Title, LayerClose = ({ children }: { children: React.ReactNode }) => <Dialog.Close asChild>{children}</Dialog.Close>;
