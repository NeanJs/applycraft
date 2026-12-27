"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ResponseData } from "@/app/types/types";
import ResumeResults from "@/app/components/dashboard/ResumeResults";
import Link from "next/link";
import { parseResumeFile } from "@/app/lib/parseResume";
import toast from "react-hot-toast";
import { handleError } from "@/app/lib/errorHandler";
import { useUser } from "@clerk/nextjs";
import { track } from "@vercel/analytics/react";
import { TAILOR_MODES } from "@/app/lib/ai/prompts/modes/modes";
import {
  COVER_LETTER_EMPHASES,
  COVER_LETTER_LENGTHS,
  COVER_LETTER_TONES,
  DEFAULT_COVER_LETTER_PREFERENCES,
  MAX_COVER_LETTER_CONTEXT_CHARS,
  type CoverLetterPreferences,
} from "@/app/lib/ai/cover-letter-options";
import GenerationPreferenceControls from "@/app/components/tools/GenerationPreferenceControls";
import {
  DEFAULT_RESUME_TAILOR_PREFERENCES,
  MAX_GENERATION_CONTEXT_CHARS,
  RESUME_TAILOR_PREFERENCES,
  type ResumeTailorPreferences,
} from "@/app/lib/ai/generator-preferences";
import {
  DEFAULT_TAILOR_OPERATIONS,
  generateCoverLetterPreservingResult,
  getTailorOperationCostSummary,
  TAILOR_OPERATION_CREDIT_COSTS,
} from "@/app/lib/ai/resume-tailor-operations";
import CoverLetter from "@/app/components/tools/CoverLetter";
import JobDescriptionInput from "@/app/components/tools/JobDescriptionInput";
import ResumeInput from "@/app/components/tools/ResumeInput";
import LoadingProgress from "@/app/components/tools/LoadingProgress";
import ToolForm from "@/app/components/tools/ToolForm";
import GenerateButton from "@/app/components/tools/GenerateButton";
import ToolPageShell, { Tip } from "@/app/components/tools/ToolPageShell";
import ResultPanel from "@/app/components/tools/ResultPanel";
import QuickStartSamples from "@/app/components/tools/QuickStartSamples";
import {
  SAMPLE_JOB_DESCRIPTION_TEXT,
  SAMPLE_RESUME_TEXT,
} from "@/app/constant/toolSamples";

type StepStatus = "done" | "active" | "pending";

type TailorApiResponse = Partial<ResponseData> & {
  error?: string;
  message?: string;
  coverLetterPending?: boolean;
  resumeId?: string | null;
};

type CreditBalance = {
  available: number;
  allowance: number;
  used: number;
  reserved: number;
  resetAt: string;
};

async function parseJsonResponse<T = Record<string, unknown>>(response: Response): Promise<T> {
  const raw = await response.text();
  if (!raw) return {} as T;

  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new Error("Invalid JSON response from server.");
  }
}

// ── Loading progress ──────────────────────────────────────────────────────

// LOADING_STEPS for LoadingProgress
const LOADING_STEPS = [
  {
    label: "Reviewing job requirements",
    detail:
      "Key responsibilities and qualifications in the posting are identified.",
  },
  {
    label: "Checking resume evidence",
    detail:
      "Relevant details are compared with the experience and skills in your resume.",
  },
  {
    label: "Drafting your tailored resume",
    detail:
      "A role-focused version is prepared while keeping your supplied facts as the source.",
  },
];

// ── Input panel ───────────────────────────────────────────────────────────

// ── Page ──────────────────────────────────────────────────────────────────

export default function TailorPage() {
  const [resume, setResume] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [result, setResult] = useState<ResponseData>();
  const [standaloneCoverLetter, setStandaloneCoverLetter] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [showSignupCTA, setShowSignupCTA] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [coverLetterLoading, setCoverLetterLoading] = useState(false);
  const [includeResume, setIncludeResume] = useState<boolean>(
    DEFAULT_TAILOR_OPERATIONS.resume,
  );
  const [includeCoverLetter, setIncludeCoverLetter] = useState<boolean>(
    DEFAULT_TAILOR_OPERATIONS.coverLetter,
  );
  const [coverLetterPreferences, setCoverLetterPreferences] =
    useState<CoverLetterPreferences>(DEFAULT_COVER_LETTER_PREFERENCES);
  const [resumePreferences, setResumePreferences] =
    useState<ResumeTailorPreferences>(DEFAULT_RESUME_TAILOR_PREFERENCES);
  const [creditBalanceState, setCreditBalanceState] = useState<{
    clerkUserId: string;
    balance: CreditBalance;
  } | null>(null);
  const [creditBalanceErrorUserId, setCreditBalanceErrorUserId] = useState<
    string | null
  >(null);
  const [creditBalanceRefreshingUserId, setCreditBalanceRefreshingUserId] =
    useState<string | null>(null);
  const generationInProgress = useRef(false);
  const coverLetterRequestInProgress = useRef(false);
  const inputRevision = useRef(0);
  // Anon Usage CTA
  const [dismissedCTA, setDismissedCTA] = useState(false);

  const showStickyCTA = !!result && result.promptSignup && !dismissedCTA;

  const hasResume = resume.trim().length > 0;
  const hasJD = jobDescription.trim().length > 0;
  const hasAnyInput = hasResume || hasJD;
  const { isLoaded, isSignedIn, user } = useUser();
  const clerkUserId = user?.id ?? null;
  const creditBalance =
    creditBalanceState?.clerkUserId === clerkUserId
      ? creditBalanceState.balance
      : null;
  const creditBalanceError = creditBalanceErrorUserId === clerkUserId;
  const creditBalanceLoading =
    !!isSignedIn &&
    (creditBalanceRefreshingUserId === clerkUserId ||
      (!creditBalance && !creditBalanceError));
  const hasSelectedOperation = includeResume || includeCoverLetter;
  const operationCost = getTailorOperationCostSummary(
    { resume: includeResume, coverLetter: includeCoverLetter },
    isSignedIn ? creditBalance?.available ?? null : null,
  );
  const canGenerate =
    !loading &&
    !coverLetterLoading &&
    !uploadingPdf &&
    hasResume &&
    hasJD &&
    hasSelectedOperation &&
    isLoaded &&
    (!isSignedIn ||
      (!!creditBalance && !creditBalanceLoading && operationCost.canAfford));

  const loadCreditBalance = useCallback(async () => {
      const response = await fetch("/api/billing/credits", {
        cache: "no-store",
      });
      const data = await parseJsonResponse<CreditBalance & { error?: string }>(
        response,
      );
      if (!response.ok || typeof data.available !== "number") {
        throw new Error("Credit balance could not be loaded.");
      }
      return data;
  }, []);

  const refreshCreditBalance = useCallback(async () => {
    if (!isSignedIn || !clerkUserId) return;
    const requestUserId = clerkUserId;
    setCreditBalanceRefreshingUserId(requestUserId);
    try {
      const balance = await loadCreditBalance();
      setCreditBalanceState({ clerkUserId: requestUserId, balance });
      setCreditBalanceErrorUserId((current) =>
        current === requestUserId ? null : current,
      );
    } catch {
      setCreditBalanceErrorUserId(requestUserId);
    } finally {
      setCreditBalanceRefreshingUserId((current) =>
        current === requestUserId ? null : current,
      );
    }
  }, [clerkUserId, isSignedIn, loadCreditBalance]);

  useEffect(() => {
    if (!isLoaded || !isSignedIn || !clerkUserId) return;
    let active = true;
    void loadCreditBalance()
      .then((balance) => {
        if (!active) return;
        setCreditBalanceState({ clerkUserId, balance });
        setCreditBalanceErrorUserId((current) =>
          current === clerkUserId ? null : current,
        );
      })
      .catch(() => {
        if (active) setCreditBalanceErrorUserId(clerkUserId);
      });
    return () => {
      active = false;
    };
  }, [clerkUserId, isLoaded, isSignedIn, loadCreditBalance]);

  function clearResultsForInputChange() {
    inputRevision.current += 1;
    setResult(undefined);
    setStandaloneCoverLetter("");
    setShowSignupCTA(false);
    setDismissedCTA(false);
  }

  function handleResumeChange(value: string) {
    setResume(value);
    clearResultsForInputChange();
  }

  function handleJobDescriptionChange(value: string) {
    setJobDescription(value);
    clearResultsForInputChange();
  }

  async function requestCoverLetter(
    resumeId: string | null,
    regenerate = false,
  ): Promise<string> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (regenerate) {
      headers["x-applycraft-idempotency-key"] =
        `cover-letter-regeneration:${crypto.randomUUID()}`;
    }

    const response = await fetch("/api/tailor/cover-letter", {
      method: "POST",
      headers,
      body: JSON.stringify({
        resume,
        jobDescription,
        resumeId,
        coverLetterPreferences,
        ...(regenerate ? { regenerate: true } : {}),
      }),
    });
    const payload = await parseJsonResponse<TailorApiResponse>(response);
    if (!response.ok) {
      throw new Error(
        typeof payload.message === "string"
          ? payload.message
          : "The cover letter could not be generated.",
      );
    }
    if (typeof payload.coverLetter !== "string" || !payload.coverLetter.trim()) {
      throw new Error("The generated cover letter was empty. Please retry.");
    }
    return payload.coverLetter;
  }

  async function generateCoverLetterForResume(
    previous: ResponseData,
    regenerate = false,
  ) {
    if (coverLetterRequestInProgress.current) return;
    coverLetterRequestInProgress.current = true;
    setCoverLetterLoading(true);
    const revisionAtStart = inputRevision.current;
    try {
      const outcome = await generateCoverLetterPreservingResult(
        previous,
        () => requestCoverLetter(previous.resumeId, regenerate),
      );
      if (outcome.error) {
        toast.error(
          outcome.error instanceof Error
            ? outcome.error.message
            : "The cover letter could not be generated. Please try again.",
        );
        return;
      }
      if (inputRevision.current === revisionAtStart) {
        setResult((current) =>
          current
            ? {
                ...current,
                coverLetter: outcome.result.coverLetter ?? "",
                coverLetterPending: false,
              }
            : current,
        );
        toast.success(
          regenerate ? "Your cover letter was regenerated." : "Your cover letter is ready.",
        );
      }
    } finally {
      coverLetterRequestInProgress.current = false;
      setCoverLetterLoading(false);
      void refreshCreditBalance();
    }
  }

  async function generateStandaloneCoverLetter(regenerate = false) {
    if (coverLetterRequestInProgress.current) return;
    coverLetterRequestInProgress.current = true;
    setCoverLetterLoading(true);
    const revisionAtStart = inputRevision.current;
    const previous = {
      coverLetter: standaloneCoverLetter,
      coverLetterPending: !standaloneCoverLetter,
    };
    try {
      const outcome = await generateCoverLetterPreservingResult(previous, () =>
        requestCoverLetter(null, regenerate),
      );
      if (outcome.error) {
        toast.error(
          outcome.error instanceof Error
            ? outcome.error.message
            : "The cover letter could not be generated. Please try again.",
        );
        return;
      }

      if (inputRevision.current === revisionAtStart) {
        setStandaloneCoverLetter(outcome.result.coverLetter ?? "");
        toast.success(
          regenerate ? "Your cover letter was regenerated." : "Your cover letter is ready.",
        );
      }
    } finally {
      coverLetterRequestInProgress.current = false;
      setCoverLetterLoading(false);
      void refreshCreditBalance();
    }
  }

  function handleCoverLetterAction() {
    if (!result) return;
    setIncludeResume(false);
    setIncludeCoverLetter(true);
    void generateCoverLetterForResume(
      result,
      Boolean(result.coverLetter?.trim()),
    );
  }

  function handleTrySampleData() {
    setResume(SAMPLE_RESUME_TEXT);
    setJobDescription(SAMPLE_JOB_DESCRIPTION_TEXT);
    inputRevision.current += 1;
    setResult(undefined);
    setStandaloneCoverLetter("");
    setShowSignupCTA(false);
    setDismissedCTA(false);
  }

  function handleClearInputs() {
    setResume("");
    setJobDescription("");
    inputRevision.current += 1;
    setResult(undefined);
    setStandaloneCoverLetter("");
    setShowSignupCTA(false);
    setDismissedCTA(false);
  }

  // Simulate step progression during loading so the UI isn't static
  async function generate() {
    if (generationInProgress.current || !canGenerate) return;
    generationInProgress.current = true;
    const revisionAtStart = inputRevision.current;
    setLoading(true);
    setLoadingStep(0);
    setShowSignupCTA(false);
    setDismissedCTA(false);

    const interval = setInterval(() => {
      setLoadingStep((s) => Math.min(s + 1, LOADING_STEPS.length - 1));
    }, 7000);

    try {
      if (includeResume) {
        const res = await fetch("/api/tailor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            resume,
            jobDescription,
            mode: TAILOR_MODES.FULL_OPTIMIZER,
            generationPreferences: resumePreferences,
          }),
        });

        const data = await parseJsonResponse<TailorApiResponse>(res);
        if (!res.ok) {
          if (data.error === "free_limit_reached") {
            toast.error(
              typeof data.message === "string"
                ? data.message
                : "Sign up to continue.",
            );
            setShowSignupCTA(true);
            return;
          }
          toast.error(
            typeof data.message === "string"
              ? data.message
              : "Something went wrong.",
          );
          return;
        }

        const tailoredResume = data as ResponseData;
        if (inputRevision.current === revisionAtStart) {
          setResult(tailoredResume);
          setStandaloneCoverLetter("");
        }
        toast.success("Your resume is ready.");
        if (
          includeCoverLetter &&
          inputRevision.current === revisionAtStart
        ) {
          await generateCoverLetterForResume(tailoredResume);
        }
      } else if (includeCoverLetter) {
        if (result) {
          await generateCoverLetterForResume(result);
        } else {
          await generateStandaloneCoverLetter();
        }
      }
    } catch (error) {
      handleError(error, "Something went wrong. Please try again later.");
    } finally {
      clearInterval(interval);
      setLoading(false);
      setLoadingStep(0);
      generationInProgress.current = false;
      void refreshCreditBalance();
    }
  }
  async function handlePdfUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingPdf(true);

    try {
      const text = await parseResumeFile(file);
      handleResumeChange(text);
      toast.success("Resume uploaded.");
    } catch (err) {
      handleError(err, "Failed to parse PDF");
    } finally {
      setUploadingPdf(false);
    }
  }
  // Derive step indicator state
  const step1: StepStatus = hasResume ? "done" : "active";
  const step2: StepStatus =
    hasResume && hasJD ? "done" : hasResume ? "active" : "pending";
  const hasResult = !!result || !!standaloneCoverLetter;
  const step3: StepStatus = hasResult ? "done" : loading ? "active" : "pending";
  const coverLetterDisabledReason = isSignedIn
    ? creditBalanceLoading
      ? "Checking your available credits…"
      : !creditBalance
        ? "Your credit balance is unavailable."
        : creditBalance.available < TAILOR_OPERATION_CREDIT_COSTS.coverLetter
          ? `You need ${TAILOR_OPERATION_CREDIT_COSTS.coverLetter} available credits to generate or regenerate a cover letter.`
          : undefined
    : undefined;

  return (
    <ToolPageShell
      eyebrow="Resume optimizer"
      title="Tailor your resume to any job."
      description="Choose whether to tailor your resume, generate a cover letter, or do both. Review every evidence-grounded result before using it."
      steps={[
        { label: "Paste resume", status: step1 },
        { label: "Add job description", status: step2 },
        { label: "Get results", status: step3 },
      ]}
      stickyCTA={
        showStickyCTA ? (
          <div className="fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-gray-200 px-6 py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" />
              <p className="text-sm text-gray-500">
                <span className="font-medium text-gray-900">
                  Like what you see?
                </span>{" "}
                Sign up free to save this and optimize again.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => setDismissedCTA(true)}
                className="hidden sm:block text-xs text-gray-400 border border-gray-200 rounded-lg px-3 py-2 hover:border-gray-300 transition-colors"
              >
                Dismiss
              </button>
              <Link
                href="/sign-up"
                onClick={() =>
                  track("anon_cta_clicked", { source: "sticky_bar" })
                }
                className="text-xs font-medium text-white bg-gray-900 rounded-lg px-4 py-2 hover:bg-gray-700 transition-colors whitespace-nowrap"
              >
                Create free account →
              </Link>
            </div>
          </div>
        ) : undefined
      }
    >
      {!loading && !hasResult && (
        <QuickStartSamples
          onTrySample={handleTrySampleData}
          onClear={handleClearInputs}
          hasInput={hasAnyInput}
          loading={uploadingPdf}
        />
      )}

      <ToolForm
        inputs={[
          <ResumeInput
            key="resume"
            value={resume}
            onChange={handleResumeChange}
            uploadingPdf={uploadingPdf}
            onPdfUpload={handlePdfUpload}
          />,
          <JobDescriptionInput
            key="jd"
            value={jobDescription}
            onChange={handleJobDescriptionChange}
          />,
        ]}
        cta={
          <div className="mt-4 space-y-4">
            <fieldset
              disabled={loading || coverLetterLoading}
              className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5"
            >
              <legend className="px-1 text-sm font-semibold text-[var(--brand-ink)]">
                Choose what to generate
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <label
                  htmlFor="tailor-resume-operation"
                  className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--line)] p-4 has-[:checked]:border-[var(--brand-cobalt)] has-[:checked]:bg-[var(--brand-soft-cobalt)]"
                >
                  <input
                    id="tailor-resume-operation"
                    type="checkbox"
                    checked={includeResume}
                    onChange={(event) => setIncludeResume(event.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[var(--brand-cobalt)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-cobalt)]"
                  />
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-[var(--brand-ink)]">
                      Resume tailoring
                      <span className="text-xs font-semibold text-[var(--brand-cobalt)]">
                        {TAILOR_OPERATION_CREDIT_COSTS.resume} credits
                      </span>
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-[var(--muted)]">
                      Create an evidence-grounded resume draft and match analysis.
                    </span>
                  </span>
                </label>
                <label
                  htmlFor="tailor-cover-letter-operation"
                  className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--line)] p-4 has-[:checked]:border-[var(--brand-cobalt)] has-[:checked]:bg-[var(--brand-soft-cobalt)]"
                >
                  <input
                    id="tailor-cover-letter-operation"
                    type="checkbox"
                    checked={includeCoverLetter}
                    onChange={(event) =>
                      setIncludeCoverLetter(event.target.checked)
                    }
                    className="mt-0.5 h-4 w-4 accent-[var(--brand-cobalt)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-cobalt)]"
                  />
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-[var(--brand-ink)]">
                      Cover letter
                      <span className="text-xs font-semibold text-[var(--brand-cobalt)]">
                        {TAILOR_OPERATION_CREDIT_COSTS.coverLetter} credits
                      </span>
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-[var(--muted)]">
                      Optional. You can also generate or regenerate it later.
                    </span>
                  </span>
                </label>
              </div>

              {(includeResume || result) && (
                <div className="mt-4">
                  <GenerationPreferenceControls
                    idPrefix="resume-tailor"
                    title="Resume preferences"
                    preferences={resumePreferences}
                    toneOptions={RESUME_TAILOR_PREFERENCES.tones}
                    lengthOptions={RESUME_TAILOR_PREFERENCES.lengths}
                    emphasisOptions={RESUME_TAILOR_PREFERENCES.emphases}
                    onToneChange={(tone) =>
                      setResumePreferences((current) => ({ ...current, tone }))
                    }
                    onLengthChange={(length) =>
                      setResumePreferences((current) => ({
                        ...current,
                        length,
                      }))
                    }
                    onEmphasisChange={(emphasis) =>
                      setResumePreferences((current) => ({
                        ...current,
                        emphasis,
                      }))
                    }
                    onAdditionalContextChange={(additionalContext) =>
                      setResumePreferences((current) => ({
                        ...current,
                        additionalContext,
                      }))
                    }
                    maxContextChars={MAX_GENERATION_CONTEXT_CHARS}
                  />
                </div>
              )}

              {(includeCoverLetter || result || standaloneCoverLetter) && (
                <div className="mt-4">
                  <GenerationPreferenceControls
                    idPrefix="tailor-cover-letter"
                    title="Cover letter preferences"
                    preferences={coverLetterPreferences}
                    toneOptions={COVER_LETTER_TONES}
                    lengthOptions={COVER_LETTER_LENGTHS}
                    emphasisOptions={COVER_LETTER_EMPHASES}
                    onToneChange={(tone) =>
                      setCoverLetterPreferences((current) => ({
                        ...current,
                        tone,
                      }))
                    }
                    onLengthChange={(length) =>
                      setCoverLetterPreferences((current) => ({
                        ...current,
                        length,
                      }))
                    }
                    onEmphasisChange={(emphasis) =>
                      setCoverLetterPreferences((current) => ({
                        ...current,
                        emphasis,
                      }))
                    }
                    onAdditionalContextChange={(additionalContext) =>
                      setCoverLetterPreferences((current) => ({
                        ...current,
                        additionalContext,
                      }))
                    }
                    maxContextChars={MAX_COVER_LETTER_CONTEXT_CHARS}
                  />
                </div>
              )}
            </fieldset>

            <section
              aria-label="Generation cost summary"
              aria-live="polite"
              className="rounded-2xl border border-[var(--line)] bg-[var(--brand-warm-white)] p-4 sm:p-5"
            >
              <h2 className="text-sm font-semibold text-[var(--brand-ink)]">
                Selected operations
              </h2>
              <ul className="mt-2 space-y-1.5 text-sm text-[var(--muted)]">
                <li className="flex justify-between gap-3">
                  <span>Resume tailoring {includeResume ? "(selected)" : "(not selected)"}</span>
                  <span>{operationCost.resumeCost} credits</span>
                </li>
                <li className="flex justify-between gap-3">
                  <span>Cover letter {includeCoverLetter ? "(selected)" : "(not selected)"}</span>
                  <span>{operationCost.coverLetterCost} credits</span>
                </li>
              </ul>
              <div className="mt-3 space-y-1.5 border-t border-[var(--line)] pt-3 text-sm">
                <div className="flex justify-between gap-3 font-semibold text-[var(--brand-ink)]">
                  <dt>Total cost</dt>
                  <dd>{operationCost.totalCost} credits</dd>
                </div>
                {isSignedIn ? (
                  creditBalanceLoading ? (
                    <div className="text-[var(--muted)]" role="status">
                      Loading your available balance…
                    </div>
                  ) : creditBalanceError ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-red-700" role="alert">
                      <span>Credit balance unavailable. Load it before generating.</span>
                      <button
                        type="button"
                        onClick={() => void refreshCreditBalance()}
                        className="font-semibold underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                      >
                        Retry
                      </button>
                    </div>
                  ) : creditBalance ? (
                    <>
                      <div className="flex justify-between gap-3 text-[var(--muted)]">
                        <dt>Available balance</dt>
                        <dd>{creditBalance.available} credits</dd>
                      </div>
                      <div className="flex justify-between gap-3 text-[var(--muted)]">
                        <dt>After generation</dt>
                        <dd>{Math.max(0, operationCost.remaining ?? 0)} credits</dd>
                      </div>
                      <p className="text-right text-xs text-[var(--muted)]">
                        Included credits reset{" "}
                        {new Date(creditBalance.resetAt).toLocaleDateString("en-CA")}.
                      </p>
                    </>
                  ) : (
                    <div className="text-[var(--muted)]" role="status">
                      Loading your available balance…
                    </div>
                  )
                ) : (
                  <p className="text-sm text-[var(--muted)]">
                    Sign in to view an account balance. Guest use remains subject to the existing usage limits.
                  </p>
                )}
              </div>
              {operationCost.shortfall !== null && operationCost.shortfall > 0 && (
                <p className="mt-3 text-sm font-medium text-red-700" role="alert">
                  You need {operationCost.shortfall} more credits for this selection.{" "}
                  <Link href="/pricing" className="underline focus-visible:outline focus-visible:outline-2">
                    View credit packs
                  </Link>
                </p>
              )}
              {!hasSelectedOperation && (
                <p className="mt-3 text-sm text-red-700" role="alert">
                  Select at least one operation to continue.
                </p>
              )}
            </section>

            <GenerateButton
              onClick={generate}
              disabled={!canGenerate}
              loading={loading}
              label={`Generate selected operations · ${operationCost.totalCost} credits`}
              loadingLabel="Generating…"
              hint={
                !hasResume || !hasJD
                  ? "Add your resume and a job description to continue."
                  : undefined
              }
            />
          </div>
        }
        tips={
          !loading && !hasResult ? (
            <>
              <Tip
                icon={
                  <svg width="10" height="10" viewBox="0 0 16 16" fill="none">
                    <circle
                      cx="8"
                      cy="8"
                      r="6.5"
                      stroke="currentColor"
                      strokeWidth="1.25"
                    />
                    <path
                      d="M8 5v3.5l2 2"
                      stroke="currentColor"
                      strokeWidth="1.25"
                      strokeLinecap="round"
                    />
                  </svg>
                }
                label="Generation time varies"
              />
              {!isSignedIn && (
                <Tip
                  icon={
                    <svg width="10" height="10" viewBox="0 0 16 16" fill="none">
                      <rect
                        x="3"
                        y="7"
                        width="10"
                        height="7"
                        rx="1"
                        stroke="currentColor"
                        strokeWidth="1.25"
                      />
                      <path
                        d="M5.5 7V5a2.5 2.5 0 015 0v2"
                        stroke="currentColor"
                        strokeWidth="1.25"
                        strokeLinecap="round"
                      />
                    </svg>
                  }
                  label="Not saved to your account"
                />
              )}
              <Tip
                icon={
                  <svg width="10" height="10" viewBox="0 0 16 16" fill="none">
                    <path
                      d="M8 1.5l1.5 3.5H13l-2.8 2.2 1 3.5L8 8.7l-3.2 2 1-3.5L3 5h3.5L8 1.5z"
                      stroke="currentColor"
                      strokeWidth="1.25"
                      strokeLinejoin="round"
                    />
                  </svg>
                }
                label="First result is free"
              />
            </>
          ) : undefined
        }
        loadingProgress={
          loading ? (
            <LoadingProgress
              steps={LOADING_STEPS}
              currentStep={loadingStep}
              title={
                includeResume
                  ? "Building your tailored resume"
                  : "Writing your cover letter"
              }
              eta="Often about 30–40 seconds"
              helperText="We’re comparing your resume with the job description and preparing a draft. This can take a little while. Keep this page open; your results will appear here when they’re ready."
              progressNote="The step indicator is illustrative, not live model telemetry. Resume drafting currently runs as one request, so partial resume content is not available while it is being generated."
            />
          ) : undefined
        }
        result={
          result ? (
            <ResultPanel
              trackerProps={{
                resumeId: result.resumeId ?? null,
                generationId: result.generationId ?? null,
                jobDescription,
                title: "Resume tailor",
                company: result.job?.companyName,
                role: result.job?.jobTitle,
              }}
              footer={
                <>
                  <p className="text-xs text-gray-400">
                    Optimize again by editing above
                  </p>
                  <Link
                    href="/dashboard"
                    className="text-xs font-medium text-gray-600 border border-gray-200 px-4 py-2 rounded-lg hover:border-gray-400 hover:text-gray-900 transition-colors"
                  >
                    ← Back to dashboard
                  </Link>
                </>
              }
            >
              <ResumeResults
                resumeID={result.resumeId ?? undefined}
                result={result}
                copied={false}
                coverLetterLoading={coverLetterLoading}
                onGenerateCoverLetter={handleCoverLetterAction}
                coverLetterDisabled={
                  coverLetterLoading ||
                  (isSignedIn &&
                    (!creditBalance ||
                      creditBalanceLoading ||
                      creditBalance.available <
                        TAILOR_OPERATION_CREDIT_COSTS.coverLetter))
                }
                coverLetterDisabledReason={coverLetterDisabledReason}
              />
            </ResultPanel>
          ) : standaloneCoverLetter ? (
            <ResultPanel>
              <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand-cobalt)]">
                      Generated output
                    </p>
                    <h2 className="mt-1 text-lg font-semibold text-[var(--brand-ink)]">
                      Cover letter
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => void generateStandaloneCoverLetter(true)}
                    disabled={
                      coverLetterLoading ||
                      (isSignedIn &&
                        (!creditBalance ||
                          creditBalanceLoading ||
                          creditBalance.available <
                            TAILOR_OPERATION_CREDIT_COSTS.coverLetter))
                    }
                    className="min-h-11 rounded-xl border border-[var(--line)] px-4 text-sm font-semibold text-[var(--brand-ink)] hover:border-[var(--brand-cobalt)] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-cobalt)]"
                  >
                    {coverLetterLoading
                      ? "Regenerating…"
                      : `Regenerate · ${TAILOR_OPERATION_CREDIT_COSTS.coverLetter} credits`}
                  </button>
                </div>
                {coverLetterDisabledReason && (
                  <p className="mb-3 text-xs text-[var(--muted)]" role="status">
                    {coverLetterDisabledReason}{" "}
                    <Link href="/billing" className="font-medium underline">
                      View credits
                    </Link>
                  </p>
                )}
                {coverLetterLoading && (
                  <p className="mb-3 text-sm text-[var(--muted)]" role="status">
                    Generating a new version. Your current letter remains available.
                  </p>
                )}
                <CoverLetter text={standaloneCoverLetter} />
              </section>
            </ResultPanel>
          ) : undefined
        }
      />

      {showSignupCTA && (
        <div className="mt-6 bg-white border border-gray-200 rounded-2xl px-5 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-gray-50 border border-gray-200 flex items-center justify-center shrink-0">
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
                <rect
                  x="3"
                  y="7"
                  width="10"
                  height="7"
                  rx="1"
                  stroke="currentColor"
                  strokeWidth="1.25"
                />
                <path
                  d="M5.5 7V5a2.5 2.5 0 015 0v2"
                  stroke="currentColor"
                  strokeWidth="1.25"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <div>
              <p className="text-sm font-medium text-gray-900">
                You&apos;ve used your free optimization
              </p>
              <p className="text-xs text-gray-500 mt-0.5">
                Sign up to save results, view your cover letter, and optimize
                again.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setShowSignupCTA(false)}
              className="text-xs text-gray-400 border border-gray-200 rounded-lg px-3 py-2 hover:border-gray-300 hover:text-gray-600 transition-colors"
            >
              Maybe later
            </button>
            <Link
              href="/sign-up"
              onClick={() =>
                track("anon_cta_clicked", { source: "sticky_bar" })
              }
              className="text-xs font-medium text-white bg-gray-900 rounded-lg px-4 py-2 hover:bg-gray-700 transition-colors whitespace-nowrap"
            >
              Create free account →
            </Link>
          </div>
        </div>
      )}
    </ToolPageShell>
  );
}
