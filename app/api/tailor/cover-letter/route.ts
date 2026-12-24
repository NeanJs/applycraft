import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/app/lib/prisma";
import { runTailorEngine } from "@/app/lib/ai/tailor-engine";
import { removeNullChars } from "@/app/helpers/removeNullChars";
import { TAILOR_MODES } from "@/app/lib/ai/prompts/modes/modes";
import { syncUser } from "@/app/lib/sync-user";
import {
  getCachedTailorResult,
  setCachedTailorResult,
} from "@/app/lib/ai/cache";
import { buildRequestHash } from "@/app/lib/ai/request-hash";
import { withInFlight } from "@/app/lib/ai/inflight";
import { logAIRequestMetric } from "@/app/lib/analytics/server-track";
import {
  MAX_JOB_DESCRIPTION_CHARS,
  MAX_RESUME_CHARS,
  AIOutputValidationError,
} from "@/app/lib/ai/quality";
import { ParseClaudeResponseError } from "@/app/lib/ai/parser";
import {
  normalizeCoverLetterPreferences,
  type CoverLetterPreferences,
} from "@/app/lib/ai/cover-letter-options";
import { shouldUseCoverLetterCache } from "@/app/lib/ai/resume-tailor-operations";
import {
  consumeReservedCredits,
  InsufficientCreditsError,
  refundReservedCredits,
  reserveCredits,
  type CreditReservation,
} from "@/app/lib/billing/credits";

const PROMPT_VERSION = "v7-shared-generator-preferences";

type CoverLetterResultData = {
  coverLetter?: string;
  job?: unknown;
} & Record<string, unknown>;

export async function POST(req: Request) {
  const startedAt = performance.now();
  let llmMs = 0;
  let creditReservation: CreditReservation | null = null;
  let creditUserId: string | null = null;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json(
      { error: "invalid_request_json", message: "Request body must be valid JSON." },
      { status: 400 },
    );
  }
  if (!body || typeof body !== "object") {
    return Response.json(
      { error: "invalid_request_body", message: "Request body must be a JSON object." },
      { status: 400 },
    );
  }
  const payload = body as Record<string, unknown>;
  const rawResume = typeof payload.resume === "string" ? payload.resume : "";
  const rawJobDescription =
    typeof payload.jobDescription === "string" ? payload.jobDescription : "";
  const resumeId =
    typeof payload.resumeId === "string" ? payload.resumeId : null;
  const regenerate = payload.regenerate === true;
  if (
    payload.regenerate !== undefined &&
    typeof payload.regenerate !== "boolean"
  ) {
    return Response.json(
      { error: "invalid_request_body", message: "Invalid regeneration option." },
      { status: 400 },
    );
  }

  const normalizedPreferences = normalizeCoverLetterPreferences(
    payload.coverLetterPreferences,
  );
  if (!normalizedPreferences.ok) {
    return Response.json(
      {
        error: normalizedPreferences.error,
        message:
          normalizedPreferences.error === "additional_context_too_long"
            ? "Additional context must be 2,000 characters or fewer."
            : "Cover letter preferences are invalid.",
      },
      {
        status:
          normalizedPreferences.error === "additional_context_too_long"
            ? 413
            : 400,
      },
    );
  }
  const coverLetterPreferences: CoverLetterPreferences =
    normalizedPreferences.preferences;
  const clientIdempotencyKey =
    req.headers.get("x-applycraft-idempotency-key")?.trim() || null;
  if (regenerate && !clientIdempotencyKey) {
    return Response.json(
      {
        error: "idempotency_key_required",
        message: "A request key is required to regenerate a cover letter.",
      },
      { status: 400 },
    );
  }
  if (clientIdempotencyKey && clientIdempotencyKey.length > 200) {
    return Response.json(
      {
        error: "invalid_idempotency_key",
        message: "The request key is too long.",
      },
      { status: 400 },
    );
  }

  const cleanedResume = (removeNullChars(rawResume) as string).trim();
  const cleanedJobDescription = (removeNullChars(rawJobDescription) as string).trim();

  if (!cleanedResume || !cleanedJobDescription) {
    return Response.json(
      { error: "Resume and job description are required." },
      { status: 400 },
    );
  }

  if (
    cleanedResume.length > MAX_RESUME_CHARS ||
    cleanedJobDescription.length > MAX_JOB_DESCRIPTION_CHARS
  ) {
    return Response.json(
      {
        error: "input_too_long",
        message: `Resume must be at most ${MAX_RESUME_CHARS.toLocaleString()} characters and job description at most ${MAX_JOB_DESCRIPTION_CHARS.toLocaleString()} characters.`,
      },
      { status: 413 },
    );
  }

  const requestHash = buildRequestHash({
    mode: TAILOR_MODES.COVER_LETTER_ONLY,
    resume: cleanedResume,
    jobDescription: cleanedJobDescription,
    includeCoverLetter: true,
    promptVersion: PROMPT_VERSION,
    generationOptions: {
      ...coverLetterPreferences,
      ...(regenerate && clientIdempotencyKey
        ? { regenerationKey: clientIdempotencyKey }
        : {}),
    },
  });

  const cachedResult = await getCachedTailorResult({
    mode: TAILOR_MODES.COVER_LETTER_ONLY,
    includeCoverLetter: true,
    hash: requestHash,
  });
  const cached = shouldUseCoverLetterCache(cachedResult, regenerate)
    ? cachedResult
    : null;

  const { userId } = await auth();
  const dbUser = userId ? await syncUser() : null;
  if (dbUser && !cached) {
    const idempotencyKey =
      clientIdempotencyKey ?? `cover-letter:${requestHash}`;
    creditUserId = dbUser.id;
    try {
      creditReservation = await reserveCredits(
        dbUser.id,
        "coverLetterGeneration",
        idempotencyKey,
      );
    } catch (error) {
      if (error instanceof InsufficientCreditsError) {
        return Response.json(
          {
            error: "insufficient_credits",
            message: "Not enough AI credits remain in this allowance period.",
            available: error.available,
            required: error.required,
            resetAt: error.resetAt.toISOString(),
          },
          { status: 402 },
        );
      }
      throw error;
    }
  }

  let result: {
    mode: typeof TAILOR_MODES.COVER_LETTER_ONLY;
    data: CoverLetterResultData;
    usage: {
      inputTokens: number;
      outputTokens: number;
      cacheReadTokens: number;
      cacheCreationTokens: number;
    } | null;
  };
  try {
    result = cached
      ? {
          mode: TAILOR_MODES.COVER_LETTER_ONLY,
          data: cached as CoverLetterResultData,
          usage: null,
        }
      : await withInFlight(`cover-letter:${requestHash}`, async () => {
          const maybeCached = await getCachedTailorResult({
            mode: TAILOR_MODES.COVER_LETTER_ONLY,
            includeCoverLetter: true,
            hash: requestHash,
          });

          if (maybeCached) {
            return {
              mode: TAILOR_MODES.COVER_LETTER_ONLY,
              data: maybeCached as CoverLetterResultData,
              usage: null,
            };
          }

          const llmStart = performance.now();
          const generated = await runTailorEngine({
            resume: cleanedResume,
            jobDescription: cleanedJobDescription,
            mode: TAILOR_MODES.COVER_LETTER_ONLY,
            includeCoverLetter: true,
            generationPreferences: coverLetterPreferences,
          });
          llmMs = performance.now() - llmStart;

          await setCachedTailorResult({
            mode: TAILOR_MODES.COVER_LETTER_ONLY,
            includeCoverLetter: true,
            hash: requestHash,
            result: removeNullChars(generated.data) as Record<string, unknown>,
            promptVersion: PROMPT_VERSION,
          });

          return {
            mode: TAILOR_MODES.COVER_LETTER_ONLY,
            data: generated.data as CoverLetterResultData,
            usage: generated.usage,
          };
        });
  } catch (error) {
    if (creditReservation && creditUserId) {
      await refundReservedCredits(creditUserId, creditReservation.id).catch(
        (refundError) => {
          console.error("Failed to refund reserved AI credits:", refundError);
        },
      );
    }
    if (
      error instanceof AIOutputValidationError ||
      error instanceof ParseClaudeResponseError
    ) {
      console.error("Cover letter output rejected:", error);
      return Response.json(
        {
          error: "invalid_model_response",
          message: "Generated content did not pass validation. Please retry.",
        },
        { status: 502 },
      );
    }
    throw error;
  }

  const coverLetter = typeof result.data?.coverLetter === "string"
    ? result.data.coverLetter
    : "";

  const totalMs = performance.now() - startedAt;

  if (dbUser && resumeId) {
    try {
      await prisma.resume.updateMany({
        where: {
          id: resumeId,
          userId: dbUser.id,
        },
        data: {
          coverLetter,
        },
      });
    } catch (error) {
      if (creditReservation && creditUserId) {
        await refundReservedCredits(creditUserId, creditReservation.id).catch(
          (refundError) => {
            console.error("Failed to refund reserved AI credits:", refundError);
          },
        );
      }
      throw error;
    }
  }

  if (creditReservation && creditUserId) {
    await consumeReservedCredits(creditUserId, creditReservation.id);
  }

  logAIRequestMetric({
    sessionKey: requestHash,
    route: "cover-letter",
    mode: TAILOR_MODES.COVER_LETTER_ONLY,
    cacheHit: !!cached,
    totalMs,
    llmMs,
    promptVersion: PROMPT_VERSION,
    userId: undefined,
    inputTokens: result.usage?.inputTokens,
    outputTokens: result.usage?.outputTokens,
    cacheReadTokens: result.usage?.cacheReadTokens,
    cacheCreationTokens: result.usage?.cacheCreationTokens,
  });

  return Response.json({
    coverLetter,
    cacheHit: !!cached,
    job: result.data?.job ?? null,
    perf: {
      totalMs,
      llmMs,
    },
  });
}
