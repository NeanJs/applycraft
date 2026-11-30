# Data Model Map

The source of truth is `prisma/schema.prisma`; this summary is not a replacement for the schema or migration history.

## Models

| Model | Purpose and relationships |
| --- | --- |
| `User` | Local user row with unique Clerk ID and email. Owns resumes, generations, tracker applications, and anonymous-generation records that were associated with a user. |
| `Resume` | Stores original and optimized resume JSON, job context, ATS fields, cover letter, changes, confidence, and timestamps. Optionally associated with a `User`; has generations and tracker references. |
| `Generation` | A typed AI generation with optional user/resume relations, input/result JSON, job/company metadata, and creation time. |
| `AnonUsage` | IP-keyed anonymous usage counter and reset time. |
| `AnonGeneration` | Stores anonymous tool activity and AI cache entries, with session key, tool type, JSON input/result, optional user, and timestamp. This table currently mixes cache/activity semantics. |
| `JobApplication` | User-owned opportunity record, status, job details, notes, applied date, optional follow-up and interview timestamps, and optional resume-version relation. |

## Relationships and ownership

- `User` -> many `Resume`, `Generation`, `JobApplication`, and `AnonGeneration`.
- `Resume` -> optional `User`, many `Generation`, and many `JobApplication` references.
- `Generation` -> optional `User` and optional `Resume`.
- `JobApplication` -> required `User`, optional `Resume`.
- The tracker status enum is `SAVED`, `APPLIED`, `INTERVIEW`, `OFFER`, or `REJECTED`.
- `followUpAt` and `interviewAt` are nullable user-managed timestamps stored in UTC; a reminder date does not trigger email or push delivery.
- Private API reads/writes should be filtered by the synchronized local `User.id`, not by client-supplied user IDs.

## Data integrity and retention

- Resume inputs, job descriptions, and generated outputs may contain sensitive personal data. Avoid logging these payloads and define retention/export/deletion behavior before expanding storage.
- The AI cache stores generated results in `AnonGeneration`; 24-hour lookup expiry does not remove old rows. No purge job was found.
- `AnonGeneration` carries unrelated cache, tool, and analytics event semantics. Keep changes compatible until a data migration/retention plan exists.
- Deleting a resume removes its associated generations in an explicit transaction. Tracker rows can optionally refer to that resume; review referential behavior before changing deletion rules.
- Resume references are checked for ownership by tracker handlers. Preserve those checks in future linking and import flows.

## Migration caution

`npx prisma validate` succeeds against the current schema, but it does not validate migration safety or connect to a database. The checked-in migration history includes table-drop/recreate steps for resume records and several similarly named job-type/anonymous-usage migrations. Review their complete ordering, data effects, and target database migration status before applying anything. No migration was executed as part of this audit.

