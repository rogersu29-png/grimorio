import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import type { Card } from "../lib/api";
import { displayName, imageUrl, rarityColor } from "../lib/cards";
import { cn } from "../lib/cn";
import { BlackEdge, CardImage, followPointer } from "./CardList";
import type { Version } from "./CardVersions";

export interface Rail { /** Pasa a la de al lado, con el mismo arrastre que con el dedo. */ go: (d: 1 | -1) => void }

/** La imagen grande sobre la mediana: esa suele estar guardada de la lista y evita ver un hueco mientras llega la otra. */
function Picture({ card, lang, face }: { card: Card; lang: string; face: "front" | "back" }) {
  const [ready, setReady] = useState<string | null>(null), big = imageUrl(card, "large", lang, face);
  return (
    <span className="relative block">
      <CardImage card={card} lang={lang} size="normal" face={face} />
      {big && <img src={big} alt="" decoding="async" className={cn("absolute inset-0 size-full rounded-[4.75%/3.4%] object-cover transition-opacity duration-200", ready !== big && "opacity-0")} onLoad={() => setReady(big)} />}
      {card.image_id && <BlackEdge />}
    </span>
  );
}

const still = () => document.documentElement.dataset.effects === "off" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Cuántas hay montadas a cada lado de la del centro. El resto es hueco del mismo ancho, para que nada se mueva al cambiarlas. */
const SIDE = 2;

/** Las cartas en fila, para pasarlas con el dedo: asoman la anterior y la siguiente. Se desplaza el propio navegador y cada una encaja en el centro. */
export function CardRail({ ref, slides, at, onAt, onMove, onTap, lang, face = "front", className }: {
  ref?: React.Ref<Rail>; slides: Version[]; /** En cuál se empieza. Después manda el dedo. */ at: number; /** Al quedarse quieta en otra. */ onAt: (i: number) => void; /** Mientras se mueve. */ onMove?: (moving: boolean) => void; onTap?: () => void;
  lang: string; /** Qué cara se ve de la del centro. */ face?: "front" | "back"; className?: string;
}) {
  const box = useRef<HTMLDivElement>(null), step = useRef(1), goal = useRef(at), sent = useRef(at), [mid, setMid] = useState(at), last = slides.length - 1;
  const latest = useRef({ onAt, onMove, last });
  latest.current = { onAt, onMove, last };

  // Antes de pintar, en su sitio: así no se ve pasar la lista desde la primera. Y otra vez si cambia el ancho.
  useLayoutEffect(() => {
    const el = box.current!, place = () => { step.current = el.querySelector(".slide")!.getBoundingClientRect().width || 1; el.scrollLeft = sent.current * step.current; };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    const el = box.current!, ends = "onscrollend" in window;
    let timer = 0, moving = false;
    const where = () => Math.max(0, Math.min(latest.current.last, Math.round(el.scrollLeft / step.current)));
    const settle = () => {
      clearTimeout(timer);
      const i = where(), other = i !== sent.current;
      goal.current = sent.current = i;
      // Si ha cambiado de carta, quien la usa quita el «moviéndose» cuando ya tiene sus datos.
      if (other) latest.current.onAt(i); else if (moving) latest.current.onMove?.(false);
      moving = false;
    };
    const onScroll = () => {
      setMid(where());
      if (!moving && Math.abs(el.scrollLeft - sent.current * step.current) > 8) latest.current.onMove?.(moving = true);
      // Sin «scrollend» se da por parada cuando lleva un momento sin moverse.
      if (!ends) { clearTimeout(timer); timer = window.setTimeout(settle, 120); }
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("scrollend", settle);
    return () => { clearTimeout(timer); el.removeEventListener("scroll", onScroll); el.removeEventListener("scrollend", settle); };
  }, []);

  const to = (i: number) => {
    if (i < 0 || i > last) return;
    goal.current = i;
    box.current!.scrollTo({ left: i * step.current, behavior: still() ? "auto" : "smooth" });
  };
  useImperativeHandle(ref, () => ({ go: (d) => to(goal.current + d) }));

  const from = Math.max(0, mid - SIDE), until = Math.min(last, mid + SIDE);
  return (
    <div ref={box} className={cn("rail", className)} role="group" aria-label="Cartas de la lista">
      <i style={{ "--n": from } as React.CSSProperties} aria-hidden="true" />
      {slides.slice(from, until + 1).map((s, k) => {
        const i = from + k, on = i === mid, name = displayName(s.card, lang);
        return (
          <div key={`${i} ${s.card.id}`} className="slide" aria-hidden={!on || undefined}>
            <button type="button" tabIndex={on ? undefined : -1} className={cn("foil glow lamina", on && "whole")} data-on={on} data-owned data-foil={s.finish !== "nonfoil"} style={{ "--glow": rarityColor(s.card.rarity) } as React.CSSProperties}
              onPointerMove={followPointer} aria-label={on ? `Ampliar la carta: ${name}` : name} onClick={() => (on ? onTap?.() : to(i))}><Picture card={s.card} lang={lang} face={on ? face : "front"} /></button>
          </div>
        );
      })}
      <i style={{ "--n": last - until } as React.CSSProperties} aria-hidden="true" />
    </div>
  );
}
