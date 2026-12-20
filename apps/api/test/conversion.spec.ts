import { it, expect } from "vitest";
import { reportingStart, submissionsPerView } from "../src/common/conversion";
it("counts UTC calendar days across month boundaries", () => {
  expect(
    reportingStart(7, new Date("2026-03-03T23:59:00Z")).toISOString(),
  ).toBe("2026-02-25T00:00:00.000Z");
});
it("keeps missing views distinct from no leads and allows repeat submissions", () => {
  expect(submissionsPerView(1, 0)).toBeNull();
  expect(submissionsPerView(0, 3)).toBe(0);
  expect(submissionsPerView(1, 3)).toBe(33.33);
  expect(submissionsPerView(3, 2)).toBe(150);
});
