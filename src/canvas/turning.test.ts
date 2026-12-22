import { describe, expect, it } from "vitest";
import { startTurn } from "./turning";

/** Turn the fingers from 0 to each angle in small steps; returns the last answer. */
const sweep = (turn: ReturnType<typeof startTurn>, from: number, to: number) => {
  let r = turn(from);
  const n = Math.ceil(Math.abs(to - from) * 2);
  for (let i = 1; i <= n; i++) r = turn(from + ((to - from) * i) / n);
  return r;
};

describe("turning with two fingers", () => {
  it("keeps the angle while the fingers barely turn", () => {
    expect(sweep(startTurn(0, 0), 0, 5.5)).toEqual({ rotation: 0, turning: false, caught: false });
    // A small correction made earlier survives a pinch to zoom.
    expect(sweep(startTurn(1.5, 0), 0, -5.5).rotation).toBe(1.5);
  });

  it("starts turning with a small step, then follows the fingers", () => {
    const turn = startTurn(0, 0);
    expect(sweep(turn, 0, 6)).toEqual({ rotation: 4, turning: true, caught: false });
    expect(sweep(turn, 6, 20).rotation).toBeCloseTo(18);
  });

  it("catches at level and lets go a little further out", () => {
    const turn = startTurn(20, 0);
    expect(sweep(turn, 0, -19.5)).toEqual({ rotation: 0, turning: true, caught: true });
    expect(sweep(turn, -19.5, -25.5).rotation).toBe(0);
    expect(sweep(turn, -25.5, -27).rotation).toBeCloseTo(-5);
  });

  it("catches at a quarter turn", () => {
    expect(sweep(startTurn(0, 0), 0, 91)).toEqual({ rotation: 90, turning: true, caught: true });
  });

  it("doesn't jump when the fingers pass the half turn", () => {
    expect(startTurn(0, 178)(-178)).toMatchObject({ rotation: 0, turning: false });
    expect(startTurn(30, 175)(-175).rotation).toBeCloseTo(38);
  });
});
