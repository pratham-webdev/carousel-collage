import Konva from "konva";

// Cap the canvas pixel ratio at 2 (PLAN.md §5.3 / §7.4). Phones with a 3× screen
// would otherwise use 2.25× the memory per canvas for little visible gain.
// Must run before any Stage is created.
Konva.pixelRatio = Math.min(globalThis.devicePixelRatio || 1, 2);

export default Konva;
