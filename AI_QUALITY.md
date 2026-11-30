# AI Quality and Integrity

## Current generation path

- The server-side Anthropic client is in `app/lib/ai/claude.ts`.
- Shared generation orchestration is in `app/lib/ai/tailor-engine.ts`.
- System and mode-specific prompts are under `app/lib/ai/prompts/`.
- The parser handles Claude response structure in `app/lib/ai/parser.ts`.
- `app/lib/ai/quality.ts` checks structured results, normalizes selected numeric outputs, ties job requirements to the job description, and only accepts supporting evidence found in the supplied resume.
- `app/lib/ai/cache.ts` and `app/lib/ai/inflight.ts` implement request caching and in-process deduplication.
- The main endpoint enforces 20,000 resume and 12,000 job-description character limits. The PDF parser separately caps upload size at 10 MB.

## Existing safeguards

- Resume/job input validation before generation.
- Structured parsing and output validation.
- ATS match analysis uses deterministic heuristics rather than trusting a model-provided final score.
- Requirement evidence is checked against source text; unsupported evidence is discarded.
- Duplicate requirements and out-of-scope job requirements are filtered.
- Focused fixtures cover evidence classification and score weighting.
- Prompts contain factuality and resume-integrity instructions; preserve them when editing prompts.

## Known gaps

- Structural/evidence checks cannot validate every free-form claim in summaries, bullets, projects, or cover letters. They are not a guarantee against hallucination.
- There is no reviewed human evaluation dataset or continuous semantic regression evaluation.
- There is no per-section user accept/edit/reject workflow.
- Cache entries have 24-hour lookup eligibility but no observed physical expiration/purge.
- Cache/deduplication behavior is not a substitute for rate limits; the separate cover-letter handler does not visibly call the anonymous limiter.
- AI provider latency, transient errors, and application-level retry behavior need explicit monitoring and testing.

## Safe change requirements

1. Keep all existing candidate-integrity instructions in system and mode prompts.
2. Never create candidate facts, dates, skills, credentials, or outcomes not present in the supplied source.
3. Preserve source evidence and explainable scoring semantics.
4. Add focused fixtures for any changed quality behavior.
5. Do not log full resumes, job descriptions, provider credentials, or generated personal data.
6. Treat scores as estimates and communicate their basis and limitations.

