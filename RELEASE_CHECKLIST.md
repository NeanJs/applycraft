# Release Checklist

Use this checklist for a release candidate. A passing local build is not sufficient evidence for data safety, deployment configuration, or product availability.

## Repository and change safety

- [ ] Confirm intended branch, worktree status, staged/unstaged changes, and untracked files.
- [ ] Preserve the existing in-progress theme changes and inspect the complete diff before committing.
- [ ] Confirm no secrets, `.env` files, generated output, or unrelated files are staged.
- [ ] Check for conflict markers and accidental file deletions.

## Automated validation

- [ ] `npm ci`
- [ ] `npx prisma generate`
- [ ] `npm run check:types`
- [ ] `npm run check:lint`
- [ ] `npm run check:ai`
- [ ] `npm run test:resume-export`
- [ ] `npm run test:tracker-validation`
- [ ] `npm run check:full` (includes the checks above and a production build)
- [ ] `npx prisma validate`
- [ ] Add/execute focused integration and browser tests for changed behavior; current suites do not provide full route, authentication, or cross-user coverage.

## Data and security

- [ ] Review each changed private API for authentication and user-scoped access.
- [ ] Review uploaded-file size/type handling and abuse limits.
- [ ] Confirm AI prompt integrity rules and test evidence-based output.
- [ ] Review PII logging, event payload bounds, cache retention, and deletion behavior.
- [ ] Inspect migration SQL and migration status against the intended database without applying a migration until explicitly approved.
- [ ] Never use production credentials for local tests; never run production migrations as routine CI.

## Deployment

- [ ] Verify required environment variable **names and presence** in the deployment environment without printing values.
- [ ] Confirm Clerk, database, Anthropic, and (if PDF export is enabled) Browserless/signing configuration.
- [ ] Confirm CI uses read-only repository permissions and performs no deployment, merge, or push.
- [ ] Review Vercel preview logs for the actual failure cause; do not change environment variables speculatively.
- [ ] Verify preview behavior in light/dark themes and at mobile/desktop widths.
- [ ] Check accessibility basics, loading/error/empty states, and authenticated/anonymous user journeys.
- [ ] Obtain explicit approval before production migration, deployment, merge, or push.

## Product truth

- [ ] Do not advertise billing, subscriptions, or paid entitlements as available until a complete provider-backed flow is implemented and tested.
- [ ] Do not present heuristic ATS analysis as guaranteed hiring outcomes.
- [ ] Keep roadmap/feature claims aligned with routes and real workflows.

