import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
  .split("\0")
  .filter(Boolean);
const patterns = [
  /sb_secret_[A-Za-z0-9_-]{24,}/g,
  /polar_oat_[A-Za-z0-9_-]{24,}/g,
  /sk_live_[A-Za-z0-9]{16,}/g,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g,
  /postgres(?:ql)?:\/\/[^:\s]+:[^@\s]{24,}@/g,
];
const findings = [];
for (const path of files) {
  if (/(?:^|\/)\.env(?:\.|$)/.test(path) && !path.endsWith(".env.example")) {
    findings.push(path + ": tracked environment file");
    continue;
  }
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    continue;
  }
  for (const pattern of patterns) {
    pattern.lastIndex = 0;
    for (const match of text.matchAll(pattern)) {
      if (/fixture|REPLACE_ME|EXAMPLE|YOUR_|\$\{/.test(match[0])) continue;
      findings.push(
        path +
          ": credential-like value at line " +
          (text.slice(0, match.index).match(/\n/g) || []).length,
      );
    }
  }
}
if (findings.length) {
  console.error(findings.join("\n"));
  process.exitCode = 1;
} else
  console.log(
    "Tracked-file credential-pattern scan passed. This supplements review; it is not a full Gitleaks/history scan.",
  );
