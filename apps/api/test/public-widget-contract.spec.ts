import { describe, expect, it } from "vitest";
import {
  PublicEvaluateSchema,
  PublicSubmissionSchema,
} from "../src/common/contracts";

const estimate = {
  inputs: { length: 5, width: 4, height: 3, coats: 2 },
  versionChecksum: "room-painting-v1",
  locale: "en",
};
const context = { source: "link", device: "desktop" };

describe("Published widget requests", () => {
  it("accepts legacy estimates and the current widget payload", () => {
    expect(PublicEvaluateSchema.parse(estimate).recordAnalytics).toBe(true);
    const request = {
      ...estimate,
      context,
      firstEstimateAttempt: true,
      recordAnalytics: false,
    };
    expect(PublicEvaluateSchema.parse(request)).toMatchObject(request);
  });

  it("accepts the same context on a consented quote request", () => {
    const quote = {
      ...estimate,
      name: "Test",
      contact: "test@example.org",
      context,
      termsAccepted: true,
    };
    expect(PublicSubmissionSchema.parse(quote)).toMatchObject(quote);
    expect(
      PublicSubmissionSchema.safeParse({ ...quote, termsAccepted: false })
        .success,
    ).toBe(false);
  });

  it.each([
    { context: { ...context, source: "invalid" } },
    { context: { ...context, country: "PK" } },
    { context: { ...context, geo: "x".repeat(101) } },
    { firstEstimateAttempt: "true" },
    { unknownField: true },
  ])("rejects invalid or unexpected fields %o", (extra) => {
    expect(
      PublicEvaluateSchema.safeParse({ ...estimate, ...extra }).success,
    ).toBe(false);
  });
});
