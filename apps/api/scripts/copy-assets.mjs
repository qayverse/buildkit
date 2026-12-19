import { copyFileSync, mkdirSync } from "node:fs";
mkdirSync("dist/authoring", { recursive: true });
copyFileSync(
  "src/authoring/document-extraction.worker.mjs",
  "dist/authoring/document-extraction.worker.mjs",
);
