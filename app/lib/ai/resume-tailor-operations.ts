import { CREDIT_COSTS } from "@/app/lib/billing/plans";

export const TAILOR_OPERATION_CREDIT_COSTS = {
  resume: CREDIT_COSTS.resumeTailoring,
  coverLetter: CREDIT_COSTS.coverLetterGeneration,
} as const;

export const DEFAULT_TAILOR_OPERATIONS = {
  resume: true,
  coverLetter: false,
} as const;

export interface TailorOperationSelection {
  resume: boolean;
  coverLetter: boolean;
}

export interface TailorOperationCostSummary {
  resumeCost: number;
  coverLetterCost: number;
  totalCost: number;
  remaining: number | null;
  shortfall: number | null;
  canAfford: boolean;
}

export function getTailorOperationCostSummary(
  selection: TailorOperationSelection,
  availableCredits: number | null,
): TailorOperationCostSummary {
  const resumeCost = selection.resume ? TAILOR_OPERATION_CREDIT_COSTS.resume : 0;
  const coverLetterCost = selection.coverLetter
    ? TAILOR_OPERATION_CREDIT_COSTS.coverLetter
    : 0;
  const totalCost = resumeCost + coverLetterCost;
  const remaining =
    availableCredits === null ? null : availableCredits - totalCost;
  const shortfall =
    remaining === null ? null : Math.max(0, -remaining);

  return {
    resumeCost,
    coverLetterCost,
    totalCost,
    remaining,
    shortfall,
    canAfford: shortfall === null || shortfall === 0,
  };
}

export interface CoverLetterResultState {
  coverLetter?: string;
  coverLetterPending?: boolean;
}

export async function generateCoverLetterPreservingResult<
  T extends CoverLetterResultState,
>(
  previous: T,
  generate: () => Promise<string>,
): Promise<{ result: T; error: unknown | null }> {
  try {
    const coverLetter = await generate();
    if (!coverLetter.trim()) {
      throw new Error("The generated cover letter was empty.");
    }

    return {
      result: {
        ...previous,
        coverLetter,
        coverLetterPending: false,
      },
      error: null,
    };
  } catch (error) {
    return { result: previous, error };
  }
}

export function shouldUseCoverLetterCache(
  cached: unknown,
  regenerate: boolean,
): boolean {
  return cached !== null && cached !== undefined && !regenerate;
}
