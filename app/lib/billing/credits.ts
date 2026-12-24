import "server-only";
import { prisma } from "@/app/lib/prisma";
import { getUtcCreditPeriod } from "./credit-period";
import { getUserEntitlements } from "./entitlements";
import { CREDIT_COSTS, type CreditFeatureKey } from "./plans";
import { planCreditAllocations } from "./credit-allocation";

export class InsufficientCreditsError extends Error {
  readonly code = "INSUFFICIENT_CREDITS";
  constructor(
    readonly available: number,
    readonly required: number,
    readonly resetAt: Date,
  ) {
    super("Not enough AI credits remain in the current allowance period.");
  }
}

export interface CreditReservation {
  id: string;
  periodId: string;
  duplicate: boolean;
  available: number;
  used: number;
  allowance: number;
  resetAt: Date;
}

export interface CreditStatus {
  planKey: "FREE" | "PRO";
  allowance: number;
  used: number;
  reserved: number;
  available: number;
  monthlyUsed: number;
  monthlyReserved: number;
  monthlyAvailable: number;
  purchasedAvailable: number;
  purchasedUsed: number;
  purchasedReserved: number;
  resetAt: Date;
  periodStart: Date;
}

async function resolveAllowance(
  userId: string,
  now: Date,
): Promise<{ planKey: "FREE" | "PRO"; allowance: number }> {
  const entitlements = await getUserEntitlements(userId);
  if (entitlements.planKey === "FREE") {
    const plan = await prisma.billingPlan.findFirst({
      where: { key: "FREE", active: true },
      select: { monthlyAiCredits: true },
    });
    if (!plan) throw new Error("The active Free billing plan is missing.");
    return { planKey: "FREE", allowance: plan.monthlyAiCredits };
  }

  const subscription = await prisma.subscription.findFirst({
    where: {
      userId,
      planKey: "PRO",
      status: { in: ["ACTIVE", "CANCELED"] },
      currentPeriodEnd: { gt: now },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { billingInterval: true },
  });

  if (!subscription) {
    throw new Error("A valid paid subscription could not be resolved.");
  }

  const key =
    subscription.billingInterval === "YEARLY" ? "PRO_ANNUAL" : "PRO_MONTHLY";
  const plan = await prisma.billingPlan.findFirst({
    where: { key, active: true },
    select: { monthlyAiCredits: true },
  });
  if (!plan) throw new Error(`The active ${key} billing plan is missing.`);
  return { planKey: "PRO", allowance: plan.monthlyAiCredits };
}

export async function getCreditStatus(
  userId: string,
  now = new Date(),
): Promise<CreditStatus> {
  const { periodStart, periodEnd } = getUtcCreditPeriod(now);
  const { planKey, allowance } = await resolveAllowance(userId, now);

  const [period, purchases] = await Promise.all([
    prisma.aiCreditPeriod.upsert({
      where: { userId_periodStart: { userId, periodStart } },
      create: { userId, periodStart, periodEnd, planKey, allowance },
      update: { periodEnd, planKey, allowance },
      select: {
        allowance: true,
        creditsUsed: true,
        creditsReserved: true,
      },
    }),
    prisma.creditPackPurchase.findMany({
      where: { userId },
      select: {
        creditsGranted: true,
        creditsUsed: true,
        creditsReserved: true,
        status: true,
      },
    }),
  ]);
  const monthlyAvailable = Math.max(
    0,
    period.allowance - period.creditsUsed - period.creditsReserved,
  );
  const purchasedAvailable = purchases
    .filter((purchase) => purchase.status === "PAID")
    .reduce(
      (total, purchase) =>
        total +
        Math.max(
          0,
          purchase.creditsGranted -
            purchase.creditsUsed -
            purchase.creditsReserved,
        ),
      0,
    );
  const purchasedUsed = purchases.reduce(
    (total, purchase) => total + purchase.creditsUsed,
    0,
  );
  const purchasedReserved = purchases.reduce(
    (total, purchase) => total + purchase.creditsReserved,
    0,
  );

  return {
    planKey,
    allowance: period.allowance,
    used: period.creditsUsed + purchasedUsed,
    reserved: period.creditsReserved + purchasedReserved,
    available: monthlyAvailable + purchasedAvailable,
    monthlyUsed: period.creditsUsed,
    monthlyReserved: period.creditsReserved,
    monthlyAvailable,
    purchasedAvailable,
    purchasedUsed,
    purchasedReserved,
    resetAt: periodEnd,
    periodStart,
  };
}

export async function reserveCredits(
  userId: string,
  featureKey: CreditFeatureKey,
  idempotencyKey: string,
  now = new Date(),
): Promise<CreditReservation> {
  if (!CREDIT_COSTS[featureKey]) {
    throw new TypeError(`Unknown AI credit feature: ${featureKey}`);
  }
  if (!idempotencyKey.trim()) {
    throw new TypeError("An idempotency key is required.");
  }

  const required = CREDIT_COSTS[featureKey];
  const { periodStart, periodEnd } = getUtcCreditPeriod(now);
  const { planKey, allowance } = await resolveAllowance(userId, now);

  return prisma.$transaction(async (tx) => {
    const period = await tx.aiCreditPeriod.upsert({
      where: { userId_periodStart: { userId, periodStart } },
      create: { userId, periodStart, periodEnd, planKey, allowance },
      update: { periodEnd, planKey, allowance },
    });

    const existing = await tx.aiCreditTransaction.findUnique({
      where: { userId_idempotencyKey: { userId, idempotencyKey } },
    });
    if (
      existing &&
      (existing.featureKey !== featureKey || existing.credits !== required)
    ) {
      throw new Error("The idempotency key is already assigned to another operation.");
    }
    const purchases = await tx.creditPackPurchase.findMany({
      where: { userId, status: "PAID" },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        creditsGranted: true,
        creditsUsed: true,
        creditsReserved: true,
      },
    });
    const monthlyAvailable = Math.max(
      0,
      period.allowance - period.creditsUsed - period.creditsReserved,
    );
    const purchasedAvailable = purchases.reduce(
      (total, purchase) =>
        total +
        Math.max(
          0,
          purchase.creditsGranted -
            purchase.creditsUsed -
            purchase.creditsReserved,
        ),
      0,
    );
    const available = monthlyAvailable + purchasedAvailable;

    if (existing?.status === "CONSUMED" || existing?.status === "RESERVED") {
      return {
        id: existing.id,
        periodId: existing.creditPeriodId,
        duplicate: true,
        available,
        used:
          period.creditsUsed +
          purchases.reduce((total, purchase) => total + purchase.creditsUsed, 0),
        allowance: period.allowance,
        resetAt: period.periodEnd,
      };
    }

    if (existing?.status === "REFUNDED") {
      await tx.aiCreditAllocation.deleteMany({
        where: { transactionId: existing.id },
      });
    }

    const allocations = planCreditAllocations(
      required,
      monthlyAvailable,
      period.id,
      purchases.map((purchase) => ({
        id: purchase.id,
        available: Math.max(
          0,
          purchase.creditsGranted -
            purchase.creditsUsed -
            purchase.creditsReserved,
        ),
      })),
    );
    if (!allocations) {
      throw new InsufficientCreditsError(
        available,
        required,
        period.periodEnd,
      );
    }

    for (const allocation of allocations) {
      if (allocation.source === "MONTHLY") {
        const updated = await tx.aiCreditPeriod.updateMany({
          where: {
            id: allocation.creditPeriodId,
            creditsUsed: period.creditsUsed,
            creditsReserved: period.creditsReserved,
          },
          data: { creditsReserved: { increment: allocation.credits } },
        });
        if (updated.count !== 1) {
          throw new Error("The monthly credit period changed while reserving credits.");
        }
        period.creditsReserved += allocation.credits;
      } else {
        const purchase = purchases.find(
          (item) => item.id === allocation.creditPurchaseId,
        );
        if (!purchase) throw new Error("A purchased credit source disappeared.");
        const updated = await tx.creditPackPurchase.updateMany({
          where: {
            id: purchase.id,
            userId,
            status: "PAID",
            creditsUsed: purchase.creditsUsed,
            creditsReserved: purchase.creditsReserved,
          },
          data: { creditsReserved: { increment: allocation.credits } },
        });
        if (updated.count !== 1) {
          throw new Error("The purchased credit balance changed while reserving credits.");
        }
      }
    }

    let reservationId: string;
    if (existing) {
      await tx.aiCreditTransaction.update({
        where: { id: existing.id },
        data: {
          creditPeriodId: period.id,
          featureKey,
          credits: required,
          status: "RESERVED",
          resolvedAt: null,
        },
      });
      reservationId = existing.id;
    } else {
      const transaction = await tx.aiCreditTransaction.create({
        data: {
          userId,
          creditPeriodId: period.id,
          featureKey,
          idempotencyKey,
          credits: required,
          status: "RESERVED",
        },
      });
      reservationId = transaction.id;
    }

    await tx.aiCreditAllocation.createMany({
      data: allocations.map((allocation) => ({
        transactionId: reservationId,
        source: allocation.source,
        creditPeriodId:
          allocation.source === "MONTHLY" ? allocation.creditPeriodId : null,
        creditPurchaseId:
          allocation.source === "PURCHASED"
            ? allocation.creditPurchaseId
            : null,
        credits: allocation.credits,
      })),
    });
    return {
      id: reservationId,
      periodId: period.id,
      duplicate: false,
      available: available - required,
      used:
        period.creditsUsed +
        purchases.reduce((total, purchase) => total + purchase.creditsUsed, 0),
      allowance: period.allowance,
      resetAt: period.periodEnd,
    };
  });
}

export async function consumeReservedCredits(
  userId: string,
  reservationId: string,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const reservation = await tx.aiCreditTransaction.findFirst({
      where: { id: reservationId, userId, status: "RESERVED" },
    });
    if (!reservation) return;

    const allocations = await tx.aiCreditAllocation.findMany({
      where: { transactionId: reservation.id },
    });
    if (
      allocations.reduce((total, allocation) => total + allocation.credits, 0) !==
      reservation.credits
    ) {
      throw new Error("The reserved credit allocations do not match the transaction.");
    }

    const settled = await tx.aiCreditTransaction.updateMany({
      where: { id: reservation.id, userId, status: "RESERVED" },
      data: { status: "CONSUMED", resolvedAt: new Date() },
    });
    if (settled.count !== 1) return;

    for (const allocation of allocations) {
      let result: { count: number };
      if (allocation.source === "MONTHLY") {
        if (!allocation.creditPeriodId) {
          throw new Error("A monthly credit allocation has no credit period.");
        }
        result = await tx.aiCreditPeriod.updateMany({
          where: {
            id: allocation.creditPeriodId,
            creditsReserved: { gte: allocation.credits },
          },
          data: {
            creditsReserved: { decrement: allocation.credits },
            creditsUsed: { increment: allocation.credits },
          },
        });
      } else {
        if (!allocation.creditPurchaseId) {
          throw new Error("A purchased credit allocation has no purchase.");
        }
        result = await tx.creditPackPurchase.updateMany({
          where: {
            id: allocation.creditPurchaseId,
            userId,
            creditsReserved: { gte: allocation.credits },
          },
          data: {
            creditsReserved: { decrement: allocation.credits },
            creditsUsed: { increment: allocation.credits },
          },
        });
      }
      if (result.count !== 1) {
        throw new Error("A reserved credit source changed before consumption.");
      }
    }
  });
}

export async function refundReservedCredits(
  userId: string,
  reservationId: string,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const reservation = await tx.aiCreditTransaction.findFirst({
      where: { id: reservationId, userId, status: "RESERVED" },
    });
    if (!reservation) return;

    const allocations = await tx.aiCreditAllocation.findMany({
      where: { transactionId: reservation.id },
    });
    if (
      allocations.reduce((total, allocation) => total + allocation.credits, 0) !==
      reservation.credits
    ) {
      throw new Error("The reserved credit allocations do not match the transaction.");
    }

    const refunded = await tx.aiCreditTransaction.updateMany({
      where: { id: reservation.id, userId, status: "RESERVED" },
      data: { status: "REFUNDED", resolvedAt: new Date() },
    });
    if (refunded.count !== 1) return;

    for (const allocation of allocations) {
      let result: { count: number };
      if (allocation.source === "MONTHLY") {
        if (!allocation.creditPeriodId) {
          throw new Error("A monthly credit allocation has no credit period.");
        }
        result = await tx.aiCreditPeriod.updateMany({
          where: {
            id: allocation.creditPeriodId,
            creditsReserved: { gte: allocation.credits },
          },
          data: { creditsReserved: { decrement: allocation.credits } },
        });
      } else {
        if (!allocation.creditPurchaseId) {
          throw new Error("A purchased credit allocation has no purchase.");
        }
        result = await tx.creditPackPurchase.updateMany({
          where: {
            id: allocation.creditPurchaseId,
            userId,
            creditsReserved: { gte: allocation.credits },
          },
          data: { creditsReserved: { decrement: allocation.credits } },
        });
      }
      if (result.count !== 1) {
        throw new Error("A reserved credit source changed before refund.");
      }
    }
  });
}
