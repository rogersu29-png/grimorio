import { useEffect, useRef } from "react";

/** Alarga una lista larga antes de llegar a su final. Se pone el «ref» en algo que vaya justo detrás de la última fila. */
export function useMore(more: boolean, grow: () => void) {
  const end = useRef<HTMLDivElement>(null), call = useRef(grow);
  call.current = grow;
  // Sin dependencias: tras cada tramo se vuelve a mirar, y si el final sigue cerca se añade otro.
  useEffect(() => {
    if (!more || !end.current) return;
    const o = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) call.current(); }, { rootMargin: "1200px 0px" });
    o.observe(end.current);
    return () => o.disconnect();
  });
  return end;
}
