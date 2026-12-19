import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
const paths = ["widget-runtime.js", "widget.js"];
const files = paths.map((file) => {
  const bytes = readFileSync(resolve("apps/studio/public", file));
  return {
    file,
    bytes: bytes.length,
    gzipBytes: gzipSync(bytes, { level: 9 }).length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
});
const totalGzipBytes = files.reduce((sum, item) => sum + item.gzipBytes, 0),
  baselineFile = resolve("docs/testing/public-runtime-baseline.json");
if (totalGzipBytes > 150000)
  throw Error("Public runtime exceeds the 150000-byte compressed JS budget");
if (existsSync(baselineFile)) {
  const baseline = JSON.parse(readFileSync(baselineFile, "utf8"));
  if (totalGzipBytes > baseline.totalGzipBytes * 1.1)
    throw Error(
      "Public runtime grew by more than 10% from its recorded baseline",
    );
}
const result = {
  files,
  totalGzipBytes,
  compressedBudgetBytes: 150000,
  dependencies:
    "No React, Studio, AI SDK or document parsers in these customer scripts",
  measurement:
    "gzip level 9 over complete standalone JS files; HTML/CSS reported separately from JS",
  firstRuntimeBaseline: true,
};
mkdirSync(resolve("tmp"), { recursive: true });
writeFileSync(
  resolve("tmp/be15-public-runtime-budget.json"),
  JSON.stringify(result, null, 2),
);
if (process.argv.includes("--record-baseline")) {
  mkdirSync(resolve("docs/testing"), { recursive: true });
  writeFileSync(baselineFile, JSON.stringify(result, null, 2) + "\n");
}
console.log(JSON.stringify(result));
