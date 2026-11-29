#!/usr/bin/env node
/**
 * build-all.js: the one command behind `npm run build` and the "Rebuild pages" button.
 *
 * In plain words:
 *   1. Finds every forks/<group>/group.json (one file per local group, edited by a volunteer).
 *   2. Checks each one (names, phone numbers, commercial links, schema) and makes that group's page.
 *      A new folder that holds only group.json is fine: its page is created next to it.
 *   3. Rebuilds the V1 regional page (platforms/regional-site/site/) so it lists every group.
 *   4. Rebuilds the multi-page beta (platforms/regional-site/beta-site/).
 * If any group file fails a check, nothing is written for that run and the error says why.
 *
 * Usage: node scripts/build-all.js            build everything
 *        node scripts/build-all.js --check    CI: fail if any committed page is out of date (writes nothing)
 *        node scripts/build-all.js --forks-only
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { FORKS_DIR } from "./lib/site-kit.js";
import { bootstrapGroup, writeFork } from "./bootstrap-group.js";

const HERE = dirname(fileURLToPath(import.meta.url));

export function groupConfigs(forksDir = FORKS_DIR) {
  if (!existsSync(forksDir)) return [];
  return readdirSync(forksDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.includes(".tmp-") && existsSync(join(forksDir, d.name, "group.json")))
    .map((d) => join(forksDir, d.name, "group.json"))
    .sort();
}

function runNode(script, args) {
  const r = spawnSync(process.execPath, [join(HERE, script), ...args], { stdio: "inherit" });
  return r.status === 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const check = args.includes("--check");
  const files = groupConfigs();
  if (!files.length) console.error("build-all: no forks/<group>/group.json found (the regional pages are still built)");
  // Phase 1: check every group file first; write nothing if any fails.
  const results = [], errors = [];
  for (const f of files) {
    const folder = basename(dirname(f));
    const res = bootstrapGroup(f);
    if (!res.ok) { errors.push(`${folder}/group.json:\n  - ${res.errors.join("\n  - ")}`); continue; }
    if (res.slug !== folder) { errors.push(`${folder}/group.json: "slug" is "${res.slug}" but the folder is "${folder}". Make them the same.`); continue; }
    results.push(res);
  }
  if (errors.length) { console.error(`build-all: FAIL, nothing written.\n${errors.join("\n")}`); process.exit(1); }
  // Phase 2: write (or compare) group pages.
  let stale = [];
  for (const res of results) {
    if (check) {
      const s = Object.entries(res.files).filter(([n, b]) => !existsSync(join(res.forkDir, n)) || readFileSync(join(res.forkDir, n), "utf8") !== b).map(([n]) => n);
      if (s.length) stale.push(`forks/${res.slug} (${s.join(", ")})`);
    } else {
      writeFork(res);
      console.error(`build-all: group page forks/${res.slug}/ written`);
    }
  }
  if (stale.length) { console.error(`build-all --check: STALE ${stale.join("; ")}. Run npm run build`); process.exit(1); }
  if (check) console.error(`build-all --check: ${results.length} group page(s) up to date`);
  if (args.includes("--forks-only")) process.exit(0);
  // Phase 3 and 4: regional V1 page and the beta site.
  const extra = check ? ["--check"] : [];
  if (!runNode("build-region.js", extra) || !runNode("build-beta.js", extra)) process.exit(1);
}
