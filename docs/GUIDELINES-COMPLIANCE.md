# Guidelines & nonprofit best-practice compliance (Southwest Region beta, V1 of this checklist)

*Prose: CC-BY-4.0. Prepared with AI assistance on 29 November 2026 from the sources listed below, then checked against this repository. It is a working checklist for trusted servants, not legal advice and not a World Service decision.*

**How to read this page**
- **Met**: the repository does this today, and the "Where" column says where.
- **Partial**: some of it is done; the rest is listed.
- **[VERIFY] council**: needs a decision, a file or a fact from the Regional Council (or WSO). Nothing is guessed: until it is confirmed the site shows a yellow `[VERIFY]` badge.
- C.A.-specific wording lives in `platforms/regional-site/data/region.json` (`guidelines`, `contacts`, `links`). The shared code stays fellowship-neutral.
- The IT Committee requirements are written for **Area and District** websites. The Region applies them here as the nearest guidance. Whether they apply to a Region site as written is itself `[VERIFY] council`.

## Sources

| # | Source | URL |
|---|---|---|
| S1 | C.A. WSC IT Committee Workbook (2026 WSC approved): Website Guidelines, Things to Avoid, Requirements for Area/District Websites, Privacy, AI guidance | https://ca.org/wp-content/uploads/2026/11/2027-WSC-IT-Committee-Workbook-2026-WSC-Approved.pdf |
| S2 | C.A. World Service Manual, 2026 edition (2025 WSC approved): Twelve Traditions, Statement of Policy, Regions | https://ca.org/wp-content/uploads/2026/11/2026-World-Service-Manual-2025-WSC-Approved.pdf |
| S3 | C.A. Brand Guidelines (2025) and branding page | https://ca.org/wp-content/uploads/2015/07/2025-C.A.-BrandGuidelines.pdf · https://ca.org/branding/ |
| S4 | C.A. WSC Finance Committee Guidelines (2024 WSC approved) | https://ca.org/wp-content/uploads/2026/08/2026-WSC-Finance-Committee-Guidelines-2024-WSC-Approved.pdf |
| S5 | C.A. 7th Tradition and funds pages | https://ca.org/literature/the-7th-tradition/ · https://ca.org/funds/ |
| S6 | C.A. official meeting finder | https://ca.org/meetings/ |
| S7 | W3C Web Content Accessibility Guidelines 2.2 | https://www.w3.org/TR/WCAG22/ |
| S8 | W3C WAI: Developing an accessibility statement | https://www.w3.org/WAI/planning/statements/ |
| S9 | Digital.gov plain-language guide | https://digital.gov/guides/plain-language/ |

Not found: a C.A. or reliable nonprofit source for conflict-of-interest or records-retention policy (the National Council of Nonprofits pages tried returned "not found"). Those rows stay `[VERIFY] council`.

## A. C.A. website requirements (S1, "Requirements for C.A. Area / District Websites")

| Requirement | Where in the repo | Status |
|---|---|---|
| 1. Service committee approves the site; an elected officer tells CAWSO | `region.json` `guidelines.serviceBodyApproval`; shown on the disclaimers page | **[VERIFY] council**: approval vote and who contacts CAWSO |
| 2. Link that emails the current Webservant directly (name may be hidden) | Footer of every page: "Questions, corrections or problems: email the Webservant". Uses `region.json` `contacts.webservantEmail`; the repo hygiene check allows that one role address | **[VERIFY] council**: a role-based alias (for example a `webservant@` address on a fellowship-owned domain). Until then the footer shows a badge |
| 3. Current contact information for the service body | `region.json` `contacts.serviceBodyContactUrl` | **[VERIFY] council** |
| 4. Official C.A. logo, unaltered, on the home page, with the ® visible (file from WSO on request) | Home page logo slot says no logo is shown until the approved file is supplied. No AI-made or redrawn logo is used (S3) | **[VERIFY] council**: request the logo file from WSO, then add it unaltered |
| 5. "<name> Site Disclaimers" link at the bottom of the home page, to a page with disclaimers a, b, c | Footer link "Southwest Region Site Disclaimers" (every page, including home) → `disclaimers/index.html`. a and c are word for word; b is adapted ("the Southwest Region or the Areas within" instead of "<your local area> Area or the Districts within"). A build test checks the wording | **Met**, with **[VERIFY] council** on the wording of b |
| 6. Copyright notice on pages that quote C.A. literature; name the piece quoted | Footer of every page carries the notice from S1. Quotes (Traditions Three, Seven, Eleven) name the source and link it | **Partial**: the year is `[VERIFY]` (S1 shows "<year>") |
| 7. Newsletters and personal stories approved by the service body and the Regional Trustee | No stories are posted. Every beta page says it is sample data | **Met** for now; add an approval step before any story is posted, **[VERIFY] council** |
| 8. Tradition Six disclaimer next to any map or payment link | No map or payment links. The same disclaimer (`region.json` `guidelines.externalLinkDisclaimer`, business name filled in) sits directly under the hotel booking button on event pages; a build test checks it | **Met** |
| Privacy policy; disclose cookies or device storage with an opt-out | `privacy/index.html`: nothing is collected or sent; lists what is saved on the device (`bt.*` keys, offline copy). Buttons turn counting off and delete everything saved | **Met** (host server logs: **[VERIFY] council**, see D) |
| Online/hybrid meeting disclaimer | `region.json` `guidelines.onlineMeetingDisclaimer`, shown on the meetings page and on online/hybrid group pages | **Met** |
| Event venue disclaimer | `region.json` `guidelines.eventsDisclaimer`, shown under the conference card | **Met** |

## B. "Things to avoid" (S1)

| Rule | How the repo meets it | Status |
|---|---|---|
| No links to non-C.A. websites (commercial, government, nonprofit, treatment, other 12-step, members' pages, non-C.A. events) | The beta links to ca.org, to C.A. Area and convention sites (ca-scta.org, caws2027.org) and to one hotel group-rate booking page (Marriott) for the 2027 Southwest Regional Convention, which the host Area's own site links. The booking link carries the requirement-8 disclaimer right below it, plus the event disclaimer. Crisis numbers (911/988) are plain text, not links | **Partial**: the hotel booking link is not one of the two listed exceptions (maps, payment gateways); keep it, with the disclaimer, only if council agrees **[VERIFY] council**. Plain-text crisis numbers: **[VERIFY] council** |
| Only literature currently approved by the WSC; no copyright violations | Only short quotes of the Traditions from the World Service Manual (S2), each linked to its source. Nothing from "Hope, Faith & Courage", "Hope, Faith & Courage II" or "A Quiet Peace" | **Met** |
| No outside issues (religion, politics, drug policy) | No such content | **Met**, keep reviewing news items |
| No advertising, even if the host requires it | GitHub Pages shows no ads. Convention hotels are named only as C.A. business (allowed). Event pages quote only booking terms (rate, deadline, cancellation, age rule), not hotel marketing | **Met** |
| Nothing that breaks anyone's anonymity | Schemas reject emails and phone numbers in config. The flyer anonymity scan flags what looks like a full name or contact details. Group pages show first names or titles only | **Met** |
| No material that brings C.A. into public controversy | No such content | **Met** |
| Chat rooms must not be used | The site has no chat or comments | **Met** for the website. Note for council: the website rule says nothing about servants' own messaging groups |
| No non-conference-approved audio or video | None | **Met** |
| Proper name of a location needs the Tradition Six disclaimer | The Tradition Six disclaimer is in the footer of every page (group pages name meeting venues) | **Met** |
| Meetings from other Areas show their Area | Every meeting shows its Area name | **Met** |

## C. World Service Manual and brand (S2, S3)

| Guideline | Where | Status |
|---|---|---|
| Tradition Three wording for "the only requirement" | `region.json` `firstMeetingRequirement`, quoted word for word with a source link | **Met** |
| Tradition Seven: self-supporting, no outside contributions | `contribute/index.html`: the site collects no money, no dues, no donate button; points to ca.org 7th Tradition and funds (S5) | **Met** |
| Media / public information needs the service body's approval | Privacy page: members contacted by press are pointed to the Public Information contact | **[VERIFY] council**: PI contact |
| Use "C.A." and the ® mark with the name; exact logos only; brand colour #00594F; Open Sans | Brand colour and Open Sans (self-hosted) are used. The text uses "C.A.", not "CA" | **Partial**: ® beside the name is not applied, **[VERIFY] council** on how strictly to apply it on a regional site |
| Region should not keep bank accounts or a corporate structure, nor sponsor social events (S2) | The site handles no money | **Met** for the site. **Conflict to raise**: Option B in "Comparison V1" (a Google Nonprofits account) needs a registered charity, which goes against this suggestion. **[VERIFY] council** |

## D. Accounts, rotation and money (S1, S4)

| Guideline | Where | Status |
|---|---|---|
| Domain and online assets belong to the fellowship; avoid one person's ownership or financial control | `docs/HANDOVER.md` section 2 (group-owned accounts, two-person rule) | **Partial**: the repository and Pages site are today under one member's personal GitHub account. Move to a fellowship-owned organisation with at least two admins, **[VERIFY] council** |
| At least two members, including the Webservant, know the access details | HANDOVER section 2 (two-person rule, shared vault) | **[VERIFY] council**: which vault, who |
| A board member monitors the site | HANDOVER section 1 (Alternate approves changes) | **[VERIFY] council**: name a role |
| Keep the site easy for a non-expert to maintain | Edits are text in JSON files; one "Rebuild pages" button; checks explain failures | **Met** |
| Passwords and logins changed within 3 business days of a rotation (S4) | HANDOVER section 4 rotation checklist | **Met** (documented) |
| Treasurer's reports and bank statements are not posted publicly; names of members, phones, emails or finances only with prior written approval (S1, S4) | None are posted; the contribute page says reports go to the service body | **Met** |
| AI tools: fine for writing and admin help, not a substitute for recovery support; no AI-made logos (S1, S3) | This repo was drafted with AI help and every change is reviewed by people before merging. No AI artwork of C.A. marks | **Met**; human review of every change stays required |

## E. Nonprofit and public-website good practice

| Practice | Source | Where | Status |
|---|---|---|---|
| Accessibility to WCAG 2.2 level AA | S7 | Automated axe-core scan of all 20 beta pages at 375 px and 1280 px width: 0 violations (29 Nov 2026). Heading order, focusable scroll areas, contrast, labels, landmarks | **Met** (automated). A human review with a screen reader: **[VERIFY] council** |
| Public accessibility statement | S8 | `accessibility/index.html`: target, measures, known limits, how to report a problem | **Met**; the "last reviewed" date is set when a person reviews it |
| Privacy: no tracking, no third-party requests | S1 privacy section | Strict Content Security Policy (`script-src 'self'`), self-hosted fonts, no analytics, no cookies. Build tests reject any outside script, style or font | **Met** |
| Plain language | S9 | Short sentences, everyday words, "Need help now" first | **Met** (keep checking new text) |
| Transparency about who runs the site | — | Footer: "maintained by trusted servants of the Southwest Regional Council, guided by group conscience" | **Met** |
| Non-affiliation statement | S1, S2 | Tradition Six disclaimer in every footer; disclaimer c | **Met** |
| Copyright and trademark notice | S1 | Footer of every page | **Partial** (year `[VERIFY]`) |
| Open licence for code and prose | — | MIT (`LICENSE`), CC-BY-4.0 (`LICENSE-docs`) | **[VERIFY] council** approval |
| Conflict-of-interest policy | none found | — | **[VERIFY] council** |
| Records retention (minutes, flyers, past events) | none found | Past flyers are archived by `npm run archive:flyers` | **[VERIFY] council**: how long to keep what |

## Open items for the Regional Council (short list)

1. Approve the website (S1 req. 1) and choose who contacts CAWSO.
2. A role-based Webservant email alias, and a service-body contact.
3. Request the official logo file from WSO.
4. Confirm the adapted wording of disclaimer b, and the copyright year.
5. Name the Public Information contact for press questions.
6. Move the repository and site to a fellowship-owned account with two admins.
7. Decide on plain-text crisis numbers (911/988), and confirm the hotel booking link on the convention page (with its disclaimer) is acceptable.
8. Raise the Option B / registered-charity conflict with the World Service Manual's Region guidance.
9. How to apply ® beside the name on a regional site.
10. A person to do the accessibility review; confirm the host's server-log practice for the privacy page.
11. Conflict-of-interest and records-retention practice.
12. Approve the code/prose licences.
