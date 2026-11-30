# Route Inventory

This is a repository-level inventory of route files. It does not imply a route has been independently exercised in a deployed environment.

Added `/resume-studio` as a protected overview/library using existing user-owned resume records and tool routes; no placeholder routes were added. Protected routes share `WorkspaceShell`, and `/tracker?status=INTERVIEW` plus `/tracker?status=OFFER` are supported filtered views used by dashboard metrics. Dashboard reminder links use `/tracker?applicationId=<id>` to open the corresponding user-owned application.

## Pages

| Route | Implementation | Access / notes |
| --- | --- | --- |
| `/` | Marketing home | Public. |
| `/resume-tailor` | Resume tailoring tool | Public tool route. |
| `/ats-resume-checker` | ATS analysis tool | Public tool route. |
| `/resume-bullet-improver` | Bullet improvement tool | Public tool route. |
| `/resume-summary-generator` | Summary generator | Public tool route. |
| `/cover-letter-generator` | Cover-letter tool | Public tool route. |
| `/job-tracker` | Tracker marketing/tool page | Public route; signed-in tracker workspace is `/tracker`. |
| `/sign-in/[[...sign-in]]` | Clerk sign-in | Public. |
| `/sign-up/[[...sign-up]]` | Clerk sign-up | Public. |
| `/dashboard` | Workspace dashboard | Protected by Clerk. |
| `/resume-studio` | Resume Studio overview and saved-resume library | Protected; reuses existing resume and tool data. The editor, generator, autosave, and version history are not yet implemented. |
| `/tracker` | Job tracker workspace | Protected by Clerk. |
| `/analytics` | Internal analytics page | Protected; additional internal allowlist logic applies. |
| `/resume/[id]` | Saved resume details | Protected; loader must scope the record to the authenticated user. |
| `/resume/[id]/print` | PDF print view | Public route pattern with a short-lived signed `printToken` check. |

The Clerk matcher in `proxy.ts` also explicitly permits `/resume/(.*)/print` and the public tool routes. Confirm the page list and matcher together when adding or moving routes.

## API route handlers

| Method / path | Purpose | Authorization / validation notes |
| --- | --- | --- |
| `POST /api/auth/sync-user` | Synchronize Clerk identity into local user record | Clerk-backed. |
| `POST /api/parse-resume` | Parse multipart PDF from `file` field | Public; 10 MB and PDF MIME checks; extracted text length is capped. |
| `POST /api/tailor` | Main AI resume/ATS modes | Authenticated saves or anonymous path with IP-based limit; request lengths and AI output are validated. |
| `POST /api/tailor/cover-letter` | Cover-letter generation | Public/auth-aware generation path and cache; no use of the shared anonymous limiter was found. |
| `GET /api/resume` | List a user's resume generations | Requires Clerk identity. |
| `POST /api/resume/delete` | Delete an owned resume and related generations | Requires Clerk identity; transaction and ownership check. |
| `POST /api/export-pdf` | Render an owned resume through Browserless | Requires Clerk identity and resume ownership; depends on signing and Browserless configuration. |
| `GET /api/tracker` | List applications | Requires Clerk identity; user-scoped. |
| `POST /api/tracker` | Create application | Requires Clerk identity; validates fields and owned resume references. |
| `PATCH /api/tracker` | Update application | Requires Clerk identity; user-scoped and validates changed fields. |
| `DELETE /api/tracker` | Delete application | Requires Clerk identity; user-scoped. |
| `GET /api/notifications` | List due follow-ups and upcoming interviews for the workspace notification center | Requires Clerk identity and an existing local user; queries are scoped to that user. It returns in-app reminders only and does not send notifications. |
| `POST /api/tracker/link` | Link a generation/resume to an application | Requires Clerk identity; checks resume/application ownership. |
| `GET /api/tracker/import` | Import eligible generation data for tracker use | Requires Clerk identity. |
| `POST /api/track-event` | Record an analytics event | Auth is optional; event name is bounded, but arbitrary properties lack a clear schema/size limit. |
| `POST /api/generation/clear-activity` | Clear activity | Requires Clerk identity. |

`app/api/tailor/route-old.ts` is a source file but is not an App Router route handler because it is not a `route.ts` file. Treat it as legacy code; do not assume it is active.

## Security review rule for new routes

Since `proxy.ts` bypasses API requests, every new private API handler must authenticate, synchronize the user when needed, validate input, and scope every database operation to that user's local ID. Add route-level tests for ownership boundaries when changing these handlers.

