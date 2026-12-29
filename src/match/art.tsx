// Dibujos propios de los mazos de la casa. En las cartas de verdad se usa su imagen.
import { memo } from "react";

/** Cielo, suelo y luz de cada familia. */
const SKY: Record<string, [string, string, string]> = { G: ["#0f2a1c", "#3f7a48", "#d9f0a8"], R: ["#2b0d0a", "#a3442a", "#ffcf7a"], W: ["#3a3323", "#b5a46d", "#fff7d6"], U: ["#0c1d33", "#2f6aa3", "#c4e6ff"], B: ["#17121d", "#5a4a70", "#d9c6f0"], C: ["#1c1f26", "#646b78", "#e6e9ef"] };
const D: Record<string, string> = {
  forest: "M50 8 30 40h9L24 62h12L18 84h27v10h10V84h27L64 62h12L61 40h9z",
  mountain: "M4 88 34 36l11 17L62 20l34 68zM62 20 53 38l7-2 5 6 6-4z",
  brote: "M50 94c-2-18-2-28 0-40C32 54 22 44 20 26c18 0 28 8 31 22 2-16 12-26 30-28-1 20-11 32-28 35-2 12-2 22 1 39z",
  tejon: "M12 70c0-24 16-38 40-38 22 0 36 12 38 34l-6 4-6 16H66l-3-12H40l-4 12H24l-3-13zM22 58l24-12-6 14zM74 50a3.4 3.4 0 1 0 .1 0z",
  arana: "M50 36a13 13 0 0 1 9 22 12 12 0 1 1-18 0 13 13 0 0 1 9-22zM40 50 20 34 12 12h4l8 18 18 14zM60 50l20-16 8-22h-4l-8 18-18 14zM38 58 14 54 4 70l3 2 10-13 21 5zM62 58l24-4 10 16-3 2-10-13-21 5zM40 70 24 78l-4 16h4l4-13 14-6zM60 70l16 8 4 16h-4l-4-13-14-6z",
  ciervo: "M40 94l4-34-10-10-3-14 9 6 2-10C34 28 26 20 24 6h4c2 9 6 14 12 17l-2-15h4l4 19 4 5 4-5 4-19h4l-2 15c6-3 10-8 12-17h4C74 20 66 28 58 32l2 10 9-6-3 14-10 10 4 34z",
  oso: "M20 90V58c0-20 12-32 30-32s30 12 30 32v32H64V72H36v18zM26 34a10 10 0 1 1 14-10L30 34zM74 34a10 10 0 1 0-14-10l10 10zM44 50h12l-6 8zM36 42a3 3 0 1 0 .1 0zM64 42a3 3 0 1 0 .1 0z",
  jabali: "M8 62c2-22 18-34 40-34l8-10 6 10c16 2 28 14 30 32l-10 4-4 24H66l-3-16H40l-4 16H24l-4-18zM76 60l14-8-2 14zM68 46a3.4 3.4 0 1 0 .1 0z",
  guardian: "M42 94l2-22-14 10-4-4 18-16v-8L26 44l3-5 15 7V34h12v12l15-7 3 5-18 10v8l18 16-4 4-14-10 2 22zM50 4c16 0 26 9 26 20 0 9-8 14-16 12-4 6-16 6-20 0-8 2-16-3-16-12C24 13 34 4 50 4z",
  coloso: "M38 8h24l4 14-6 8 20 6 8 30-9 3-9-20-3 14 5 31H56l-6-24-6 24H28l5-31-3-14-9 20-9-3 8-30 20-6-6-8z",
  impulso: "M50 4l8 28 22-18-14 25 29 3-28 11 19 23-27-12 1 32-10-27-10 27 1-32-27 12 19-23L5 42l29-3L20 14l22 18z",
  manantial: "M50 6c14 20 24 32 24 46a24 24 0 0 1-48 0C26 38 36 26 50 6zM10 82q10-8 20 0t20 0 20 0 20 0v7q-10 8-20 0t-20 0-20 0-20 0z",
  chispa: "M54 4 26 54h18l-6 42 36-54H54z",
  herrera: "M14 26h46v18H14zM60 30h24v10H60zM32 44h10v50H32z",
  mastin: "M10 88c0-20 6-32 20-36l-2-18 12 8 16-4c14 2 24 10 32 22l-4 8-16 2-4 18H54l-4-14H34l-6 14zM64 48a3 3 0 1 0 .1 0zM44 20q-6-8 2-16-2 8 5 12 1-6 6-8-2 8 0 14z",
  duelista: "M82 6 40 60l-4-4L78 4zM18 6l42 54 4-4L22 4zM26 62l12 12-4 4-5-5-13 17-6-6 17-13-5-5zM74 62 62 74l4 4 5-5 13 17 6-6-17-13 5-5z",
  ogro: "M22 90c-2-22 4-36 14-42-6-4-8-12-6-20l-8-10 14 2c8-8 20-8 28 0l14-2-8 10c2 8 0 16-6 20 10 6 16 20 14 42H62V70H38v20zM42 28a3 3 0 1 0 .1 0zM58 28a3 3 0 1 0 .1 0zM42 40l3-6 3 6zM52 40l3-6 3 6z",
  bandada: "M50 40C40 22 24 16 6 20c16 4 24 14 28 28l16 8 16-8c4-14 12-24 28-28-18-4-34 2-44 20zM24 66c-4-8-10-10-18-9 6 3 9 8 11 14l7 3 7-3c2-6 5-11 11-14-8-1-14 1-18 9zM76 72c-4-8-10-10-18-9 6 3 9 8 11 14l7 3 7-3c2-6 5-11 11-14-8-1-14 1-18 9z",
  ariete: "M8 44h52c0-14 10-22 20-20 10 1 14 12 7 18-4 4-10 2-10-3-5 2-7 8-3 13l14 6v18H8zM20 80a8 8 0 1 0 .1 0zM66 80a8 8 0 1 0 .1 0z",
  draco: "M52 94c2-14-4-22-16-26l-26 6 14-16L6 44l22 2C26 28 34 14 52 6c-4 12-2 20 6 26l14-10-2 12 22 6-18 6c2 20-4 34-22 48zM62 38a2.6 2.6 0 1 0 .1 0z",
  descarga: "M58 2 20 56h22L30 98l50-60H54z",
  colada: "M8 90c4-20 14-26 18-44 3-14 12-18 14-38 8 10 12 18 10 30 6-2 9-8 9-16 11 14 9 28 15 40 6 10 14 14 18 28z",
};
const HILLS = "M0 74q18-14 36-6t30-4 34 2v34H0z";
export const CardArt = memo(function CardArt({ art, color }: { art: string; color: string }) {
  const [dark, mid, light] = SKY[color] ?? SKY.C, id = `cielo-${color}`, mark = art === "forest" || art === "mountain";
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="m-art">
      <defs><radialGradient id={id} cx="50%" cy="34%" r="75%"><stop offset="0" stopColor={light} stopOpacity=".85" /><stop offset=".28" stopColor={mid} /><stop offset="1" stopColor={dark} /></radialGradient></defs>
      <rect x="-50" width="200" height="100" fill={`url(#${id})`} />
      {!mark && <path d={HILLS} fill={dark} opacity=".7" />}
      <path d={D[art] ?? D.impulso} fill={mark ? dark : "#140d0a"} fillRule="evenodd" opacity=".92" transform="translate(13 13) scale(.74)" />
      <path d={D[art] ?? D.impulso} fill="none" stroke={light} strokeWidth="1.6" opacity=".75" transform="translate(13 13) scale(.74)" />
    </svg>
  );
});
