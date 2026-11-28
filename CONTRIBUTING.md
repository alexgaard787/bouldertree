# Contributing

Thank you for helping. BoulderTree is a public, fellowship-neutral scaffold for recovery-group websites, and it is volunteer work, so a few rules protect the people it serves.

## Do not commit

- Names of members, or any identifying personal details: phone numbers, emails, photos, social handles. Use a **group service** email or URL instead.
- Live rosters, attendance, meeting notes or private records.
- Commercial links or endorsements: shops, payment or donation links, shorteners, affiliate or tracking parameters, treatment, rehab or detox providers.
- Official logos, literature or other material you do not have permission to publish.
- Anything that scores, ranks or labels people.
- Clinical, admissions or patient-related material, and content from unrelated projects. The core scaffold stays non-clinical and non-commercial.
- Real hotline numbers, endpoints, credentials or keys. Unconfirmed values stay `[VERIFY]`.

## Before you open a pull request

```bash
cd apps/group-bootstrapper
npm ci && npm run test:all
```

CI runs the same checks. If you change a template, feed or config, run `npm run build` and commit the regenerated pages in `forks/` and `platforms/regional-site/site/`.

Commits may use a no-reply address. Pull requests are reviewed against the principles in `README.md`.

## Licensing

By contributing you agree that code is MIT (`LICENSE`) and prose is CC-BY-4.0 (`LICENSE-docs`).
