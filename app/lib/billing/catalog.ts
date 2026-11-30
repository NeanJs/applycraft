import "server-only";
import { prisma } from "@/app/lib/prisma";

export interface BillingPlanRecord {
  key: string;
  name: string;
  description: string | null;
  billingInterval: "MONTHLY" | "YEARLY" | null;
  currency: string;
  priceMinor: number;
  monthlyAiCredits: number;
  featureConfig: unknown;
  active: boolean;
  displayOrder: number;
}

export async function getActiveBillingPlans(): Promise<BillingPlanRecord[]> {
  return prisma.billingPlan.findMany({
    where: { active: true },
    orderBy: [{ displayOrder: "asc" }, { key: "asc" }],
    select: {
      key: true,
      name: true,
      description: true,
      billingInterval: true,
      currency: true,
      priceMinor: true,
      monthlyAiCredits: true,
      featureConfig: true,
      active: true,
      displayOrder: true,
    },
  });
}

export async function getBillingPlan(
  key: string,
): Promise<BillingPlanRecord | null> {
  return prisma.billingPlan.findFirst({
    where: { key, active: true },
    select: {
      key: true,
      name: true,
      description: true,
      billingInterval: true,
      currency: true,
      priceMinor: true,
      monthlyAiCredits: true,
      featureConfig: true,
      active: true,
      displayOrder: true,
    },
  });
}
