# BoulderTree

**A free, open-source scaffold for the public website of any recovery group, region or service body.** Fork it, put in your own details, and generate a regional home page and a page for each local group, with anonymity and non-commercial guardrails built in and enforced by tests.

> **Independent and fellowship-neutral.** BoulderTree is not affiliated with, endorsed by, or an official project of any fellowship or service body, and it contains no official materials, logos or literature. Nothing here speaks for anyone. **Everything in this repository is sample data.** The included example (a regional council and one local meeting) shows one way to fill it in; replace it with your own. Every unconfirmed value is the literal placeholder `[VERIFY]`.

## Why use it

- **Anonymity by design.** There are no fields for member names, personal phone numbers or personal emails; the only contact fields are a group service email and a group service URL. Validators reject personal contact details. A flyer scanner blocks phones and emails in uploads and file metadata. Metrics are monthly counts only, with no timestamps, IPs, cookies or IDs.
- **Non-commercial by design.** Validators block shops, payment and donation links, URL shorteners, affiliate and tracking parameters, and treatment-provider links. Events are marked free of charge.
- **Config-driven.** One `group.json` per local group, validated against a JSON Schema, generates a self-contained group page (no build tooling for the reader, no network requests, a strict Content-Security-Policy) with Organization and Event JSON-LD.
- **Honest by default.** Nothing goes live with an unconfirmed value: `[VERIFY]` is never written into JSON-LD, and `--strict-verify` turns every remaining placeholder into an error as a launch gate.
- **Service automations (specs, stubs and tested scripts).** Flyer archival, an anonymous "Group Struggles" form with triage, zero-surveillance counts, and an after-hours callback bridge that is a spec and mock only, with no live telephony.
- **Guardrails are tested in CI**, along with stale generated pages and any real-looking emails or phone numbers in the repo.

## Principles

The guardrails are modelled on the Twelve Traditions, which many fellowships share, and are written so they are easy to read and adjust:

- **Anonymity.** No live rosters, member names, personal contact details or private records. The code has no place to put them.
- **Self-support, no outside enterprise.** No ads, sponsorships, affiliate or payment links, and no treatment-provider endorsements.
- **Attraction, not promotion; no outside controversy.** Plain, neutral language.
- **No scores, ranks or labels about people.**

If your group is not Traditions-based, review `apps/group-bootstrapper/scripts/validate-group-config.js`, `platforms/regional-site/templates/shared/anon-scan.js` and the wording in `platforms/regional-site/templates/shared/components.mjs`, and keep the anonymity and non-commercial behaviours.

## Start here

1. **Fork or copy this repository** and read [`docs/FORKING.md`](docs/FORKING.md) for the step-by-step configuration.
2. See [`docs/EXAMPLE-FORKS.md`](docs/EXAMPLE-FORKS.md) for the fork patterns (another fellowship, a region, or a single group).
3. Read [`CONTRIBUTING.md`](CONTRIBUTING.md) before proposing changes.

## Layout

```
apps/group-bootstrapper/     schema, validators, generators, fixtures and tests (npm project)
platforms/regional-site/     the regional site: data feeds, templates, build scripts, flyer and metrics tools,
                             callback-bridge stub. Ships with a sample region.
forks/                       generated local-group pages (do not hand-edit; CI checks them)
docs/                        forking guide, example forks, HOW-TO-MAKE-YOUR-GROUP-SITE.md (no-code guide),
                             HANDOVER.md (one-page stewardship handover for trusted servants)
.github/workflows/           CI
LICENSE, LICENSE-docs        MIT for code; CC-BY-4.0 for prose
```

## No command line?

Edit the data on github.com and press **Actions → Rebuild pages → Run workflow** on your branch. See [`docs/HOW-TO-MAKE-YOUR-GROUP-SITE.md`](docs/HOW-TO-MAKE-YOUR-GROUP-SITE.md) and [`docs/HANDOVER.md`](docs/HANDOVER.md).

## Run it

Requires Node.js 20 or newer.

```bash
cd apps/group-bootstrapper
npm ci
npm run test:all     # validate configs, harness, generator, generated-page freshness, automations, hygiene
npm run build        # every forks/*/group.json -> group pages, then site/ and the multi-page beta-site/
```

## The included sample

The sample region (a "Southwest Region" council with eight areas) and the sample local meeting (`examples/bottom-line-club-101.*`, `forks/bottom-line-club-101/`) exist only to demonstrate the structure and to drive the tests. They are examples, not endorsements or official listings. Replace them with your own details, or delete them and update the `build:forks` script and the fixtures. See `docs/FORKING.md`.

## Status

Prototype. Nothing here is live: no endpoint, hotline number, address or event has been confirmed.

## Licensing

Code, schemas, templates and generated pages: MIT (`LICENSE`). Prose: CC-BY-4.0 (`LICENSE-docs`). Names and logos of any fellowship or service body are not licensed here and are not included.
