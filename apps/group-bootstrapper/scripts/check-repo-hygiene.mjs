// Repo hygiene guard (Traditions Eleven & Twelve: anonymity). Fails if any tracked text file contains
// a real-looking email address or phone number. Placeholders are allowed: *@example.* addresses,
// *@users.noreply.github.com, the literal [VERIFY], and 555-01xx fictional numbers.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const files = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean)
  .filter((f) => !/(^|\/)package-lock\.json$/.test(f) && !/\.(png|jpe?g|gif|ico|pdf|woff2?)$/i.test(f));

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const OK_EMAIL = /@(?:[A-Za-z0-9-]+\.)*(?:example\.(?:com|org|net)|users\.noreply\.github\.com|bouldertree\.invalid)$/i;
const PHONE = /(?<![\d.])(?:\+?1[\s.-]?)?\(?[2-9]\d{2}\)?[\s.-]\d{3}[\s.-]\d{4}(?![\d])/g;
const OK_PHONE = /555[\s.-]01\d\d/;
// The one role-based service address a region configures (region.json contacts.webservantEmail) is allowed.
let roleEmails = [];
try { const r = JSON.parse(readFileSync(join(root, "platforms", "regional-site", "data", "region.json"), "utf8")); roleEmails = [r.contacts?.webservantEmail].filter((e) => e && e.includes("@")); } catch {}
const problems = [];
for (const f of files) {
  let text; try { text = readFileSync(join(root, f), "utf8"); } catch { continue; }
  if (text.includes("\u0000")) continue;
  text.split("\n").forEach((line, i) => {
    for (const m of line.match(EMAIL) || []) if (!OK_EMAIL.test(m) && !roleEmails.includes(m)) problems.push(`${f}:${i + 1}: non-placeholder email "${m}"`);
    for (const m of line.match(PHONE) || []) if (!OK_PHONE.test(m)) problems.push(`${f}:${i + 1}: possible phone number "${m}"`);
  });
}
if (problems.length) { console.error(problems.join("\n")); console.error(`\nrepo hygiene: ${problems.length} problem(s)`); process.exit(1); }
console.log(`repo hygiene: ${files.length} tracked files scanned, no real-looking emails or phone numbers`);
