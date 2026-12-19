import { test, expect } from "@playwright/test";
import { readProjection } from "../src/app/public-runtime/projection";
import { renderWidget } from "../src/app/public-runtime/render";
const sample = {
  slug: "safe-estimate",
  name: "Safe estimate",
  versionChecksum: "version-checksum",
  isPreview: false,
  config: {
    fields: [
      {
        id: "quantity",
        label: "<img src=x onerror=alert(1)>",
        type: "number",
        defaultValue: 100,
      },
    ],
    pricing: { formula: "PRIVATE_RULE_SHOULD_NOT_SHIP" },
    privateNotes: "PRIVATE_ACCOUNT_SHOULD_NOT_SHIP",
    branding: { logoUrl: "javascript:alert(1)" },
  },
};
test("public projection rejects malformed fields and preview scope confusion", () => {
  expect(() => readProjection({ ...sample, isPreview: true })).toThrow();
  expect(() =>
    readProjection({
      ...sample,
      config: { fields: [{ id: "one", label: "Bad", type: "script" }] },
    }),
  ).toThrow();
  expect(() =>
    readProjection({
      ...sample,
      config: {
        fields: Array.from({ length: 51 }, () => sample.config.fields[0]),
      },
    }),
  ).toThrow();
});
test("public HTML escapes business text and excludes rules, SDKs and private data", () => {
  const parsed = readProjection(sample);
  const html = renderWidget(
    parsed,
    "https://api.example.test",
    "nonce-fixture",
  );
  expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
  expect(html).not.toContain("<img src=x");
  expect(html).not.toContain("javascript:");
  expect(html).not.toContain("PRIVATE_RULE_SHOULD_NOT_SHIP");
  expect(html).not.toContain("PRIVATE_ACCOUNT_SHOULD_NOT_SHIP");
  expect(html).not.toContain("/_next/");
  expect(html).toContain('nonce="nonce-fixture"');
});
test("secure review renderer disables submissions in its display contract", () => {
  const parsed = readProjection({ ...sample, isPreview: true }, true);
  const html = renderWidget(
    parsed,
    "https://api.example.test",
    "nonce-fixture",
    "token-fixture",
  );
  expect(html).toContain("Private review - no submissions or analytics");
  expect(html).toContain('"enabled":false');
  expect(html).toContain("previews/token-fixture");
});

test("configured RTL locale is preserved by the isolated renderer", () => {
  const projection = readProjection({
    ...sample,
    config: { ...sample.config, locale: "ur" },
  });
  expect(
    renderWidget(projection, "https://api.example.test", "nonce-fixture"),
  ).toContain('<html lang="ur" dir="rtl">');
});
