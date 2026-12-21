// Interface fonts for the "Studio" design (PLAN.md §5.7): Instrument Sans for
// all UI, Instrument Serif for titles. Latin only, self-hosted and precached.
import sansUrl from "@fontsource-variable/instrument-sans/files/instrument-sans-latin-wdth-normal.woff2?url";
import serifUrl from "@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2?url";
import serifItalicUrl from "@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff2?url";

const css = `
@font-face { font-family: "Instrument Sans"; font-style: normal; font-display: swap;
  font-weight: 400 700; font-stretch: 75% 100%; src: url(${sansUrl}) format("woff2"); }
@font-face { font-family: "Instrument Serif"; font-style: normal; font-display: swap;
  font-weight: 400; src: url(${serifUrl}) format("woff2"); }
@font-face { font-family: "Instrument Serif"; font-style: italic; font-display: swap;
  font-weight: 400; src: url(${serifItalicUrl}) format("woff2"); }
`;

const style = document.createElement("style");
style.textContent = css;
document.head.appendChild(style);
