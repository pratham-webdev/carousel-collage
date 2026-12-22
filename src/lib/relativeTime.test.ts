import { expect, it } from "vitest";
import { changedAt, daysAgo } from "./relativeTime";

const now = new Date(2026, 11, 22, 9, 30).getTime();
const at = (...a: [number, number, number, number]) => new Date(...a).getTime();

it("says when a project was last changed", () => {
  expect(changedAt(now - 5000, now)).toBe("just now");
  expect(changedAt(now - 120_000, now)).toBe("2 min ago");
  expect(changedAt(at(2026, 11, 22, 7), now)).toBe("3 h ago");
  expect(changedAt(at(2026, 11, 21, 23), now)).toBe("yesterday");
  expect(changedAt(at(2026, 11, 12, 10), now)).toBe("12 Dec");
  expect(changedAt(at(2025, 11, 12, 10), now)).toBe("12 Dec 2025");
});

it("counts days since a backup", () => {
  expect(daysAgo(now, now)).toBe("today");
  expect(daysAgo(at(2026, 11, 21, 23), now)).toBe("yesterday");
  expect(daysAgo(at(2026, 11, 19, 12), now)).toBe("3 days ago");
});
