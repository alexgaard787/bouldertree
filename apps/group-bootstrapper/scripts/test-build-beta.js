#!/usr/bin/env node
// Tests for build-beta.js (plain words: checks the beta site is safe and complete before anyone sees it).
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { existsSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { buildBeta, collectMeetings, externalRel, meetingGuideFeed, sitemapXml, themeColor } from "./build-beta.js";

const res = buildBeta({ outDir: "/nonexistent" });
const html = [...res.files].filter(([p]) => p.endsWith(".html"));
const text = (p) => String(res.files.get(p));

test("builds every expected page", () => {
  for (const p of ["index.html", "meetings/index.html", "newcomers/index.html", "service/index.html", "areas/index.html", "council/index.html", "404.html", "groups/bottom-line-club-101/index.html", "areas/austin-central-texas/index.html"]) assert.ok(res.files.has(p), p);
  for (const p of ["manifest.webmanifest", "sw.js", "robots.txt", "meetings.json", "assets/app.js", "assets/site.css"]) assert.ok(res.files.has(p), p);
});

test("every page: strict CSP, noindex, no inline executable script, nothing loaded from another site", () => {
  for (const [p, h] of html) {
    assert.match(h, /Content-Security-Policy" content="default-src 'none'; script-src 'self';/, p);
    assert.match(h, /<meta name="robots" content="noindex, nofollow">/, p);
    for (const m of h.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>/g)) assert.match(m[1], /type="application\/(ld\+)?json"/, `${p}: inline script ${m[0]}`);
    // Resources (scripts, styles, fonts, icons, images, frames, embeds) must come from this site.
    for (const m of h.matchAll(/<(script|link|img|iframe|object|source|video|audio)\b[^>]*\b(?:src|href|data)="(?:https?:)?\/\/[^"]*"/g)) assert.fail(`${p}: external resource ${m[0]}`);
    // Plain links to other websites are fine, but must not pass along where the visitor came from.
    for (const m of h.matchAll(/<a\b[^>]*href="https?:\/\/[^"]*"[^>]*>/g)) assert.match(m[0], /rel="noopener noreferrer"/, `${p}: ${m[0]}`);
  }
});

test("every internal link points at a file the build writes", () => {
  for (const [p, h] of html) {
    for (const [, href] of h.matchAll(/\bhref="([^"#?]+)(?:[#?][^"]*)?"/g)) {
      if (/^(mailto|tel|data|blob|https?):/.test(href)) continue;
      const target = normalize(join(dirname(p), href)).split("\\").join("/");
      assert.ok(res.files.has(target), `${p} -> ${href} (${target})`);
    }
  }
});

test("CSS loads nothing from another site; build adds rel to outside links", () => {
  assert.ok(!/url\(\s*["']?(?:https?:)?\/\//.test(text("assets/site.css")));
  assert.equal(externalRel('<a href="https://example.org/x" rel="noopener">'), '<a rel="noopener noreferrer" href="https://example.org/x">');
  assert.equal(externalRel('<a href="../meetings/index.html">'), '<a href="../meetings/index.html">');
  assert.equal(themeColor({ brand: { primaryColor: "#123456" } }), "#123456");
  assert.equal(themeColor({}), "#00594F");
  assert.match(text("index.html"), /<meta name="theme-color" content="#00594F">/);
  assert.equal(JSON.parse(text("manifest.webmanifest")).theme_color, "#00594F");
});

test("JSON-LD parses and never carries [VERIFY]", () => {
  let n = 0;
  for (const [p, h] of html) for (const [, j] of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    const o = JSON.parse(j); n++;
    assert.equal(o["@context"], "https://schema.org", p);
    assert.ok(!j.includes("[VERIFY]"), `${p}: JSON-LD contains [VERIFY]`);
  }
  assert.ok(n >= 10, `expected JSON-LD on home, areas and groups (got ${n})`);
});

test("anonymity: no emails or phone numbers anywhere in the output", () => {
  for (const [p, c] of res.files) {
    if (Buffer.isBuffer(c)) continue;
    assert.ok(!/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/.test(c.replace(/@bouldertree\.invalid|@example\.(com|org)/g, "")), `${p}: email-like text`);
    assert.ok(!/(?<![\d.])\(?[2-9]\d{2}\)?[\s.-]\d{3}[\s.-]\d{4}(?!\d)/.test(c), `${p}: phone-like text`);
  }
});

test("meetings: only confirmed day/time, Meeting Guide feed shape, no guessed time zone", () => {
  const feed = JSON.parse(text("meetings.json"));
  assert.ok(feed.length >= 1);
  for (const m of feed) {
    assert.ok(Number.isInteger(m.day) && m.day >= 0 && m.day <= 6);
    assert.match(m.time, /^\d{2}:\d{2}$/);
    assert.ok(m.name && m.slug && Array.isArray(m.types));
    assert.ok(!JSON.stringify(m).includes("[VERIFY]"));
    assert.ok(!("timezone" in m), "timezone is [VERIFY] in the sample, so it must be left out");
    assert.ok(!m.types.includes("ONL"), "no confirmed online link in the sample, so no ONL");
  }
  assert.equal(feed[0].country, "US");
  const region = { areas: [{ slug: "a", name: "A" }] };
  const forks = [{ slug: "g", cfg: { groupName: "G", areaSlug: "a", venueLabel: "V", venueAddress: "[VERIFY]", links: { onlineMeetingUrl: "https://example.org/meet" }, meetings: [{ day: "[VERIFY]", time: "19:00" }, { day: "Monday", time: "7:00 p.m.", attendance: "online", format: "closed", timezone: "America/Chicago" }] } }];
  const ms = collectMeetings(region, forks);
  assert.equal(ms.length, 1, "meeting with [VERIFY] day is dropped");
  const f = meetingGuideFeed(ms, forks)[0];
  assert.deepEqual([f.day, f.time, f.timezone, f.types.join(), f.conference_url], [1, "19:00", "America/Chicago", "C,ONL", "https://example.org/meet"]);
  const noLink = [{ ...forks[0], cfg: { ...forks[0].cfg, links: {} } }];
  assert.equal(meetingGuideFeed(collectMeetings(region, noLink), noLink)[0].types.join(), "C", "online meeting without a confirmed link: no ONL");
});

test("beta stays out of search engines until launch; sitemap only with a confirmed base URL", () => {
  assert.match(text("robots.txt"), /Disallow: \//);
  assert.ok(!res.files.has("sitemap.xml"));
  const sm = sitemapXml("https://example.org/region", ["index.html", "areas/a/index.html"]);
  assert.match(sm, /<loc>https:\/\/example\.org\/region\/<\/loc>/);
  assert.match(sm, /<loc>https:\/\/example\.org\/region\/areas\/a\/<\/loc>/);
});

test("service worker caches only this site's own files", () => {
  const sw = text("sw.js");
  const files = JSON.parse(sw.match(/var FILES = (\[.*\]);/)[1]);
  for (const f of files) assert.ok(res.files.has(f), f);
  assert.ok(!/https?:\/\//.test(sw));
});

test("V1 single-page site is untouched by the beta build", () => {
  assert.ok(existsSync(new URL("../../../platforms/regional-site/site/index.html", import.meta.url)));
});

test("guidelines: required wording comes from region.json and appears where it should", async () => {
  const { readFileSync } = await import("node:fs");
  const region = JSON.parse(readFileSync(new URL("../../../platforms/regional-site/data/region.json", import.meta.url), "utf8"));
  const g = region.guidelines;
  const e = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  for (const p of ["disclaimers/index.html", "privacy/index.html", "accessibility/index.html", "contribute/index.html"]) assert.ok(res.files.has(p), p);
  for (const [p, h] of html) {
    assert.ok(h.includes(e(g.tradition6Disclaimer)), `${p}: Tradition Six disclaimer in footer`);
    assert.ok(h.includes(`disclaimers/index.html">${e(g.siteDisclaimersTitle)}</a>`), `${p}: link titled "${g.siteDisclaimersTitle}"`);
    assert.ok(!/donate|paypal|stripe|venmo|cash\s?app/i.test(h.replace(/no donate button/gi, "")), `${p}: no donation or payment wording/links`);
  }
  const disc = text("disclaimers/index.html");
  for (const d of g.siteDisclaimers) assert.ok(disc.includes(e(d)), "every site disclaimer, word for word");
  assert.ok(text("contribute/index.html").includes("does not collect money"));
  assert.ok(text("groups/bottom-line-club-101/index.html").includes(e(g.onlineMeetingDisclaimer).slice(0, 60)), "hybrid group shows the online meeting disclaimer");
  assert.ok(text("service/index.html").includes(e(g.eventsDisclaimer).slice(0, 60)), "conference card carries the events disclaimer");
});

test("events: page per event, buttons only for confirmed links, disclaimer beside the hotel link, calendar files", async () => {
  const { readFileSync } = await import("node:fs");
  const data = JSON.parse(readFileSync(new URL("../../../platforms/regional-site/data/events.json", import.meta.url), "utf8"));
  const region = JSON.parse(readFileSync(new URL("../../../platforms/regional-site/data/region.json", import.meta.url), "utf8"));
  assert.ok(res.files.has("events/index.html"));
  for (const e of data.items) {
    const p = `events/${e.slug}/index.html`, h = text(p);
    assert.ok(res.files.has(p), p);
    const amp = (u) => u.replace(/&/g, "&amp;");
    const hotelBtn = /^https?:\/\//.test(e.hotel.bookingUrl) && !e.hotel.bookingUrl.includes("[VERIFY]");
    assert.equal(h.includes(">Reserve your room<span"), hotelBtn, `${p}: reserve button only with a confirmed link`);
    if (hotelBtn) {
      const at = h.indexOf(amp(e.hotel.bookingUrl));
      const tag = h.slice(h.lastIndexOf("<a", at), h.indexOf(">", at) + 1);
      assert.match(tag, /rel="noopener noreferrer"/, "outside link drops referrer");
      assert.match(tag, /target="_blank"/);
      assert.ok(h.includes("opens " + e.hotel.business), "says it opens another site in a new tab");
      const disc = region.guidelines.externalLinkDisclaimer.split("{business}").join(e.hotel.business).replace(/&/g, "&amp;");
      const d = h.indexOf(disc.slice(0, 80).replace(/'/g, "&#39;"));
      assert.ok(d > at && d - at < 600, "Tradition Six / business disclaimer right after the booking link");
    }
    assert.equal(h.includes(">Register<span"), /^https?:\/\//.test(e.registration.url), `${p}: register button only with a confirmed link`);
    const ics = text(`events/${e.slug}/event.ics`);
    assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
    assert.ok(ics.includes(`DTSTART;VALUE=DATE:${e.startDate.replace(/-/g, "")}`), "all-day start when times are not confirmed");
    assert.ok(!ics.includes("[VERIFY]"));
    const ld = JSON.parse(h.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.equal(ld["@type"], "Event");
    assert.equal(ld.startDate, e.startDate);
    assert.ok(!("offers" in ld), "no prices in structured data until confirmed");
  }
  const featured = data.items.filter((e) => e.featured);
  for (const e of featured) assert.ok(text("index.html").includes(`events/${e.slug}/index.html`), "featured event card on the home page");
});
