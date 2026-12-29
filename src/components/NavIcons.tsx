// Iconos propios del menú. Comparten trazo, esquinas y la chispa del emblema; con la sección abierta, se rellenan.
/** La chispa del emblema, centrada en (x, y). */
const spark = (x: number, y: number, r: number) => { const k = r * 0.17; return `M${x} ${y - r}Q${x + k} ${y - k} ${x + r} ${y}Q${x + k} ${y + k} ${x} ${y + r}Q${x - k} ${y + k} ${x - r} ${y}Q${x - k} ${y - k} ${x} ${y - r}Z`; };

export type NavGlyph = "collection" | "play" | "portal" | "market" | "scan";
/** «base» es la silueta que se rellena; «line», lo que solo se dibuja; «star», la chispa. */
const GLYPHS: Record<NavGlyph, { base?: string; line?: string; star: string }> = {
  // Un taco de cartas.
  collection: { base: "M6 6.25h6.75A2.25 2.25 0 0 1 15 8.5V19a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 19V8.5A2.25 2.25 0 0 1 6 6.25Z", line: "M8 2.75h7.75a3 3 0 0 1 3 3v11.5", star: spark(9.4, 13.75, 3.5) },
  // Un dado de veinte caras.
  play: { base: "M12 2.75l8 4.6v9.3l-8 4.6-8-4.6v-9.3Z", line: "M12 7.6l4.6 7.9H7.4ZM12 2.75V7.6M4 16.65l3.4-1.15M20 16.65l-3.4-1.15", star: "" },
  // Una puerta ojival con la chispa al otro lado.
  portal: { base: "M7.5 21.25v-8.4c0-2.9 1.9-5 4.5-6.6 2.6 1.6 4.5 3.7 4.5 6.6v8.4", line: "M3.5 21.25v-9.1C3.5 7.2 7.3 4.2 12 2c4.7 2.2 8.5 5.2 8.5 10.15v9.1", star: spark(12, 14.6, 3.6) },
  // Una etiqueta de precio.
  market: { base: "M13 3.75h5a2.25 2.25 0 0 1 2.25 2.25v5a2.25 2.25 0 0 1-.66 1.59l-6.75 6.75a2.25 2.25 0 0 1-3.18 0l-5-5a2.25 2.25 0 0 1 0-3.18l6.75-6.75A2.25 2.25 0 0 1 13 3.75Z", star: spark(15.6, 8.4, 2.9) },
  // El visor de la cámara sobre una carta.
  scan: { base: "M9.5 7h5A1.5 1.5 0 0 1 16 8.5v7a1.5 1.5 0 0 1-1.5 1.5h-5A1.5 1.5 0 0 1 8 15.5v-7A1.5 1.5 0 0 1 9.5 7Z", line: "M3.5 7.5V6A2.5 2.5 0 0 1 6 3.5h1.5M16.5 3.5H18A2.5 2.5 0 0 1 20.5 6v1.5M20.5 16.5V18a2.5 2.5 0 0 1-2.5 2.5h-1.5M7.5 20.5H6A2.5 2.5 0 0 1 3.5 18v-1.5", star: spark(12, 12, 2.7) }
};

export function NavGlyphIcon({ id, size = 22, on = false }: { id: NavGlyph; size?: number; on?: boolean }) {
  const g = GLYPHS[id];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {g.base && <path d={g.base} fill={on ? "currentColor" : "none"} fillOpacity={0.22} />}
      {g.line && <path d={g.line} />}
      {g.star && <path d={g.star} fill="currentColor" stroke="none" />}
    </svg>
  );
}
