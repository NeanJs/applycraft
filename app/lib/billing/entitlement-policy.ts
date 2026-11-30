import type { SubscriptionStatus } from "@prisma/client";
import {
  PLAN_DEFINITIONS,
  type FeatureEntitlements,
  type FeatureKey,
  type FeatureLimit,
  type PlanKey,
} from "./plans";

export type EntitlementState =
  | "NO_SUBSCRIPTION"
  | "ACTIVE"
  | "TRIALING"
  | "PAST_DUE"
  | "CANCELED"
  | "EXPIRED"
  | "INCOMPLETE"
  | "INVALID";

export interface SubscriptionEntitlementRecord {
  id: string;
  planKey: string;
  status: SubscriptionStatus;
  trialStart: Date | null;
  trialEnd: Date | null;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  endedAt: Date | null;
  createdAt: Date;
}

export interface UserEntitlements {
  planKey: PlanKey;
  state: EntitlementState;
  subscriptionStatus: SubscriptionStatus | null;
  accessEndsAt: Date | null;
  hasSubscriptionConflicts: boolean;
  features: FeatureEntitlements;
}

export class FeatureAccessDeniedError extends Error {
  readonly code = "FEATURE_ACCESS_DENIED";

  constructor(readonly feature: FeatureKey) {
    super(`The current plan does not include ${feature}.`);
    this.name = "FeatureAccessDeniedError";
  }
}

export class UsageLimitExceededError extends Error {
  readonly code = "USAGE_LIMIT_EXCEEDED";

  constructor(
    readonly feature: FeatureKey,
    readonly limit: number,
    readonly currentUsage: number,
    readonly requestedUsage: number,
  ) {
    super(`The ${feature} usage limit has been reached.`);
    this.name = "UsageLimitExceededError";
  }
}

function isValidDate(value: Date | null): value is Date {
  return value instanceof Date && Number.isFinite(value.getTime());
}

function laterSubscription(
  left: SubscriptionEntitlementRecord,
  right: SubscriptionEntitlementRecord,
) {
  const leftTime = isValidDate(left.createdAt)
    ? left.createdAt.getTime()
    : Number.NEGATIVE_INFINITY;
  const rightTime = isValidDate(right.createdAt)
    ? right.createdAt.getTime()
    : Number.NEGATIVE_INFINITY;

  return rightTime - leftTime || right.id.localeCompare(left.id);
}

function getPlanKey(value: string): PlanKey | null {
  if (typeof value !== "string") return null;
  const key = value.trim().toUpperCase();
  return Object.hasOwn(PLAN_DEFINITIONS, key) ? (key as PlanKey) : null;
}

function freeEntitlements(
  state: EntitlementState,
  subscriptionStatus: SubscriptionStatus | null,
): UserEntitlements {
  return {
    planKey: "FREE",
    state,
    subscriptionStatus,
    accessEndsAt: null,
    hasSubscriptionConflicts: false,
    features: PLAN_DEFINITIONS.FREE.entitlements,
  };
}

function minimumDate(dates: readonly (Date | null)[]): Date | null {
  const validDates = dates.filter(isValidDate);
  if (validDates.length === 0) return null;
  return new Date(Math.min(...validDates.map((date) => date.getTime())));
}

function hasInvalidPeriod(
  subscription: SubscriptionEntitlementRecord,
  now: Date,
): boolean {
  const { currentPeriodStart, currentPeriodEnd, endedAt } = subscription;

  if (currentPeriodStart && !isValidDate(currentPeriodStart)) return true;
  if (currentPeriodEnd && !isValidDate(currentPeriodEnd)) return true;
  if (endedAt && !isValidDate(endedAt)) return true;
  if (currentPeriodStart && currentPeriodStart > now) return true;
  return Boolean(
    currentPeriodStart &&
      currentPeriodEnd &&
      currentPeriodStart >= currentPeriodEnd,
  );
}

function resolveActiveSubscription(
  subscription: SubscriptionEntitlementRecord,
  now: Date,
): UserEntitlements {
  if (
    !isValidDate(subscription.currentPeriodEnd) ||
    hasInvalidPeriod(subscription, now)
  ) {
    return freeEntitlements("INVALID", subscription.status);
  }

  const accessEndsAt = minimumDate([
    subscription.currentPeriodEnd,
    subscription.endedAt,
  ]);
  if (accessEndsAt && accessEndsAt <= now) {
    return freeEntitlements("EXPIRED", subscription.status);
  }

  return {
    planKey: "PRO",
    state: "ACTIVE",
    subscriptionStatus: subscription.status,
    accessEndsAt,
    hasSubscriptionConflicts: false,
    features: PLAN_DEFINITIONS.PRO.entitlements,
  };
}

function resolveSubscription(
  subscription: SubscriptionEntitlementRecord,
  now: Date,
): UserEntitlements {
  if (!isValidDate(subscription.createdAt)) {
    return freeEntitlements("INVALID", subscription.status);
  }

  const planKey = getPlanKey(subscription.planKey);
  if (!planKey) return freeEntitlements("INVALID", subscription.status);

  switch (subscription.status) {
    case "ACTIVE":
      return planKey === "PRO"
        ? resolveActiveSubscription(subscription, now)
        : freeEntitlements("INVALID", subscription.status);
    case "TRIALING": {
      return freeEntitlements("INCOMPLETE", subscription.status);
    }
    case "CANCELED":
      if (planKey === "PRO" && subscription.cancelAtPeriodEnd) {
        const scheduled = resolveActiveSubscription(subscription, now);
        return scheduled.planKey === "PRO"
          ? { ...scheduled, state: "CANCELED" }
          : scheduled;
      }
      return freeEntitlements("CANCELED", subscription.status);
    case "PAST_DUE":
      return freeEntitlements("PAST_DUE", subscription.status);
    case "EXPIRED":
      return freeEntitlements("EXPIRED", subscription.status);
    case "INCOMPLETE":
      return freeEntitlements("INCOMPLETE", subscription.status);
    default:
      return freeEntitlements("INVALID", null);
  }
}

export function resolveUserEntitlements(
  subscriptions: readonly SubscriptionEntitlementRecord[],
  now: Date,
): UserEntitlements {
  if (!isValidDate(now)) {
    throw new TypeError("Entitlement resolution requires a valid server date.");
  }
  if (subscriptions.length === 0) {
    return freeEntitlements("NO_SUBSCRIPTION", null);
  }

  const evaluated = [...subscriptions]
    .sort(laterSubscription)
    .map((subscription) => ({
      subscription,
      entitlements: resolveSubscription(subscription, now),
    }));

  const latestGrantIndex = evaluated.findIndex(
    ({ entitlements }) => entitlements.planKey === "PRO",
  );
  if (latestGrantIndex >= 0) {
    const latestGrant = evaluated[latestGrantIndex].entitlements;
    const hasNewerNonAccessState = evaluated
      .slice(0, latestGrantIndex)
      .some(({ entitlements }) => entitlements.planKey !== "PRO");
    const grantCount = evaluated.filter(
      ({ entitlements }) => entitlements.planKey === "PRO",
    ).length;
    return {
      ...latestGrant,
      hasSubscriptionConflicts: hasNewerNonAccessState || grantCount > 1,
    };
  }

  return evaluated[0].entitlements;
}

export function canUseEntitlementFeature(
  entitlements: UserEntitlements,
  feature: FeatureKey,
): boolean {
  return entitlements.features[feature]?.enabled === true;
}

export function getEntitlementFeatureLimit(
  entitlements: UserEntitlements,
  feature: FeatureKey,
): FeatureLimit {
  const entitlement = entitlements.features[feature];
  if (!entitlement) {
    throw new TypeError(`Unknown entitlement feature: ${feature}`);
  }
  return entitlement.limit;
}

export function assertEntitlementFeatureAccess(
  entitlements: UserEntitlements,
  feature: FeatureKey,
): void {
  if (!canUseEntitlementFeature(entitlements, feature)) {
    throw new FeatureAccessDeniedError(feature);
  }
}

export function assertUsageWithinLimit(
  entitlements: UserEntitlements,
  feature: FeatureKey,
  currentUsage: number,
  requestedUsage = 1,
): void {
  assertEntitlementFeatureAccess(entitlements, feature);
  if (
    !Number.isSafeInteger(currentUsage) ||
    currentUsage < 0 ||
    !Number.isSafeInteger(requestedUsage) ||
    requestedUsage < 1
  ) {
    throw new RangeError("Usage values must be non-negative safe integers.");
  }

  const limit = getEntitlementFeatureLimit(entitlements, feature);
  if (
    limit.kind === "limited" &&
    currentUsage + requestedUsage > limit.value
  ) {
    throw new UsageLimitExceededError(
      feature,
      limit.value,
      currentUsage,
      requestedUsage,
    );
  }
}
