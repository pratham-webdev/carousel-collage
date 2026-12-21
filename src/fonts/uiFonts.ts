// Interface font (PLAN.md §5.7): Hanken Grotesk for all UI. Latin only,
// self-hosted and precached.
import sansUrl from "@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2?url";

const css = `
@font-face { font-family: "Hanken Grotesk"; font-style: normal; font-display: swap;
  font-weight: 100 900; src: url(${sansUrl}) format("woff2"); }
`;

const style = document.createElement("style");
style.textContent = css;
document.head.appendChild(style);
