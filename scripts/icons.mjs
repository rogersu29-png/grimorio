// Genera los iconos PNG que piden Android y Windows a partir de los SVG.
import sharp from "sharp";
const make = (src, out, size) => sharp(src, { density: 1200 }).resize(size, size).png().toFile(`public/${out}.png`);
await Promise.all([
  make("public/icon.svg", "icon-192", 192),
  make("public/icon.svg", "icon-512", 512),
  make("public/icon-maskable.svg", "icon-maskable-512", 512),
  make("public/icon-maskable.svg", "apple-touch-icon", 180)
]);
