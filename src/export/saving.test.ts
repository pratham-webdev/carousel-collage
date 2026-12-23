import { afterEach, describe, expect, it, vi } from "vitest";
import { saveOnce, savingNow } from "./saving";

afterEach(() => vi.useRealTimers());

describe("saving", () => {
  it("runs one save at a time, and counts it", async () => {
    vi.useFakeTimers();
    let finish = () => {};
    const first = saveOnce(3, (report) => new Promise<void>((done) => { report(2); finish = done; }));
    expect(savingNow()).toEqual({ done: 2, total: 3 });
    expect(await saveOnce(3, async () => { throw new Error("ran twice"); })).toBe("busy");
    finish();
    // Held for a second: names go by the second and must not repeat.
    await vi.advanceTimersByTimeAsync(900);
    expect(savingNow()).not.toBeNull();
    await vi.advanceTimersByTimeAsync(100);
    expect(await first).toBe("saved");
    expect(savingNow()).toBeNull();
  });
  it("lets go after a failure", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const failed = saveOnce(1, async () => { throw new Error("no"); });
    await vi.advanceTimersByTimeAsync(1000);
    expect(await failed).toBe("failed");
    expect(savingNow()).toBeNull();
  });
});
