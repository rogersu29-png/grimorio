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

/** El botón «atrás» del móvil cierra el panel en vez de salir de la pantalla. */
function useBackCloses(close: () => void) {
  const id = useId();
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    window.history.pushState({ panel: id }, "");
    const onPop = () => latest.current();
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if ((window.history.state as { panel?: string } | null)?.panel === id) window.history.back();
    };
  }, [id]);
}

const overlay = "fixed inset-0 z-40 bg-black/60";

/** Panel que sube desde abajo en el móvil; en el PC es una ventana centrada o un lateral. */
export function Panel({ title, description, wide, onClose, footer, children }: {
  title: string; description?: string; wide?: boolean; onClose: () => void; footer?: React.ReactNode; children: React.ReactNode;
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
          <P.Title className="font-display text-2xl leading-7 font-semibold text-balance">{title}</P.Title>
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
          <Drawer.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-2xl border-t bg-background/85 backdrop-blur-2xl outline-none">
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
        <Dialog.Content className={cn("fixed z-50 flex animate-in flex-col bg-background/85 outline-none backdrop-blur-2xl",
          wide ? "top-1/2 left-1/2 max-h-[88dvh] w-[min(56rem,calc(100vw-4rem))] -translate-x-1/2 -translate-y-1/2 rounded-2xl border duration-150 fade-in-0 zoom-in-98"
            : "inset-y-0 right-0 w-96 border-l duration-200 slide-in-from-right")}>
          {inner}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
