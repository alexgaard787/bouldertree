#!/usr/bin/env node
// Proves the volunteer path works: drop ONE new forks/<group>/group.json, run the one build command,
// and the group's page appears everywhere. Cleans up and restores the committed pages afterwards.
import { strict as assert } from "node:assert";
import { test, after } from "node:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const REPO = join(ROOT, "..", "..");
const FORKS = join(REPO, "forks");
const BETA = join(REPO, "platforms", "regional-site", "beta-site");
const SLUG = "tmp-test-serenity-group";
const build = (...a) => spawnSync(process.execPath, [join(ROOT, "scripts", "build-all.js"), ...a], { encoding: "utf8" });
const base = JSON.parse(readFileSync(join(ROOT, "examples", "bottom-line-club-101.v2.json"), "utf8"));
const cfg = (over) => JSON.stringify({ ...base, slug: SLUG, groupName: "Serenity Group", area: "El Paso", areaSlug: "el-paso",
  meetings: [{ ...base.meetings[0], day: "Wednesday", time: "18:00", attendance: "in-person", format: "closed" }], ...over }, null, 2) + "\n";
const put = (folder, text) => { mkdirSync(join(FORKS, folder), { recursive: true }); writeFileSync(join(FORKS, folder, "group.json"), text); };

after(() => {
  for (const f of [SLUG, "tmp-test-wrong-folder"]) rmSync(join(FORKS, f), { recursive: true, force: true });
  const r = build();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(build("--check").status, 0, "committed pages restored after the test");
});

test("one new group.json + one build command = the group's page, listed everywhere", () => {
  put(SLUG, cfg({}));
  const r = build();
  assert.equal(r.status, 0, r.stderr);
  for (const f of ["index.html", "fork.manifest.json", "group.jsonld.json"]) assert.ok(existsSync(join(FORKS, SLUG, f)), `forks/${SLUG}/${f}`);
  assert.ok(existsSync(join(BETA, "groups", SLUG, "index.html")), "beta group page");
  assert.match(readFileSync(join(BETA, "areas", "el-paso", "index.html"), "utf8"), /Serenity Group/);
  assert.ok(JSON.parse(readFileSync(join(BETA, "meetings.json"), "utf8")).some((m) => m.group === "Serenity Group" && m.day === 3 && m.time === "18:00"));
  assert.equal(build("--check").status, 0, "fresh build is up to date");
});

test("a group file with a phone number is refused and nothing is written", () => {
  put(SLUG, cfg({ welcomeCopy: "Call 512-555-0142 for a ride" }));
  const before = readFileSync(join(BETA, "meetings.json"), "utf8");
  const r = build();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /nothing written/);
  assert.equal(readFileSync(join(BETA, "meetings.json"), "utf8"), before);
});

test("folder name and slug must match", () => {
  rmSync(join(FORKS, SLUG), { recursive: true, force: true });
  put("tmp-test-wrong-folder", cfg({}));
  const r = build();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Make them the same/);
  assert.ok(!existsSync(join(FORKS, SLUG)));
});
