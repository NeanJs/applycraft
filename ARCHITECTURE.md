# ApplyCraft Architecture

## Runtime and structure

ApplyCraft is a Next.js 16.2.6 App Router application using React 19 and strict TypeScript. `app/` contains route groups, page components, API route handlers, reusable UI, AI services, and domain helpers. `proxy.ts` applies Clerk protection to non-public pages; the protected route group provides the signed-in workspace. API handlers are deliberately outside that page gate and must perform their own authorization where required.

The package manager is npm, with `package-lock.json` and `npm ci` in CI. The application is deployed through Vercel conventions; there is no checked-in `vercel.json`. GitHub Actions runs on PRs and pushes to `main`, grants `contents: read`, generates Prisma Client, then runs `npm run check:full`.

## Main request/data flows

### Identity and persistence

Clerk authenticates users. `syncUser` maps a Clerk identity to the local `User` row. Prisma accesses PostgreSQL using `DATABASE_URL` and `DIRECT_URL`. Authenticated API handlers scope reads and writes to the synchronized local user ID; resume ownership checks are also used when linking resumes to tracker applications.

### Resume and AI generation

Tool pages collect resume/job inputs and call App Router handlers. `/api/parse-resume` accepts a PDF multipart upload and extracts text server-side. The tailoring API validates request sizes, enforces an anonymous usage limit for its main endpoint, calls the shared engine, parses and validates the response, and stores signed-in generations. Prompt definitions are under `app/lib/ai/prompts/`; output checks and deterministic scoring are in `app/lib/ai/quality.ts`.

The Anthropic client is centralized in `app/lib/ai/claude.ts`. Cache lookups expire after 24 hours, while the cache rows themselves are stored in `AnonGeneration` and no cleanup/purge job was found. In-flight request deduplication is process-local.

### Export

Text export formats a resume in the browser. Authenticated PDF export verifies resume ownership, issues a short-lived signed token, and asks Browserless to render the print route. The print page validates the token and loads the resume. Browserless and print-token configuration are required at runtime for this workflow.

### Job tracker and analytics

Tracker handlers use Clerk identity, synchronize the user, and scope application records by local user ID. Resume references are checked against ownership. Job applications support user-entered follow-up and interview timestamps, stored as UTC instants and shown in the viewer's local time. The dashboard lists overdue/upcoming follow-ups and interviews; the protected workspace notification center reads the same user-owned dates from `GET /api/notifications`. These are in-app reminders only; no email, push, or background notification delivery exists. Analytics includes an internal page and a client event endpoint; the event endpoint accepts caller-supplied JSON properties and stores events in `AnonGeneration`.

## Existing boundaries

- `app/(marketing)/` contains public landing and tool pages.
- `app/(protected)/` contains dashboard, tracker, analytics, and signed-in resume pages.
- `/resume-studio` is the protected overview/library for existing saved resumes and tools; it does not yet introduce a second resume engine or a new document model.
- `app/api/` contains request handlers for resume intake, AI workflows, exports, tracker, user sync, and analytics.
- `app/lib/ai/` contains provider access, prompts, response parsing, quality checks, caching, and deduplication.
- `app/lib/tracker/` contains tracker input validation and resume ownership helpers.
- `app/lib/navigation.ts` is the shared source for public tool-menu and protected workspace navigation entries.
- `app/components/workspace/WorkspaceShell.tsx` provides the protected workspace layout, topbar, breadcrumbs, and collapsible-sidebar state. `PageHeader.tsx` is used by the dashboard, tracker, and analytics pages.
- `prisma/schema.prisma` is the canonical Prisma model definition.

## Critical dependencies and configuration

- Next.js, React, TypeScript, npm.
- Clerk for identity; Prisma and PostgreSQL for application persistence.
- Anthropic SDK for the current AI engine.
- Browserless for the authenticated PDF rendering service.
- Vercel Analytics and Speed Insights are dependencies; their exact runtime use should be checked before changing telemetry.
- Stripe, Supabase, OpenAI, Puppeteer, and Chromium packages are present, but no active application imports for Stripe or Supabase were found in the app source during this audit. Their presence does not establish a working payment or Supabase workflow.

Environment variable **names**, not values: `DATABASE_URL`, `DIRECT_URL`, `ANTHROPIC_API_KEY`, `PRINT_TOKEN_SECRET`, `BASE_URL`, and `BROWSERLESS_TOKEN` are directly referenced by Prisma or application code. Clerk's publishable/secret keys are required by the Clerk integration. Analytics allowlist variables are optional/configuration-dependent. There is no checked-in `.env.example`; confirm actual deployment settings in the provider dashboard without copying secrets into source or logs.

## Reliability and security notes

- `proxy.ts` does not gate API routes. Authorization must remain explicit in each private handler.
- The main tailoring endpoint rate-limits anonymous callers; the separate cover-letter endpoint does not visibly use that limiter.
- The PDF parsing endpoint is public and applies a 10 MB limit and MIME check, but no application-level request rate limit was found.
- Analytics event properties are caller-controlled JSON and currently have no clear schema/size bound.
- Cache lookup age is not a data-retention policy: generated cache results have no observed cleanup process.
- PDF print tokens are bearer credentials with a two-minute lifetime and are bound to a resume ID, not an authenticated user. Keep them out of logs and referrers.
- Export code assumes required Browserless and signing configuration is present; deployment configuration should be verified before enabling that workflow.
- AI output checks improve structure and evidence consistency but cannot prove all free-form generated claims are factual.
- Global search is not exposed because no search service exists. Reminder and interview surfaces use explicit dates entered by the user; they do not infer dates or send external notifications.
- Prisma validation checks the schema shape, not whether migration history is safe or synchronized with a production database. Several historical migrations recreate/drop resume tables; inspect the full migration history and live migration status before any application of migrations.
- No production migration, database write, deployment, or secret-value inspection was performed for this assessment.

