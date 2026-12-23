import { describe, expect, it } from "vitest";
import { CLOSED, followSelection, pressTool } from "./menuState";

describe("the open menu", () => {
  it("opens for the selection and closes on a second press", () => {
    const open = pressTool(CLOSED, "font", "a");
    expect(open).toEqual({ menu: "font", for: "a", picker: false });
    expect(pressTool(open, "font", "a").menu).toBeNull();
    expect(pressTool(open, "style", "a").menu).toBe("style");
  });
  it("goes back from the colour picker to the swatches on a press of its tool", () => {
    const picking = { menu: "colour", for: "a", picker: true } as const;
    expect(pressTool(picking, "colour", "a")).toEqual({ menu: "colour", for: "a", picker: false });
    expect(pressTool(picking, "font", "a")).toEqual({ menu: "font", for: "a", picker: false });
  });
  it("is forgotten when the selection goes or changes, so it never comes back by itself", () => {
    const open = pressTool(CLOSED, "font", "a");
    expect(followSelection(open, "a")).toBe(open);
    expect(followSelection(open, null)).toBe(CLOSED);
    expect(followSelection(open, "b")).toBe(CLOSED);
    expect(followSelection(CLOSED, "b")).toBe(CLOSED);
  });
});
