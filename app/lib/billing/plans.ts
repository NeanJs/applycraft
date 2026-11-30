export const FEATURE_KEYS = [
  "resumeTailoring",
  "atsAnalysis",
  "coverLetterGeneration",
  "bulletImprovement",
  "resumeSummaryGeneration",
  "jobTrackerAccess",
  "jobApplications",
  "resumeStorage",
] as const;

export type FeatureKey = (typeof FEATURE_KEYS)[number];
export type FeatureLimit =
  | { readonly kind: "unlimited" }
  | { readonly kind: "limited"; readonly value: number };

export interface FeatureEntitlement {
  readonly enabled: boolean;
  readonly limit: FeatureLimit;
}

export type FeatureEntitlements = Readonly<
  Record<FeatureKey, FeatureEntitlement>
>;

export const CREDIT_FEATURE_KEYS = [
  "resumeTailoring",
  "atsAnalysis",
  "coverLetterGeneration",
  "bulletImprovement",
  "resumeSummaryGeneration",
] as const;

export type CreditFeatureKey = (typeof CREDIT_FEATURE_KEYS)[number];

export const CREDIT_COSTS: Readonly<Record<CreditFeatureKey, number>> = {
  resumeTailoring: 3,
  atsAnalysis: 2,
  coverLetterGeneration: 2,
  bulletImprovement: 1,
  resumeSummaryGeneration: 1,
};

const UNLIMITED: FeatureLimit = { kind: "unlimited" };
const CURRENT_AUTHENTICATED_FEATURES = {
  resumeTailoring: { enabled: true, limit: UNLIMITED },
  atsAnalysis: { enabled: true, limit: UNLIMITED },
  coverLetterGeneration: { enabled: true, limit: UNLIMITED },
  bulletImprovement: { enabled: true, limit: UNLIMITED },
  resumeSummaryGeneration: { enabled: true, limit: UNLIMITED },
  jobTrackerAccess: { enabled: true, limit: UNLIMITED },
  jobApplications: { enabled: true, limit: UNLIMITED },
  resumeStorage: { enabled: true, limit: UNLIMITED },
} satisfies Record<FeatureKey, FeatureEntitlement>;

export const PLAN_DEFINITIONS = {
  FREE: {
    key: "FREE",
    label: "Free",
    entitlements: CURRENT_AUTHENTICATED_FEATURES,
  },
  PRO: {
    key: "PRO",
    label: "Pro",
    entitlements: CURRENT_AUTHENTICATED_FEATURES,
  },
} as const;

export type PlanKey = keyof typeof PLAN_DEFINITIONS;
