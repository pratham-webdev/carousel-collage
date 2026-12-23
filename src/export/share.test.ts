import { describe, expect, it } from "vitest";
import { SHARE_LIMIT, shareBatches, shareFailure, shareLabel, whenReady } from "./share";

const slides = (n: number) => Array.from({ length: n }, (_, i) => i);

describe("share batches", () => {
  it("splits into groups of the limit", () => {
    expect(SHARE_LIMIT).toBe(10);
    expect(shareBatches(slides(1)).map((b) => b.length)).toEqual([1]);
    expect(shareBatches(slides(10)).map((b) => b.length)).toEqual([10]);
    expect(shareBatches(slides(11)).map((b) => b.length)).toEqual([10, 1]);
    expect(shareBatches(slides(20)).map((b) => b.length)).toEqual([10, 10]);
    expect(shareBatches([])).toEqual([]);
  });
  it("names a batch by its slide numbers, only when there is more than one", () => {
    expect(shareLabel(shareBatches(slides(3)), 0)).toBe("Share");
    expect(shareLabel(shareBatches(slides(20)), 0)).toBe("Share 1–10");
    expect(shareLabel(shareBatches(slides(20)), 1)).toBe("Share 11–20");
    expect(shareLabel(shareBatches(slides(11)), 1)).toBe("Share 11");
  });
});

describe("the tap", () => {
  it("shares by itself only while the tap is fresh", () => {
    expect(whenReady(true)).toBe("share");
    expect(whenReady(false)).toBe("shareNow");
  });
  it("tells a cancelled share from an expired tap and a real failure", () => {
    expect(shareFailure(new DOMException("", "AbortError"))).toBe("cancelled");
    expect(shareFailure(new DOMException("", "NotAllowedError"))).toBe("shareNow");
    expect(shareFailure(new DOMException("", "DataError"))).toBe("failed");
  });
});
