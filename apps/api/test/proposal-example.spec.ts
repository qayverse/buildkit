import { it, expect } from "vitest";
import { proposalExample } from "../src/authoring/proposal-example";
import { findSystemTemplate } from "../src/discovery/template-catalogue";
it("calculates examples using the actual prices and customer choices", () => {
  expect(
    proposalExample(findSystemTemplate("copy-shop")!.defaultConfig)?.result,
  ).toBe("USD 30");
  expect(
    proposalExample(findSystemTemplate("venue-finder")!.defaultConfig)?.result,
  ).toContain("Hall B");
  expect(proposalExample({ fields: [{}] })).toBeNull();
});

it("uses a future date for a calendar question", () => {
  const date = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  expect(
    proposalExample(
      findSystemTemplate("wedding-marquee")!.defaultConfig,
    )?.answers.join(" "),
  ).toContain(date);
});
