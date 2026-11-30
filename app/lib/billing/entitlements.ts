import "server-only";
import { prisma } from "@/app/lib/prisma";
import {
  assertEntitlementFeatureAccess,
  resolveUserEntitlements,
  type SubscriptionEntitlementRecord,
  type UserEntitlements,
} from "./entitlement-policy";
import type { FeatureKey, FeatureLimit } from "./plans";

export async function getUserEntitlements(
  userId: string,
): Promise<UserEntitlements> {
  if (!userId.trim()) {
    throw new TypeError("An internal user ID is required.");
  }

  const subscriptions: SubscriptionEntitlementRecord[] =
    await prisma.subscription.findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        planKey: true,
        status: true,
        trialStart: true,
        trialEnd: true,
        currentPeriodStart: true,
        currentPeriodEnd: true,
        cancelAtPeriodEnd: true,
        endedAt: true,
        createdAt: true,
      },
    });

  return resolveUserEntitlements(subscriptions, new Date());
}

export async function canUseFeature(
  userId: string,
  feature: FeatureKey,
): Promise<boolean> {
  const entitlements = await getUserEntitlements(userId);
  return entitlements.features[feature]?.enabled === true;
}

export async function getFeatureLimit(
  userId: string,
  feature: FeatureKey,
): Promise<FeatureLimit> {
  const entitlements = await getUserEntitlements(userId);
  const entitlement = entitlements.features[feature];
  if (!entitlement) {
    throw new TypeError(`Unknown entitlement feature: ${feature}`);
  }
  return entitlement.limit;
}

export async function assertFeatureAccess(
  userId: string,
  feature: FeatureKey,
): Promise<UserEntitlements> {
  const entitlements = await getUserEntitlements(userId);
  assertEntitlementFeatureAccess(entitlements, feature);
  return entitlements;
}

export {
  assertEntitlementFeatureAccess,
  assertUsageWithinLimit,
  canUseEntitlementFeature,
  getEntitlementFeatureLimit,
  FeatureAccessDeniedError,
  UsageLimitExceededError,
} from "./entitlement-policy";
export { FEATURE_KEYS, PLAN_DEFINITIONS } from "./plans";
export type {
  EntitlementState,
  UserEntitlements,
} from "./entitlement-policy";
export type { FeatureKey, FeatureLimit, PlanKey } from "./plans";
