# Regional site beta (V2): multi-page rebuild

The V1 single-page site in `../site/` is kept as it is. This beta is generated next to it into `../beta-site/` by `apps/group-bootstrapper/scripts/build-beta.js`, from the **same files volunteers already edit** (`../data/*.json` and `forks/<group>/group.json`). No new data files to maintain.

## What is new compared with V1

| Change | Why it helps |
|---|---|
| Separate pages: Home, Find a meeting, New? Start here, Areas, one page per area, one page per group, Service & flyers, Council members (placeholder), 404 | Real addresses people can share and search engines can read (hub and spoke), instead of one long page with tabs |
| Meeting finder with filters (area, day or "today", in person / online, open / closed, search, next 24 hours), soonest first, filters kept in the link | Answers "is there a meeting tonight near me?" in one screen; works without JavaScript as a plain list |
| "Add to calendar" (.ics) per meeting and for all shown meetings | One tap to remember a meeting; uses the venue's local time while the time zone is `[VERIFY]` |
| `meetings.json` in the Meeting Guide format (code4recovery spec), generated automatically | Other meeting tools can read it; nobody edits it by hand |
| Self-hosted Open Sans (SIL OFL, `assets/fonts/OFL.txt`) | Brand font with no request to any font service |
| Shared CSS/JS files and a strict Content-Security-Policy (`script-src 'self'`, no inline scripts) | Faster repeat visits, safer pages |
| Offline support (service worker caching only this site's files) and an installable web-app manifest | Help information and meetings still open with no signal |
| Site Disclaimers, Privacy & anonymity, Accessibility and Self-support (7th Tradition) pages, plus a footer with the Tradition Six disclaimer, copyright notice and Webservant contact. All wording comes from `region.json` → `guidelines` | Follows the C.A. IT Committee website requirements; see `docs/GUIDELINES-COMPLIANCE.md` for each rule, its source and what is still `[VERIFY]` |
| Headings in order and an axe-core accessibility scan (0 violations at 375 and 1280 px, 29 Nov 2026) | Aims at WCAG 2.2 AA for screen-reader and keyboard users |
| Event pages from `data/events.json` (one page per event, a featured card on the home page, "Reserve your room" and "Register" buttons only when the official link is confirmed, the booking deadline, add-to-calendar files, Event structured data with confirmed facts only) | People can see the dates and book the group rate in two taps, without hunting through flyers |
| `robots.txt` blocks search engines during beta; `sitemap.xml` is written only once `region.json` has a confirmed site URL | Nothing is indexed before the service body approves launch |

Deferred on purpose (kept simple): a full meeting-directory app such as tsml-ui (MIT) would load code from a CDN and break the no-external-requests rule unless self-hosted; council log-in area (waiting for the council's decision); server-side conference counters; condensed font face.

## Commands (for the Web Servant; volunteers use the "Rebuild pages" button instead)

```bash
cd apps/group-bootstrapper
npm ci
npm run build:beta   # write platforms/regional-site/beta-site/
npm run test:beta    # CSP, links, JSON-LD without [VERIFY], anonymity, meetings feed, offline cache list
npm run check:beta   # CI: committed beta-site matches a fresh build
```

`beta/assets/` holds the beta-only CSS, JS, icon and fonts; `beta/sw.template.js` is the offline worker. Everything else is shared with V1 (`../templates/shared/`).
