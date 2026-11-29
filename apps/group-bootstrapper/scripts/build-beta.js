#!/usr/bin/env node
/**
 * build-beta.js: builds the multi-page regional site BETA (V2) into platforms/regional-site/beta-site/.
 *
 * In plain words: it reads the same files a volunteer already edits
 *   - platforms/regional-site/data/region.json, news.json, flyers.json  (the region's details)
 *   - forks/<slug>/group.json                                            (one file per local group)
 * and writes a small static website (plain HTML/CSS/JS, no external requests) with:
 *   home, a meeting finder, a page for newcomers and families, a service page (news, flyers, forms),
 *   one page per area, one page per group, a council-area placeholder, offline support,
 *   and a meetings.json feed in the Meeting Guide format (code4recovery spec) other tools can read.
 *
 * Nothing here is specific to one fellowship: names and wording come from region.json and group.json.
 * The V1 single-page site (platforms/regional-site/site/) is not touched.
 *
 * Usage:  node scripts/build-beta.js            (writes the site)
 *         node scripts/build-beta.js --check    (CI: fails if the committed beta-site is stale)
 *         node scripts/build-beta.js --out DIR  (write somewhere else, e.g. for a test)
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, copyFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { C, CA, REPO, assets, listForks, loadFeeds, regionJsonLd, to24 } from "./lib/site-kit.js";

export const BETA_SRC = join(CA, "beta");
export const BETA_OUT = join(CA, "beta-site");
const VERSION = "beta-v2";
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MODE = { hybrid: "In person + online", "in-person": "In person", online: "Online" };

// Content-Security-Policy: only files from this site. JSON-LD and the JSON data blocks are not executed.
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; object-src data: blob:; frame-src data: blob:; base-uri 'none'; form-action 'none'";

/* ---------- Data: one flat list of meetings from every group.json ---------- */
export function collectMeetings(region, forks) {
  const areaName = Object.fromEntries(region.areas.map((a) => [a.slug, a.name]));
  const out = [];
  for (const { slug, cfg } of forks) {
    (cfg.meetings || []).forEach((m, i) => {
      const time24 = to24(m.time);
      if (C.isVerify(m.day) || !DAY_NAMES.includes(m.day) || !time24) return; // unconfirmed day/time: not listed
      out.push({
        id: `${slug}-${i + 1}`,
        groupSlug: slug,
        groupName: cfg.groupName,
        areaSlug: cfg.areaSlug,
        areaName: areaName[cfg.areaSlug] || cfg.area,
        city: cfg.venueLocality && !C.isVerify(cfg.venueLocality.city) ? cfg.venueLocality.city : "",
        venueLabel: cfg.venueLabel,
        day: m.day,
        time24,
        timeLabel: C.to12h(time24),
        timezone: typeof m.timezone === "string" && !C.isVerify(m.timezone) ? m.timezone : null,
        durationMinutes: Number.isInteger(m.durationMinutes) ? m.durationMinutes : null,
        attendance: m.attendance,
        modeLabel: MODE[m.attendance] || "[VERIFY]",
        format: m.format,
        href: `groups/${slug}/index.html`,
        label: `${cfg.groupName} · ${cfg.venueLabel}${m.attendance === "hybrid" ? " + online" : ""}`,
      });
    });
  }
  return out.sort((a, b) => DAY_NAMES.indexOf(a.day) - DAY_NAMES.indexOf(b.day) || a.time24.localeCompare(b.time24));
}

// Meeting Guide JSON (https://github.com/code4recovery/spec). Unconfirmed values are left out, never guessed.
export function meetingGuideFeed(meetings, forks) {
  const cfgOf = Object.fromEntries(forks.map((f) => [f.slug, f.cfg]));
  return meetings.map((m) => {
    const cfg = cfgOf[m.groupSlug];
    // "ONL" (online) only when a confirmed online link exists; otherwise people could not join anyway.
    const onlineUrl = C.isHttp(cfg.links?.onlineMeetingUrl) ? cfg.links.onlineMeetingUrl : null;
    const types = [m.format === "open" ? "O" : m.format === "closed" ? "C" : null, onlineUrl && /online|hybrid/.test(m.attendance) ? "ONL" : null].filter(Boolean);
    const row = { name: cfg.groupName, slug: m.id, day: DAY_NAMES.indexOf(m.day), time: m.time24, types, location: m.venueLabel, region: m.areaName, group: cfg.groupName };
    if (m.timezone) row.timezone = m.timezone;
    if (m.durationMinutes) { const t = new Date(Date.UTC(2000, 0, 1, +m.time24.slice(0, 2), +m.time24.slice(3) + m.durationMinutes)); row.end_time = t.toISOString().slice(11, 16); }
    if (!C.isVerify(cfg.venueAddress) && cfg.venueAddress) row.formatted_address = cfg.venueAddress;
    if (C.isHttp(cfg.links?.onlineMeetingUrl)) row.conference_url = cfg.links.onlineMeetingUrl;
    if (m.city) row.city = m.city;
    if (cfg.venueLocality && cfg.venueLocality.state && !C.isVerify(cfg.venueLocality.state)) row.state = cfg.venueLocality.state;
    if (cfg.venueLocality && cfg.venueLocality.country && !C.isVerify(cfg.venueLocality.country)) row.country = cfg.venueLocality.country;
    return row;
  });
}

export function sitemapXml(base, paths) {
  const b = base.replace(/\/?$/, "/");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((p) => `  <url><loc>${C.esc(b + p.replace(/index\.html$/, ""))}</loc></url>`).join("\n")}\n</urlset>\n`;
}

/* ---------- Page shell ---------- */
const NAV = [
  ["index.html", "Home"],
  ["meetings/index.html", "Find a meeting"],
  ["newcomers/index.html", "New? Start here"],
  ["areas/index.html", "Areas"],
  ["events/index.html", "Events"],
  ["service/index.html", "Service & flyers"],
];

function page({ path, title, description, region, body, jsonld = null, data, extraScripts = "", crumbs = [], hasHelpCard = false, robots = "noindex, nofollow" }) {
  body = headingsInOrder(body);
  const up = "../".repeat(path.split("/").length - 1); // relative prefix back to the site root
  const theme = themeColor(region);
  const navLinks = NAV.map(([href, label]) => `<li><a href="${up}${href}"${href === path ? ' aria-current="page"' : ""}>${C.esc(label)}</a></li>`).join("");
  const crumbHtml = crumbs.length
    ? `<nav class="crumbs" aria-label="Breadcrumb"><ol>${crumbs.map(([href, label], i) => `<li>${i === crumbs.length - 1 ? `<span aria-current="page">${C.esc(label)}</span>` : `<a href="${up}${href}">${C.esc(label)}</a>`}</li>`).join("")}</ol></nav>`
    : `<div class="crumbs">${C.esc(region.shortName)}</div>`;
  const helpHref = hasHelpCard ? "#help" : `${up}newcomers/index.html#help`;
  return `<!DOCTYPE html>
<html lang="en" data-sw="${up}sw.js">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${C.esc(title)}</title>
<meta name="description" content="${C.esc(description)}">
<!-- BETA: keep noindex until the service body approves launch and every [VERIFY] item is confirmed. -->
<meta name="robots" content="${robots}">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="${theme}">
<meta name="generator" content="BoulderTree build-beta.js (${VERSION})">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta property="og:title" content="${C.esc(title)}">
<meta property="og:description" content="${C.esc(description)}">
<meta property="og:type" content="website">
<link rel="manifest" href="${up}manifest.webmanifest">
<link rel="icon" href="${up}assets/icon.svg" type="image/svg+xml">
<link rel="preload" href="${up}assets/fonts/open-sans-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${up}assets/site.css">
${jsonld ? `<script type="application/ld+json">\n${C.scriptJson(jsonld)}\n</script>\n` : ""}</head>
<body>
<a class="skip" href="#main">Skip to main content</a>
<section class="helpbar" aria-label="Need help now">
  <div class="wrap">
    <a class="btn light" href="${helpHref}" data-metric="seekers:hotline_click">Need Help Now</a>
    <a class="next" id="happening-next" href="${up}meetings/index.html" data-metric="seekers:happening_next_view">Happening Next: find a meeting</a>
  </div>
</section>
<header class="site">
  <div class="wrap">
    ${crumbHtml}
    <p class="hint"><span class="beta-flag">BETA V2</span> Sample data. Details marked [VERIFY] are not confirmed yet.</p>
    <nav class="site-nav" aria-label="Main"><ul>${navLinks}</ul></nav>
  </div>
</header>
<main id="main" class="wrap">
${body}
</main>
${C.footer(region, footerExtra(region, up))}
<nav class="actionbar" aria-label="Quick actions">
  <a href="${helpHref}" data-metric="seekers:hotline_click">Need Help</a>
  <a href="${up}meetings/index.html" data-metric="seekers:happening_next_view">Meetings</a>
  <a href="${up}service/index.html">Service</a>
</nav>
<script type="application/json" id="site-data">
${C.scriptJson(data)}
</script>
${extraScripts}<script src="${up}assets/app.js"></script>
</body>
</html>
`.replace(/[ \t]+$/gm, "").replace(/<a\b[^>]*>/g, externalRel);
}

// Brand colour from region.json (brand.primaryColor), with a safe default.
export const themeColor = (region) => (/^#[0-9A-Fa-f]{6}$/.test(region.brand?.primaryColor || "") ? region.brand.primaryColor : "#00594F");

// Text from region.json may contain [VERIFY]; show it as a visible "not confirmed" badge.
const withBadges = (t) => C.esc(t).split("[VERIFY]").join(C.badge());
const G = (region) => region.guidelines || {};
const cited = (src) => (src && C.isHttp(src.url) ? `<a href="${C.esc(src.url)}">${C.esc(src.label)}</a>` : src ? C.esc(src.label) : "");

// Footer on every page: required notices come from region.json (guidelines), never from core code.
function footerExtra(region, up) {
  const g = G(region), c = region.contacts || {};
  const mail = c.webservantEmail && !C.isVerify(c.webservantEmail) ? `<a href="mailto:${C.esc(c.webservantEmail)}">email the Webservant</a>` : `Webservant email ${C.badge()}`;
  return [
    g.tradition6Disclaimer ? `<p>${withBadges(g.tradition6Disclaimer)}</p>` : "",
    `<p>This website is maintained by trusted servants of the ${C.esc(region.councilName)}, guided by group conscience. Questions, corrections or problems: ${mail}.</p>`,
    `<p><a href="${up}disclaimers/index.html">${C.esc(g.siteDisclaimersTitle && !C.isVerify(g.siteDisclaimersTitle) ? g.siteDisclaimersTitle : "Site disclaimers")}</a> · <a href="${up}privacy/index.html">Privacy &amp; anonymity</a> · <a href="${up}accessibility/index.html">Accessibility</a> · <a href="${up}contribute/index.html">Self-support</a> · <a href="${up}council/index.html">Council members</a> · <a href="${up}meetings.json">Meeting data (Meeting Guide JSON)</a></p>`,
    g.copyrightNotice ? `<p class="hint">${withBadges(g.copyrightNotice)}</p>` : "",
  ].filter(Boolean).join("\n    ");
}

// Shared cards use <h3>; on a beta page that has no <h2> section heading, move every heading up one
// level so the outline goes h1 > h2 > h3 without gaps (WCAG 1.3.1 / screen-reader navigation).
export function headingsInOrder(body) {
  const firstH2 = body.search(/<h2\b(?![^>]*id="lb-title")/), firstH3 = body.search(/<h3\b/);
  if (firstH3 < 0 || (firstH2 >= 0 && firstH2 < firstH3)) return body;
  return body.replace(/<(\/?)h([3-6])\b/g, (_, slash, n) => `<${slash}h${n - 1}`);
}

// Every link to another website opens without sharing where the visitor came from.
export function externalRel(tag) {
  if (!/\bhref="https?:\/\//i.test(tag)) return tag;
  return tag.replace(/\s+rel="[^"]*"/i, "").replace(/^<a\b/, '<a rel="noopener noreferrer"');
}

/* ---------- Events (data/events.json) ---------- */
const longDate = (iso, withYear = true) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric", ...(withYear ? { year: "numeric" } : {}) });
export const dateRange = (e) => (e.startDate === e.endDate ? longDate(e.startDate) : `${longDate(e.startDate, e.startDate.slice(0, 4) !== e.endDate.slice(0, 4))} to ${longDate(e.endDate)}`);
const known = (v) => v != null && v !== "" && !C.isVerify(v);
const place = (e) => [e.city, known(e.state) ? e.state : ""].filter(Boolean).join(", ");

// Calendar file. All-day unless the host has confirmed start/end times AND a time zone (never guessed).
export function eventIcs(e, { reminder = false } = {}) {
  const d = (iso) => iso.replace(/-/g, "");
  const next = (iso) => new Date(Date.parse(`${iso}T00:00:00Z`) + 864e5).toISOString().slice(0, 10);
  const esc = (t) => String(t).replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\n/g, "\\n");
  const src = e.sources[0];
  const stamp = `${d(src.checked)}T000000Z`;
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//BoulderTree//Regional Beta//EN", "CALSCALE:GREGORIAN", "BEGIN:VEVENT", `UID:${e.slug}${reminder ? "-book-by" : ""}@bouldertree.invalid`, `DTSTAMP:${stamp}`];
  if (reminder) {
    lines.push(`DTSTART;VALUE=DATE:${d(e.hotel.bookBy)}`, `DTEND;VALUE=DATE:${d(next(e.hotel.bookBy))}`, `SUMMARY:${esc(`Last day to book the group rate: ${e.title}`)}`, `DESCRIPTION:${esc(`${e.hotel.name}. Booking link and details: ${src.url}`)}`);
  } else {
    const timed = known(e.startTime) && known(e.endTime) && known(e.timezone);
    lines.push(timed ? `DTSTART;TZID=${e.timezone}:${d(e.startDate)}T${e.startTime.replace(":", "")}00` : `DTSTART;VALUE=DATE:${d(e.startDate)}`,
      timed ? `DTEND;TZID=${e.timezone}:${d(e.endDate)}T${e.endTime.replace(":", "")}00` : `DTEND;VALUE=DATE:${d(next(e.endDate))}`,
      `SUMMARY:${esc(e.title)}`, `LOCATION:${esc([known(e.venue) ? e.venue : "", place(e)].filter(Boolean).join(", "))}`, `DESCRIPTION:${esc(`Hosted by ${e.host} - details: ${src.url}`)}`);
  }
  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

// schema.org Event: confirmed facts only (no prices, no times, no venue unless confirmed).
export function eventJsonLd(e) {
  const address = { "@type": "PostalAddress", addressLocality: e.city };
  if (known(e.stateCode)) address.addressRegion = e.stateCode;
  if (known(e.country)) address.addressCountry = e.country;
  const timed = known(e.startTime) && known(e.endTime);
  const ld = {
    "@context": "https://schema.org", "@type": "Event", name: e.title,
    startDate: timed ? `${e.startDate}T${e.startTime}` : e.startDate, endDate: timed ? `${e.endDate}T${e.endTime}` : e.endDate,
    eventStatus: "https://schema.org/EventScheduled", eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: { "@type": "Place", name: known(e.venue) ? e.venue : place(e), address },
    organizer: { "@type": "Organization", name: e.host, ...(C.isHttp(e.hostUrl) ? { url: e.hostUrl } : {}) },
    url: e.sources[0].url,
  };
  if (known(e.summary)) ld.description = e.summary;
  return ld;
}

// A link to another website, as a big plain button that says where it goes.
const outButton = (url, label, site, cls = "btn big") => `<a class="${cls}" href="${C.esc(url)}" target="_blank">${C.esc(label)}<span class="newtab"> (opens ${C.esc(site)} in a new tab)</span></a>`;
const bizDisclaimer = (region, business) => (G(region).externalLinkDisclaimer ? `<p class="hint disclaimer">${withBadges(G(region).externalLinkDisclaimer.split("{business}").join(business))}</p>` : "");
const factRow = (label, v, badgeLabel) => `<dt>${C.esc(label)}</dt><dd>${known(v) ? C.esc(v) : `${C.badge(badgeLabel || "not posted yet")}`}</dd>`;

function eventCard(e, up, heading = "h2") {
  return `<div class="card accent event-card">
  <${heading}><a href="${up}events/${e.slug}/index.html">${C.esc(e.title)}</a></${heading}>
  <p class="when"><strong>${C.esc(dateRange(e))}</strong> · ${C.esc(place(e))}</p>
  ${known(e.hotel.bookBy) ? `<p>Group-rate hotel rooms: book by <strong>${C.esc(longDate(e.hotel.bookBy))}</strong>.</p>` : ""}
  <p><a class="btn" href="${up}events/${e.slug}/index.html">Event details${C.isHttp(e.hotel.bookingUrl) ? " and room reservation" : ""}</a></p>
</div>`;
}

function eventPageBody(e, region) {
  const h = e.hotel, reg = e.registration;
  const timesKnown = known(e.startTime) && known(e.endTime);
  const reserve = C.isHttp(h.bookingUrl)
    ? `<p>${outButton(h.bookingUrl, "Reserve your room", `${h.business}'s booking site`)}</p>
  ${bizDisclaimer(region, h.business)}`
    : `<p>Booking link: ${C.badge("not confirmed yet")} No button is shown until the host's official link is confirmed.${h.bookingPageHelp ? ` ${C.esc(h.bookingPageHelp)}` : ""}</p>`;
  return `<h1>${C.esc(e.title)}</h1>
${known(e.summary) ? `<p>${C.esc(e.summary)}</p>` : ""}
${C.isHttp(h.bookingUrl) ? `<p><a class="btn" href="#reserve">Reserve your room${known(h.bookBy) ? `: book by ${C.esc(longDate(h.bookBy, true).replace(/^\w+, /, ""))}` : ""}</a></p>` : ""}
<dl class="facts">
  <dt>When</dt><dd>${C.esc(dateRange(e))}</dd>
  <dt>Times</dt><dd>${timesKnown ? `${C.esc(C.to12h(e.startTime))} to ${C.esc(C.to12h(e.endTime))}` : `Daily times not posted yet ${C.badge("times")}`}</dd>
  <dt>City</dt><dd>${C.esc(place(e))}</dd>
  ${factRow("Venue", e.venue, "venue")}
  <dt>Hosted by</dt><dd>${C.isHttp(e.hostUrl) ? `<a href="${C.esc(e.hostUrl)}">${C.esc(e.host)}</a>` : C.esc(e.host)}</dd>
</dl>
<p><a class="btn secondary" href="event.ics" download>Add to my calendar (.ics)</a></p>
<p class="hint">${timesKnown ? "Uses the host's posted times and time zone." : "Saved as an all-day event for each day, because the host has not posted times yet."}</p>

<section class="card accent" id="reserve" aria-labelledby="reserve-h">
  <h2 id="reserve-h">Reserve your room</h2>
  <dl class="facts">
    ${factRow("Hotel", h.name, "hotel")}
    ${factRow(h.rateLabel || "Rate", h.rate, "rate")}
    <dt>Book by</dt><dd>${known(h.bookBy) ? `<strong>${C.esc(longDate(h.bookBy))}</strong> (last day for the group rate)` : C.badge("deadline")}</dd>
    ${factRow("Group code", h.code, "code")}
  </dl>
  ${reserve}
  ${known(h.bookBy) ? `<p><a class="btn secondary" href="book-by.ics" download>Add the booking deadline to my calendar</a></p>` : ""}
  ${h.bookingPageNotes?.length ? `<h3>From the hotel's booking page</h3><ul>${h.bookingPageNotes.map((n) => `<li>${C.esc(n)}</li>`).join("")}</ul>${C.isHttp(h.bookingUrl) && h.bookingPageHelp ? `<p class="hint">${C.esc(h.bookingPageHelp)}</p>` : ""}` : ""}
  ${G(region).eventsDisclaimer ? `<p class="hint">${withBadges(G(region).eventsDisclaimer)}</p>` : ""}
</section>

<section class="card" id="register" aria-labelledby="register-h">
  <h2 id="register-h">Register for the event</h2>
  ${C.isHttp(reg.url) ? `<p>${outButton(reg.url, "Register", "the host's registration page")}</p>` : `<p>The host has not posted registration yet. ${C.badge("registration link")}</p>`}
  <dl class="facts">${factRow("Prices", reg.prices, "prices")}${factRow("Register by", known(reg.deadline) ? longDate(reg.deadline) : reg.deadline, "deadline")}</dl>
</section>

<section class="card" id="access" aria-labelledby="access-h">
  <h2 id="access-h">Accessibility and special needs</h2>
  <p>${known(e.accessibility) ? C.esc(e.accessibility) : `Not posted yet ${C.badge("accessibility details")}. Ask the contact below about step-free access, seating, interpretation or other needs.`}</p>
</section>

<section class="card" id="contact" aria-labelledby="contact-h">
  <h2 id="contact-h">Questions</h2>
  <p>Contact the ${C.isHttp(e.contact.url) ? `<a href="${C.esc(e.contact.url)}">${C.esc(e.contact.role)}</a>` : C.esc(e.contact.role)}.</p>
</section>

<p class="hint">Sources: ${e.sources.map((s) => `<a href="${C.esc(s.url)}">${C.esc(s.label)}</a> (checked ${C.esc(longDate(s.checked))})`).join("; ")}. Details can change: the host's page is the official word.</p>`;
}

/* ---------- Reusable pieces ---------- */
function meetingItem(m, i, up) {
  const tags = [C.esc(m.modeLabel), m.format === "open" ? "Open meeting" : m.format === "closed" ? "Closed meeting" : "", C.esc(m.areaName)].filter(Boolean);
  return `<li class="meeting" data-i="${i}">
      <h3><a href="${up}${m.href}">${C.esc(m.groupName)}</a></h3>
      <p class="when">${C.esc(m.day)}s, ${C.esc(m.timeLabel)}${m.timezone ? "" : ` <span class="hint">(local time)</span>`}</p>
      <p>${C.esc(m.venueLabel)}${m.city ? `, ${C.esc(m.city)}` : ""}</p>
      <ul class="tags">${tags.map((t) => `<li>${t}</li>`).join("")}</ul>
      <p class="soon" aria-live="off"></p>
      <div class="actions"><a class="btn secondary" href="${up}${m.href}">Details</a> <button class="btn secondary" type="button" data-ics="${i}">Add to calendar</button></div>
    </li>`;
}

function finderForm(region, presetArea = "") {
  const opt = (v, l, sel) => `<option value="${C.esc(v)}"${sel ? " selected" : ""}>${C.esc(l)}</option>`;
  return `<form id="finder" class="card" role="search" aria-label="Filter meetings">
    <div class="filters">
      <div><label for="f-area">Area</label><select id="f-area" name="area">${opt("", "All areas")}${region.areas.map((a) => opt(a.slug, a.name, a.slug === presetArea)).join("")}</select></div>
      <div><label for="f-day">Day</label><select id="f-day" name="day">${opt("", "Any day")}${opt("today", "Today")}${DAY_NAMES.map((d) => opt(d, d)).join("")}</select></div>
      <div><label for="f-attend">How</label><select id="f-attend" name="attend">${opt("", "In person or online")}${opt("in-person", "In person")}${opt("online", "Online")}</select></div>
      <div><label for="f-format">Meeting type</label><select id="f-format" name="format">${opt("", "Any")}${opt("open", "Open (anyone welcome)")}${opt("closed", "Closed (for those who want to stop using)")}</select></div>
      <div><label for="f-q">Search</label><input type="text" id="f-q" name="q" autocomplete="off" placeholder="Group, city or venue"></div>
      <label class="opt"><input type="checkbox" name="soon" id="f-soon"> Next 24 hours only</label>
    </div>
    <p><button class="btn" type="submit">Show meetings</button> <button class="btn secondary" type="button" id="finder-reset">Clear filters</button></p>
  </form>`;
}

function meetingList(meetings, indexes, up) {
  return `<p class="results-note" id="results-note" role="status">${indexes.length} meeting${indexes.length === 1 ? "" : "s"} listed.</p>
  <ul class="meeting-list" id="meeting-list">
    ${indexes.map((i) => meetingItem(meetings[i], i, up)).join("\n    ")}
  </ul>
  <p class="empty" id="finder-empty" hidden>No meetings match these filters. Try another day or area, or call the regional hotline.</p>
  <p><button class="btn secondary" type="button" data-ics="visible">Add all shown meetings to calendar (.ics)</button></p>
  <p class="hint">Times are each venue's local time. Meeting time zones are ${C.badge("time zones")} until each group confirms them. Only meetings with a confirmed day and time are listed.</p>`;
}

/* ---------- Build ---------- */
export function buildBeta({ outDir = BETA_OUT } = {}) {
  const { feeds, errors } = loadFeeds();
  if (errors.length) return { errors };
  const { region, news, flyers } = feeds;
  const events = (feeds.events?.items || []).slice().sort((a, b) => a.startDate.localeCompare(b.startDate));
  const featured = events.filter((e) => e.featured);
  const forks = listForks();
  const meetings = collectMeetings(region, forks);
  const files = new Map(); // relative path -> string | Buffer
  const data = (extra = {}) => ({ page: "region", meetings, ...extra });
  const regionLd = regionJsonLd(region, forks);
  const all = meetings.map((_, i) => i);
  const areaCount = (slug) => meetings.filter((m) => m.areaSlug === slug).length;
  const name = region.shortName;

  // Home
  files.set("index.html", page({
    path: "index.html", region, jsonld: regionLd, data: data(), hasHelpCard: true,
    title: `${name} · Meetings, help and service`,
    description: `${region.fellowship} meetings, help, and service across the ${region.regionName}. No dues or fees. Find a meeting by area, day, or in person or online.`,
    body: `<p class="hint">Official logo: ${C.isVerify(region.brand?.logoAsset) || !region.brand?.logoAsset ? `${C.badge("approved logo file")} (only the unaltered, approved file may be used; until then no logo is shown)` : ""}</p>
<h1>${C.esc(region.councilName)}</h1>
<p>${C.esc(region.fellowship)} meetings, help, and service across the ${C.esc(region.regionName)}. Anyone who wants to stop using is welcome. There are no dues or fees.</p>
<div class="hero-actions">
  <a class="primary" href="#help" data-metric="seekers:hotline_click"><strong>Need help now</strong><span>Hotline and crisis lines</span></a>
  <a href="meetings/index.html" data-metric="seekers:happening_next_view"><strong>Find a meeting</strong><span>By area, day, in person or online</span></a>
  <a href="newcomers/index.html"><strong>First meeting?</strong><span>What to expect, family and aftercare</span></a>
</div>
${featured.map((e) => eventCard(e, "")).join("\n")}
<div class="card"><h2>Coming up next</h2><ul id="next-three" data-base="">${meetings.slice(0, 3).map((m) => `<li><span class="when">${C.esc(m.day)}, ${C.esc(m.timeLabel)}</span> · <a href="${m.href}">${C.esc(m.groupName)}</a> · ${C.esc(m.venueLabel)} · ${C.esc(m.modeLabel)}</li>`).join("") || "<li>No meetings with a confirmed time are listed yet.</li>"}</ul><p><a href="meetings/index.html">See all meetings</a></p></div>
${C.helpCard(region)}
<div class="card"><h2>Meetings by area</h2><ul class="chips">${region.areas.map((a) => `<li><a href="areas/${C.esc(a.slug)}/index.html" data-metric="seekers:area_link_click">${C.esc(a.name)}</a></li>`).join("")}</ul></div>
${C.newsList({ items: news.items.slice(0, 2) }, { heading: "Latest from the council" })}
<p><a href="service/index.html">All news, flyers and service tools</a></p>`,
  }));

  // Meeting finder
  files.set("meetings/index.html", page({
    path: "meetings/index.html", region, data: data(), crumbs: [["index.html", name], ["", "Find a meeting"]],
    title: `Find a meeting · ${name}`,
    description: `Find a ${region.fellowship} meeting in the ${region.regionName} by area, day, and in person or online. No sign-up needed.`,
    body: `<h1>Find a meeting</h1>
<p>No sign-up or account is needed. Filter by area, day, or in person or online. Meetings starting soonest are shown first.</p>
${finderForm(region)}
${meetingList(meetings, all, "../")}
<p>More meetings: ${C.isHttp(region.links.meetingFinder) ? `<a href="${C.esc(region.links.meetingFinder)}">the official meeting finder</a>` : C.badge("meeting finder link")}</p>
${G(region).onlineMeetingDisclaimer ? `<p class="hint"><strong>Online and hybrid meetings:</strong> ${withBadges(G(region).onlineMeetingDisclaimer)}</p>` : ""}`,
  }));

  // Newcomers, families, aftercare (Section A)
  files.set("newcomers/index.html", page({
    path: "newcomers/index.html", region, data: data(), hasHelpCard: true, crumbs: [["index.html", name], ["", "New? Start here"]],
    title: `New? Start here · ${name}`,
    description: `What to expect at your first ${region.fellowship} meeting, help for families, and finding meetings after treatment. No dues or fees.`,
    body: `<h1>New? Start here</h1>
<p>You are welcome here. You do not need to have anything figured out.</p>
${C.helpCard(region)}
${C.firstMeetingCard("", region).replace("<details id=\"first-meeting-details\">", "<details id=\"first-meeting-details\" open>")}
${C.aftercareFamily(region, "../meetings/index.html")}`,
  }));

  // Service (Section B)
  const starter = JSON.parse(readFileSync(join(REPO, "apps", "group-bootstrapper", "examples", "bottom-line-club-101.v2.json"), "utf8"));
  files.set("service/index.html", page({
    path: "service/index.html", region, data: data(), crumbs: [["index.html", name], ["", "Service & flyers"]],
    title: `Service, flyers and news · ${name}`,
    description: `Regional and world council news, event flyers you can open full page, download or print, and service tools for group chairs.`,
    body: `<h1>Service, flyers and news</h1>
<p>For group secretaries, chairs and anyone in service. Everything here works without an account.</p>
${C.newsList(news)}
${C.flyerGallery(flyers)}
${C.chairUpload(region)}
${C.strugglesForm(region)}
<div class="card"><h2>Upcoming events</h2><p>Conventions with their official registration and hotel links: <a href="../events/index.html">see all events</a>.</p></div>
${C.conferenceCard(region)}
${region.conference2027?.enabled && G(region).eventsDisclaimer ? `<p class="hint">${withBadges(G(region).eventsDisclaimer)}</p>` : ""}
<div class="card" id="bootstrapper">
  <h3>Make a page for your group</h3>
  <p>Each home group can have its own page. It shows the group's meeting and picks up regional news and flyers automatically. A volunteer fills in one file (<code>group.json</code>); the build checks it for names, phone numbers and commercial links, then makes the page. See the plain-language guide <code>docs/HOW-TO-MAKE-YOUR-GROUP-SITE.md</code> in the project.</p>
  <label for="cfg">group.json</label>
  <textarea id="cfg" class="code" spellcheck="false"></textarea>
  <p><button class="btn secondary" type="button" id="cfg-reset">Reset</button> <button class="btn secondary" type="button" id="cfg-dl">Download group.json</button> <button class="btn secondary" type="button" id="ld-copy">Copy JSON-LD</button></p>
  <p class="msg" id="cfg-msg" role="status"></p>
  <ul id="cfg-issues"></ul>
  <h4>Group page structured data preview</h4>
  <pre class="out" id="ld-out" tabindex="0" aria-label="Structured data preview"></pre>
</div>
${C.metricsCard()}
${C.lightboxAndPrintSheet()}`,
    extraScripts: `<script type="application/json" id="starter-config">\n${C.scriptJson(starter)}\n</script>\n<script src="../assets/preview.js" defer></script>\n`,
  }));

  // Area directory + one page per area (hub and spoke)
  files.set("areas/index.html", page({
    path: "areas/index.html", region, data: data(), crumbs: [["index.html", name], ["", "Areas"]],
    title: `Areas · ${name}`,
    description: `Meetings and local information for each area of the ${region.regionName}.`,
    body: `<h1>Areas</h1>
<p>Pick your area to see its meetings and local information.</p>
<ul class="area-grid">${region.areas.map((a) => `<li><a href="${C.esc(a.slug)}/index.html" data-metric="seekers:area_link_click">${C.esc(a.name)}<span>${areaCount(a.slug)} meeting${areaCount(a.slug) === 1 ? "" : "s"} listed</span></a></li>`).join("")}</ul>
<p class="hint">Area boundaries ${C.badge("region boundaries")}</p>`,
  }));
  for (const a of region.areas) {
    const idx = all.filter((i) => meetings[i].areaSlug === a.slug);
    const groups = forks.filter((f) => f.cfg.areaSlug === a.slug);
    const ld = { "@context": "https://schema.org", "@type": "CollectionPage", name: `${region.fellowship} meetings in ${a.name}`, about: { "@type": "AdministrativeArea", name: `${a.name} — ${region.regionName}` }, isPartOf: { "@type": "WebSite", name: region.shortName } };
    if (groups.length) ld.mainEntity = { "@type": "ItemList", itemListElement: groups.map((g, n) => ({ "@type": "ListItem", position: n + 1, name: g.cfg.groupName })) };
    files.set(`areas/${a.slug}/index.html`, page({
      path: `areas/${a.slug}/index.html`, region, jsonld: ld, data: data(), crumbs: [["index.html", name], ["areas/index.html", "Areas"], ["", a.name]],
      title: `${a.name} meetings · ${name}`,
      description: `${region.fellowship} meetings in ${a.name}: days, times, in person or online. No dues or fees. Part of the ${region.regionName}.`,
      body: `<h1>Meetings in ${C.esc(a.name)}</h1>
${idx.length ? meetingList(meetings, idx, "../../").replace('id="meeting-list"', 'id="area-meetings"').replace('id="results-note" role="status"', 'role="status"').replace('id="finder-empty" hidden', "hidden") : `<p class="empty">No group in this area has a page here yet. Use the regional meeting list ${C.isHttp(region.links.meetingFinder) ? `<a href="${C.esc(region.links.meetingFinder)}">open</a>` : C.badge("meeting finder link")} or call the regional hotline. Groups can add a page with one file; see the service page.</p>`}
<p><a class="btn secondary" href="../../meetings/index.html?area=${C.esc(a.slug)}">Filter these in the meeting finder</a></p>
<div class="card"><h2>Local information</h2><p>Area page link ${C.isHttp(a.url) ? `<a href="${C.esc(a.url)}">open</a>` : C.badge("area URL")} · Local hotline: the regional hotline serves this area ${C.badge("area hotline")}</p></div>
${C.firstMeetingCard("", region)}`,
    }));
  }

  // One page per group (spoke), reusing the group's validated JSON-LD from its fork
  for (const { slug, cfg } of forks) {
    const gm = meetings.map((m, i) => [m, i]).filter(([m]) => m.groupSlug === slug);
    const ldPath = join(REPO, "forks", slug, "group.jsonld.json");
    const ld = existsSync(ldPath) ? JSON.parse(readFileSync(ldPath, "utf8")) : null;
    const area = region.areas.find((x) => x.slug === cfg.areaSlug);
    files.set(`groups/${slug}/index.html`, page({
      path: `groups/${slug}/index.html`, region, jsonld: ld, data: data({ page: "group", slug }),
      crumbs: [["index.html", name], ["areas/index.html", "Areas"], ...(area ? [[`areas/${area.slug}/index.html`, area.name]] : []), ["", cfg.groupName]],
      title: `${cfg.groupName} at ${cfg.venueLabel} · ${name}`,
      description: `${cfg.groupName} meets ${gm.map(([m]) => `${m.day}s at ${m.timeLabel}`).join(", ") || "[schedule pending]"} at ${cfg.venueLabel}. No dues or fees. Newcomers welcome.`,
      body: `<h1>${C.esc(cfg.groupName)}</h1>
<p>${C.esc(cfg.welcomeCopy || "")}</p>
<div class="card accent">
  <h2>When and where</h2>
  <dl class="facts">
    ${gm.map(([m]) => `<dt>${C.esc(m.day)}s</dt><dd>${C.esc(m.timeLabel)} (local time) · ${C.esc(m.modeLabel)}${m.format === "open" ? " · Open meeting" : m.format === "closed" ? " · Closed meeting" : ""}</dd>`).join("\n    ")}
    <dt>Venue</dt><dd>${C.esc(cfg.venueLabel)}${cfg.venueLocality && !C.isVerify(cfg.venueLocality.city) ? `, ${C.esc(cfg.venueLocality.city)}` : ""}</dd>
    <dt>Address</dt><dd>${C.valueOrBadge(cfg.venueAddress, "address")}</dd>
    <dt>Online</dt><dd>${C.isHttp(cfg.links?.onlineMeetingUrl) ? `<a href="${C.esc(cfg.links.onlineMeetingUrl)}">Join online</a>` : C.badge("online link, shared by the group")}</dd>
    <dt>Time zone</dt><dd>${gm.some(([m]) => m.timezone) ? C.esc(gm.find(([m]) => m.timezone)[0].timezone) : C.badge("time zone")}</dd>
  </dl>
  <div class="actions">${gm.map(([m, i]) => `<button class="btn secondary" type="button" data-ics="${i}">Add ${C.esc(m.day)} meeting to calendar</button>`).join(" ")}</div>
  <p class="hint">${C.esc(cfg.seventhTraditionNote || "")}</p>
  ${gm.some(([m]) => /online|hybrid/.test(m.attendance)) && G(region).onlineMeetingDisclaimer ? `<p class="hint"><strong>Online and hybrid meetings:</strong> ${withBadges(G(region).onlineMeetingDisclaimer)}</p>` : ""}
</div>
${C.firstMeetingCard("", region)}
${C.newsList(news, { inheritedNote: "Shared from the regional site automatically." })}
<p><a href="../../service/index.html#flyers">Regional flyers</a> · <a href="../../service/index.html#struggles">Group struggles and website ideas form</a></p>`,
    }));
  }

  // Council members area: placeholder only, decision pending with the group conscience
  files.set("council/index.html", page({
    path: "council/index.html", region, data: data(), crumbs: [["index.html", name], ["", "Council members"]],
    title: `Council members · ${name}`,
    description: `Information for members of the ${region.councilName}.`,
    body: `<h1>Council members</h1>
<p class="notice">Placeholder. The council has not yet chosen how to organize its files, motions and minutes. Nothing on this page is live, and no member information is stored here.</p>
<div class="card"><h2>What happens next</h2>
<ul>
  <li>Options include a private members-only area on this site or ready-made tools. The decision belongs to the group conscience. ${C.badge("council decision")}</li>
  <li>The council's group chat stays where it is for conversation. Its invite link is shared privately, never on a public page.</li>
  <li>Council meeting schedule and next date ${C.badge("schedule")}</li>
  <li>Reports and files: an upload path into shared folders organized by meeting and service position ${C.badge("upload path")}</li>
</ul></div>
<div class="card"><h2>Service positions</h2><p>Spaces would belong to positions, named by title only, so they pass cleanly to the next trusted servant. Position list ${C.badge("position titles")}</p></div>`,
  }));

  // Site disclaimers (required wording comes from region.json guidelines)
  const g = G(region), contacts = region.contacts || {};
  const discTitle = g.siteDisclaimersTitle && !C.isVerify(g.siteDisclaimersTitle) ? g.siteDisclaimersTitle : "Site disclaimers";
  files.set("disclaimers/index.html", page({
    path: "disclaimers/index.html", region, data: data(), crumbs: [["index.html", name], ["", discTitle]],
    title: `${discTitle} · ${name}`, description: `Disclaimers for the ${region.shortName} website.`,
    body: `<h1>${C.esc(discTitle)}</h1>
${(g.siteDisclaimers || []).length ? `<ol>${g.siteDisclaimers.map((d) => `<li><p>${withBadges(d)}</p></li>`).join("")}</ol>` : `<p>${C.badge("disclaimer wording from your fellowship's website guidelines")}</p>`}
${g.tradition6Disclaimer ? `<p>${withBadges(g.tradition6Disclaimer)}</p>` : ""}
${g.eventsDisclaimer ? `<h2>Events</h2><p>${withBadges(g.eventsDisclaimer)}</p>` : ""}
${g.onlineMeetingDisclaimer ? `<h2>Online and hybrid meetings</h2><p>${withBadges(g.onlineMeetingDisclaimer)}</p>` : ""}
<h2>Approval</h2><p>Approval of this website by the service body: ${withBadges(g.serviceBodyApproval || "[VERIFY]")}</p>
${g.websiteGuidelinesSource ? `<p class="hint">Wording source: ${cited(g.websiteGuidelinesSource)}</p>` : ""}`,
  }));

  // Privacy and anonymity: describes exactly what this code does
  files.set("privacy/index.html", page({
    path: "privacy/index.html", region, data: data(), crumbs: [["index.html", name], ["", "Privacy & anonymity"]],
    title: `Privacy and anonymity · ${name}`, description: "What this website collects (nothing about you), what stays on your device, and how anonymity is protected.",
    body: `<h1>Privacy and anonymity</h1>
<h2>In short</h2>
<ul>
  <li>This website does not ask for your name, phone number or email, and has no account or sign-up.</li>
  <li>No cookies, no advertising, no analytics or tracking services, and nothing is loaded from other websites.</li>
  <li>The forms on the service page are previews: what you type stays in your browser and is not sent anywhere. Sending is ${C.badge("not switched on")}.</li>
</ul>
<h2>What stays on your own device</h2>
<ul>
  <li><strong>Monthly counts of button taps</strong> (for example "opened a flyer"), with no date, time, name or ID, so trusted servants can see which parts of the site help. They never leave your device unless you choose "Download monthly counts".</li>
  <li>If you use the conference card: your answer (booked / planning / not yet) and optional dates.</li>
  <li>A copy of the pages so the site works with no signal.</li>
</ul>
<p><button class="btn secondary" type="button" id="metrics-optout">Turn off counting on this device</button> <button class="btn secondary" type="button" id="device-clear">Delete everything this site saved on this device</button></p>
<p class="msg" id="privacy-msg" role="status"></p>
<h2>The web host</h2>
<p>The company that hosts these pages may keep standard server logs (such as IP addresses) under its own policy. Hosting provider and its policy: ${C.badge("host")}</p>
<h2>Anonymity</h2>
${g.traditionEleven ? `<blockquote><p>&ldquo;${withBadges(g.traditionEleven)}&rdquo;</p><footer>Tradition Eleven${g.traditionsSource ? `, ${cited(g.traditionsSource)}` : ""}</footer></blockquote>` : ""}
<ul>
  <li>No member names, photos or personal contact details appear on this site. Flyers are checked for names, phone numbers and emails before they can be previewed.</li>
  <li>For the media: please protect the anonymity of members at the level of all public media. Public information contact: ${C.isHttp(contacts.publicInformationContactUrl) ? `<a href="${C.esc(contacts.publicInformationContactUrl)}">contact</a>` : C.badge("public information contact")}</li>
  <li>When a callback service is switched on, a caller's number is used only to connect the call and is then deleted. ${C.badge("callback service not live")}</li>
</ul>`,
  }));

  // Accessibility statement (W3C WAI guidance: commitment, measures, limits, feedback, date)
  files.set("accessibility/index.html", page({
    path: "accessibility/index.html", region, data: data(), crumbs: [["index.html", name], ["", "Accessibility"]],
    title: `Accessibility · ${name}`, description: "How this website aims to be usable by everyone, known limits, and how to report a problem.",
    body: `<h1>Accessibility</h1>
<p>We want everyone to be able to use this website, including people using screen readers, keyboards, phones or slow connections. Our target is the Web Content Accessibility Guidelines (WCAG) 2.2, level AA.</p>
<h2>What we do</h2>
<ul>
  <li>A "Skip to main content" link, clear headings and labelled page regions.</li>
  <li>Text and buttons with strong colour contrast, a visible focus outline, and large tap targets.</li>
  <li>Pages can be read without JavaScript; the meeting list is plain text first.</li>
  <li>No moving content, no time limits, and pages that work offline after one visit.</li>
  <li>Pages are checked with automated tools (HTML validation and the axe-core accessibility checker). Last automated check: 29 November 2026.</li>
</ul>
<h2>Known limits</h2>
<ul>
  <li>Flyer images: words inside an image cannot be read by screen readers. Each flyer has a short text description; event details should also be posted as text.</li>
  <li>Automated tests cannot find every problem. A review by people who use assistive technology: ${C.badge("not yet done")}</li>
</ul>
<h2>Tell us about a problem</h2>
<p>${contacts.webservantEmail && !C.isVerify(contacts.webservantEmail) ? `<a href="mailto:${C.esc(contacts.webservantEmail)}">Email the Webservant</a>` : `Webservant email ${C.badge()}`}. Please describe the page and what happened; you do not need to give your name.</p>
<p class="hint">Statement last reviewed: ${C.badge("date")}</p>`,
  }));

  // Self-support (Seventh Tradition): this site never handles money
  files.set("contribute/index.html", page({
    path: "contribute/index.html", region, data: data(), crumbs: [["index.html", name], ["", "Self-support"]],
    title: `Self-support · ${name}`, description: "How the fellowship pays its own way. This website does not collect money.",
    body: `<h1>Self-support</h1>
${g.traditionSeven ? `<blockquote><p>&ldquo;${withBadges(g.traditionSeven)}&rdquo;</p><footer>Tradition Seven${g.traditionsSource ? `, ${cited(g.traditionsSource)}` : ""}</footer></blockquote>` : ""}
<ul>
  <li><strong>This website does not collect money</strong> and has no donate button.</li>
  <li>There are no dues or fees. Newcomers never need to put anything in the basket.</li>
  <li>Contributions come only from members, through their groups. Gifts from outside the fellowship are declined.</li>
  <li>Group and service treasurers report to their business meetings. Financial reports are not posted on this public site.</li>
</ul>
<p>How contributions move through the service structure: ${C.isHttp(region.links.seventhTradition) ? `<a href="${C.esc(region.links.seventhTradition)}">read about the Seventh Tradition</a>` : C.badge("link")} · Member contributions to world services: ${C.isHttp(region.links.contributions) ? `<a href="${C.esc(region.links.contributions)}">world services page</a>` : C.badge("link")}</p>`,
  }));

  // 404
  // Events: one page per event, plus calendar files
  files.set("events/index.html", page({
    path: "events/index.html", region, data: data(), crumbs: [["index.html", name], ["", "Events"]],
    title: `Events · ${name}`, description: `Upcoming conventions and events, with official registration and hotel links.`,
    body: `<h1>Upcoming events</h1>
<p>Each event page shows the dates, the official hotel and registration links, and what is not confirmed yet.</p>
${events.map((e) => eventCard(e, "../")).join("\n") || "<p>No upcoming events are listed yet.</p>"}`,
  }));
  for (const e of events) {
    files.set(`events/${e.slug}/index.html`, page({
      path: `events/${e.slug}/index.html`, region, data: data(), jsonld: eventJsonLd(e),
      crumbs: [["index.html", name], ["events/index.html", "Events"], ["", e.title]],
      title: `${e.title} · ${name}`,
      description: `${e.title}: ${dateRange(e)}, ${place(e)}. Dates, hotel group rate and booking deadline, registration and contact.`,
      body: eventPageBody(e, region),
    }));
    files.set(`events/${e.slug}/event.ics`, eventIcs(e));
    if (known(e.hotel.bookBy)) files.set(`events/${e.slug}/book-by.ics`, eventIcs(e, { reminder: true }));
  }

  files.set("404.html", page({
    path: "404.html", region, data: data(), title: `Page not found · ${name}`, description: "Page not found.",
    body: `<h1>Page not found</h1><p>Try the <a href="index.html">home page</a> or <a href="meetings/index.html">find a meeting</a>.</p>`,
  }));

  const htmlPaths = [...files.keys()].filter((p) => p.endsWith(".html") && p !== "404.html");

  // Feeds, offline support, robots, sitemap
  files.set("meetings.json", JSON.stringify(meetingGuideFeed(meetings, forks), null, 2) + "\n");
  files.set("manifest.webmanifest", JSON.stringify({
    name: region.shortName, short_name: region.regionName, start_url: "./index.html", scope: "./", display: "standalone",
    background_color: "#FFFFFF", theme_color: themeColor(region), description: `Meetings and help across the ${region.regionName}.`,
    icons: [{ src: "assets/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  }, null, 2) + "\n");
  const { css, js, previewJs } = assets();
  const betaCss = readFileSync(join(BETA_SRC, "assets", "beta.css"), "utf8");
  const betaJs = readFileSync(join(BETA_SRC, "assets", "beta.js"), "utf8");
  files.set("assets/site.css", `${css}\n${betaCss}`);
  files.set("assets/app.js", `${js}\n${betaJs}`);
  files.set("assets/preview.js", previewJs + "\n");
  for (const f of ["icon.svg", "fonts/open-sans-latin-400-normal.woff2", "fonts/open-sans-latin-700-normal.woff2", "fonts/OFL.txt"]) files.set(`assets/${f}`, readFileSync(join(BETA_SRC, "assets", f)));
  const precache = [...htmlPaths, "404.html", "meetings.json", "manifest.webmanifest", "assets/site.css", "assets/app.js", "assets/preview.js", "assets/icon.svg", "assets/fonts/open-sans-latin-400-normal.woff2", "assets/fonts/open-sans-latin-700-normal.woff2"];
  const cacheId = C.esc(String([...files.values()].reduce((n, v) => n + v.length, 0)));
  files.set("sw.js", readFileSync(join(BETA_SRC, "sw.template.js"), "utf8").replace("__CACHE__", `bt-${VERSION}-${cacheId}`).replace("__FILES__", JSON.stringify(precache)));
  const launchReady = C.isHttp(region.links.regionalSite);
  files.set("robots.txt", launchReady
    ? `User-agent: *\nAllow: /\nSitemap: ${region.links.regionalSite.replace(/\/?$/, "/")}sitemap.xml\n`
    : "# Beta: not for search engines until the service body approves launch.\nUser-agent: *\nDisallow: /\n");
  if (launchReady) files.set("sitemap.xml", sitemapXml(region.links.regionalSite, htmlPaths.filter((p) => !p.startsWith("council/"))));

  return { files, outDir, meetings, pages: htmlPaths.length + 1 };
}

function listFiles(dir, base = dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? listFiles(p, base) : [relative(base, p).split("\\").join("/")]; });
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  const args = process.argv.slice(2);
  const outIdx = args.indexOf("--out");
  const outDir = outIdx >= 0 ? resolve(args[outIdx + 1]) : BETA_OUT;
  const res = buildBeta({ outDir });
  if (res.errors) { for (const e of res.errors) console.error(`ERROR ${e}`); console.error("build-beta: FAIL (no output written)"); process.exit(1); }
  if (args.includes("--check")) {
    const have = listFiles(outDir).sort(), want = [...res.files.keys()].sort();
    const stale = want.filter((p) => !existsSync(join(outDir, p)) || !readFileSync(join(outDir, p)).equals(Buffer.from(res.files.get(p))));
    const extra = have.filter((p) => !res.files.has(p));
    const ok = !stale.length && !extra.length;
    console.error(ok ? "build-beta --check: beta-site is up to date" : `build-beta --check: beta-site is STALE (${[...stale, ...extra].join(", ")}). Run npm run build:beta`);
    process.exit(ok ? 0 : 1);
  }
  rmSync(outDir, { recursive: true, force: true });
  for (const [p, content] of res.files) { mkdirSync(dirname(join(outDir, p)), { recursive: true }); writeFileSync(join(outDir, p), content); }
  console.error(`build-beta: wrote ${res.files.size} files (${res.pages} pages, ${res.meetings.length} meetings) to ${relative(REPO, outDir)}`);
}
