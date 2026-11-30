# ApplyCraft Implementation Status

This document records capabilities verified in the repository. A route or dependency is not treated as proof that a complete product workflow exists.

## Current platform

- Next.js 16 App Router, React 19, TypeScript (strict mode), npm.
- PostgreSQL through Prisma and Clerk for identity.
- Anthropic-backed resume workflows with server-side parsing and validation.
- Vercel-oriented deployment and a read-only GitHub Actions quality workflow.
- Existing user workflows: resume tailoring, ATS analysis, summaries, bullet improvement, cover letters, resume history/export, and job application tracking.

## Verified capabilities

| Area | Status | Evidence / limitation |
| --- | --- | --- |
| Identity and protected workspace | Implemented | Clerk route protection, user synchronization, and protected page/API ownership checks exist. API routes are not protected by the middleware and must enforce their own authorization. |
| Resume intake and generation | Implemented | PDF upload/parsing, tailoring modes, and generation history are present. PDF text extraction and AI output validation have explicit limits. |
| AI quality controls | Partial | Structural checks, source-backed requirement evidence, deterministic ATS heuristics, request caching, and focused unit tests exist. These controls do not establish semantic truth for every generated claim. |
| Resume export | Implemented with external dependency | Authenticated PDF export uses a short-lived signed print token and Browserless; text export is local. |
| Job tracker | Implemented | Authenticated per-user CRUD, supported statuses, resume linking, generation import, and user-entered follow-up/interview timestamps are present. |
| Analytics | Partial | An internal analytics page and event collection exist. Event payload validation and retention need review. |
| Payments and plans | Not implemented | Stripe packages are installed, but no checkout, webhook, subscription, entitlement, or billing workflow was found. No Dodo integration was found. |
| Career profile / provenance | Not implemented | No separate verified profile, claim-source review, or accept/edit/reject workflow was found. |
| Career intelligence | Partial / not independently validated | Existing ATS analysis provides heuristic scores and requirement evidence; it is not a validated labor-market or interview-intelligence system. |
| End-to-end assurance | Missing | Current automated tests are focused unit tests; authenticated browser, route integration, accessibility, and cross-user isolation suites were not found. |

## Work completed in this implementation pass

- Phase 0 repository audit and six supporting architecture, route, data, AI, and release documents.
- Phase 1 now has a protected-workspace shell, collapsible desktop sidebar, responsive mobile navigation, account/theme controls, breadcrumbs, an in-app reminder center backed by explicit user-entered tracker dates, and a reusable page header used on dashboard, tracker, and analytics pages. Global search is not represented as available because no search service exists. No email, push, or background notification delivery is implemented.
- Phase 2 adds user-scoped application metrics, status-filtered tracker links, overdue/upcoming follow-up lists, and scheduled interview lists. The dashboard also preserves recent generation activity and saved resumes, and now uses the shared light/dark theme tokens.
- Phase 3 adds a protected Resume Studio overview/library that reuses the saved resume records and existing tool routes. The dashboard links to the library and shows the five most recently updated resumes.
- README framework and tracker feature claims now match the inspected application.
- `npm run check:full` passed before the reminder and interview scheduling changes. Rerun after this phase's code changes. The additive reminder migration is authored but has not been applied; Prisma schema and migration validation remain to be run.

## Incomplete requirements and blockers

- Global search is deferred because no search service or supported search surface exists. Reminder display is in-app only; email, push, scheduled delivery, and notification preferences do not exist.
- Profile completion needs a verified Career Profile model, which is not implemented; plan/usage needs entitlement and billing infrastructure, which is not implemented.
- Resume Studio V1's editor, autosave, meaningful version history, resume generator, and contextual AI suggestion review remain unimplemented.
- Career Profile, Application Studio workflows, CRM expansion, Career Intelligence, Professional Studio, billing, and end-to-end cross-studio tests remain unimplemented.
- Historical Prisma migration risks still require review before any migration is applied. No migration or database operation was performed.

## Current phase

Phases 1–3 are in progress. Core shell/navigation, real resume/generation/application metrics, and a Resume Studio overview are implemented; unresolved sections remain hidden rather than being represented with mock data.

Next: verify the additive reminder migration against the previous Prisma schema and run the complete checks without applying the migration; then design the Career Profile and Resume Studio document/version model using existing `Resume` data without rewriting or losing saved records.

## Current worktree note

The worktree includes pre-existing, uncommitted cool-neutral theme adjustments in `app/globals.css`, the navbar, and several surfaces. They were preserved and integrated with the dashboard theme-token updates; nothing was committed, pushed, deployed, or migrated.

## Phased implementation plan

1. **Foundation and navigation:** in progress; shell, sidebar, topbar, breadcrumbs, responsive navigation, reminder center, page headers, and feature registry are implemented. Global search is not supported by current services.
2. **Workspace dashboard:** in progress; resume, generation, application, follow-up, and upcoming interview data are real and user-scoped. Profile completion and plan/usage sections depend on future data models/services.
3. **Resume Studio:** in progress; overview and library reuse existing user-owned resumes and tools. The editor, versioning, autosave, and generator require an additive document-model design.
4. **Verified Career Profile:** design user-confirmed profile facts and provenance before adding persistence or generation inputs.
5. **Application Studio:** connect resume versions, job context, and cover letters through existing services.
6. **Opportunity CRM:** in progress; current tracker now supports user-entered follow-up and interview timestamps. Validate the additive schema migration and expand CRM behavior only with explicit data-integrity checks.
7. **Career Intelligence:** improve explainability and evidence-linked recommendations; do not present heuristic estimates as guaranteed outcomes.
8. **Professional Studio:** only implement portfolio/project/proposal experiences when there is a real, user-controlled data source.
9. **Usage and billing foundations:** establish server-side entitlement boundaries and test mode only. Keep live billing disabled until provider, plans, pricing, and launch approval are supplied.
10. **Release readiness:** add integration and browser coverage, review retention and security boundaries, validate migration history, and run the complete CI suite.

Each phase should preserve existing user data and working behavior, add tests for introduced behavior, and avoid production migrations or deployment without explicit approval.

