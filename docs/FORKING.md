# How a group forks and configures BoulderTree

*Prose: CC-BY-4.0.*

BoulderTree is a scaffold. You keep your own copy, replace the sample details with yours, and publish the generated static pages anywhere that serves HTML. Keep your copy free of member information at all times.

## 1. Get your copy

Fork the repository on GitHub (or download it and start a new one). Keep the original as an `upstream` remote if you want improvements; merge changes through a pull request in your copy and rerun the tests.

## 2. Describe your region or service body

Edit `platforms/regional-site/data/region.json` (validated by `data/schema/region.schema.json`):

- `fellowship`, `regionName`, `councilName`, `shortName`: your names, as you would print them.
- `hotline`: only an official group or service-body line, never a personal number.
- `links`: your regional site, meeting finder, and so on. Use `[VERIFY]` until confirmed.
- `areas`: the areas you want as hubs. Each area links to its group pages.
- `conference2027`: set `"enabled": false` if you have no such event (the block is still required by the schema, so keep its fields as `[VERIFY]`). The page then omits the conference card.

Edit `news.json` and `flyers.json` (same folder) with real, approved items when you have them. Flyer entries carry an `eventEndDate`; past events are archived automatically.

## 3. Add each local group

1. Copy `apps/group-bootstrapper/examples/bottom-line-club-101.v2.json` to a new file for your group and edit it. The only contact fields are `groupServiceEmail` and `groupServiceUrl`. There is no field for a person's name, number or email, by design.
2. Validate it:
   ```bash
   cd apps/group-bootstrapper && npm ci
   node scripts/validate-group-config.js path/to/your-group.json        # warnings allowed
   node scripts/validate-group-config.js path/to/your-group.json --strict-verify   # launch gate: no [VERIFY] left
   ```
3. Generate the page and the regional hub:
   ```bash
   node scripts/bootstrap-group.js path/to/your-group.json   # writes forks/<slug>/
   node scripts/build-region.js                              # writes platforms/regional-site/site/index.html
   ```
   Or simply put each group's file at `forks/<slug>/group.json` and run `npm run build`: it finds every group file, makes each page, then rebuilds the regional page and the beta site.
4. Remove the sample group (`examples/bottom-line-club-101*`, `forks/bottom-line-club-101/`) when you no longer want it, and adjust the fixtures and tests that reference it.

## 4. Adapt the guardrails (only to make them fit, never to loosen anonymity)

The validators and the flyer scanner encode Traditions-style rules: no personal contact details, no commercial or treatment-provider links, no names in public fields. If your fellowship words these differently, edit the messages and the denylists in:

- `apps/group-bootstrapper/scripts/validate-group-config.js` (names, phones, emails, denied domains, `[VERIFY]` handling)
- `platforms/regional-site/templates/shared/anon-scan.js` and `group-preview.js` (browser-side scans)
- `platforms/regional-site/templates/shared/components.mjs` (page wording)

Known sample-specific bits to review: the place-name word list in the name-pattern checks, the Southwest areas in `region.json`, and the sample "Tradition" references in the generated text. Keep every test that checks a bad fixture fails.

## 5. Publish

The output is plain static HTML, CSS and JavaScript with no external requests. Before launch: run `npm run test:all`, run `--strict-verify` on every group, remove the `noindex` meta tag only after your service body approves, and confirm with your group that its public details are correct.

## 6. What not to add

Names or photos of members, rosters, meeting notes, clinical or admissions material, treatment-provider promotion, commercial links, official logos or literature you lack permission to publish. See `EXAMPLE-FORKS.md` for fork patterns.
