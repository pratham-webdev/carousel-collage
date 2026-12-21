export type FontCategory = "sans" | "serif" | "display" | "script" | "mono";

export type FontFaceFile = {
  style: "normal" | "italic";
  /** A single weight ("700") or a variable range ("100 900"), as in CSS. */
  weight: string;
  url: string;
};

export type BundledFamily = {
  family: string;
  category: FontCategory;
  /** Weights offered in the picker. */
  weights: number[];
  italic: boolean;
  faces: FontFaceFile[];
};
