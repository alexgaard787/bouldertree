# HANDOVER: trusted servant stewardship (one page)

*Prose: CC-BY-4.0. Fellowship-neutral template. Contributors: BoulderTree contributors (first draft prepared with AI assistance, checked against this repository).*

Fill in the bracketed fields in your own copy. Anything your group conscience has not confirmed stays `[VERIFY - Manual Lookup Needed]`.

## 1. Roles (titles only: never names, phone numbers or personal emails)

| Role | Does | Rotates |
|---|---|---|
| Web Servant | Reviews and approves changes, runs "Rebuild pages", watches the checks | [term length] `[VERIFY - Manual Lookup Needed]` |
| Alternate Web Servant | Second admin; approves the Web Servant's changes; trains the successor | same term, staggered |
| Content Contact | Collects meeting and event changes from groups and areas | per group conscience |

Contact: one role-based service alias only (for example `web@[your-domain]`) `[VERIFY - Manual Lookup Needed]`.

## 2. Group-owned accounts (nothing in a personal account)

- Domain registrar, hosting, the GitHub organization or repository, and the email alias are all owned by the **group**, with logins kept in **one shared group vault** `[VERIFY - Manual Lookup Needed: which vault]`.
- **Two-person rule:** at least two current servants hold admin on every account. Never one; never a former servant.
- No paid ads, sponsors, affiliate links or outside endorsements (self-support, non-affiliation).
- **Recommended:** turn on branch protection for `main` (Settings → Branches): require a pull request, one approval from the other admin, and the "Validate group configs and guardrails" check. `[VERIFY - Manual Lookup Needed: done?]`
- Licence: code is MIT (`LICENSE`), prose is CC-BY-4.0 (`LICENSE-docs`). Council approval of this choice for your fork: `[VERIFY - Manual Lookup Needed]`.

## 3. Editing content without code

The regional details live in `platforms/regional-site/data/` (each file is checked against a schema in `data/schema/`):

- `news.json`: announcements
- `flyers.json`: event flyers. Each has an `eventEndDate`. A daily check fails when a flyer's event has ended; the fix is to run `npm run archive:flyers` (or ask the Web Servant), which moves it to "Past events".
- `events.json`: upcoming conventions (dates, hotel group rate, booking deadline, official booking and registration links). Copy facts word for word from the host's page and list it in `sources`; leave anything unconfirmed as `[VERIFY]`, and the button stays hidden until its link is real.
- `region.json`: region and area names, the official hotline, links, the conference card

Each local group with its own page has one file: `forks/<group>/group.json` (made from a copy of `apps/group-bootstrapper/examples/bottom-line-club-101.v2.json`). See `docs/HOW-TO-MAKE-YOUR-GROUP-SITE.md`.

The "Rebuild pages" button appears under Actions only after `.github/workflows/rebuild-pages.yml` is on the default branch (main). Until then the Web Servant runs `npm run build` instead.

Steps on github.com: open the file → pencil icon → change only the text between quotes → "Propose changes" (this makes a branch) → open **Actions → Rebuild pages → Run workflow** on that branch → when it is green, open a pull request → the other admin approves and merges. The checks (schemas, anonymity scan, links, structured data, hygiene) must pass. If a check fails, do not override it; ask the alternate.

Meeting lists: link your fellowship's official meeting finder in `region.json` (`links.meetingFinder`) instead of retyping every meeting `[VERIFY - Manual Lookup Needed]`. The site lists only meetings of groups that have a `group.json`, and it writes `meetings.json` (Meeting Guide format) automatically. Nobody edits that file by hand.

Before publishing, check `docs/GUIDELINES-COMPLIANCE.md` (which rules apply, and what is still waiting for council).

Never post: last names, photos of members, personal phone numbers or emails, addresses of private homes.

## 4. Rotation checklist (outgoing → incoming)

- [ ] Group conscience confirms the incoming servant (recorded in the minutes, not on the site)
- [ ] Incoming added to the vault and every account; 2FA set up on their own device
- [ ] One walkthrough: edit `news.json`, run "Rebuild pages", approve a change, read a failed check
- [ ] Outgoing removed from the vault and every account; passwords and logins changed within 3 business days (your fellowship's finance guidance may set this; for C.A. see `docs/GUIDELINES-COMPLIANCE.md`)
- [ ] Section 1 of this file updated (titles and terms only)

## 5. Annual renewals (put them in the group calendar, 30 days ahead)

| Item | Renews | Paid by |
|---|---|---|
| Domain | [date] `[VERIFY - Manual Lookup Needed]` | group treasury |
| Hosting | [date / free tier] `[VERIFY - Manual Lookup Needed]` | group treasury |
| Email alias | [date] `[VERIFY - Manual Lookup Needed]` | group treasury |

- [ ] Yearly: confirm both admins are still active; review vault access; open the site on a phone.

*Keep it simple: if a change needs a developer, it probably isn't needed.*
