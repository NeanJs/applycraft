import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/app/lib/prisma";
import { getUserEntitlements } from "./entitlements";
import { CREDIT_COSTS, type CreditFeatureKey } from "./plans";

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
  resetAt: Date;
  periodStart: Date;
}

function calendarPeriod(now: Date) {
  const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const periodEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return { periodStart, periodEnd };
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

  const key = subscription.billingInterval === "YEARLY"
    ? "PRO_ANNUAL"
    : "PRO_MONTHLY";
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
  const { periodStart, periodEnd } = calendarPeriod(now);
  const { planKey, allowance } = await resolveAllowance(userId, now);

  const period = await prisma.aiCreditPeriod.upsert({
    where: { userId_periodStart: { userId, periodStart } },
    create: { userId, periodStart, periodEnd, planKey, allowance },
    update: { periodEnd, planKey, allowance },
    select: {
      allowance: true,
      creditsUsed: true,
      creditsReserved: true,
    },
  });

  return {
    planKey,
    allowance: period.allowance,
    used: period.creditsUsed,
    reserved: period.creditsReserved,
    available: Math.max(
      0,
      period.allowance - period.creditsUsed - period.creditsReserved,
    ),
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
  const { periodStart, periodEnd } = calendarPeriod(now);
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

    if (existing?.status === "CONSUMED" || existing?.status === "RESERVED") {
      return {
        id: existing.id,
        periodId: period.id,
        duplicate: true,
        available: Math.max(
          0,
          period.allowance - period.creditsUsed - period.creditsReserved,
        ),
        used: period.creditsUsed,
        allowance: period.allowance,
        resetAt: period.periodEnd,
      };
    }

    if (existing?.status === "REFUNDED") {
      if (period.allowance - period.creditsUsed - period.creditsReserved < required) {
        throw new InsufficientCreditsError(
          Math.max(0, period.allowance - period.creditsUsed - period.creditsReserved),
          required,
          period.periodEnd,
        );
      }
      await tx.aiCreditTransaction.update({
        where: { id: existing.id },
        data: { status: "RESERVED", resolvedAt: null, featureKey, credits: required },
      });
      await tx.aiCreditPeriod.update({
        where: { id: period.id },
        data: { creditsReserved: { increment: required } },
      });
      const refreshed = await tx.aiCreditPeriod.findUniqueOrThrow({
        where: { id: period.id },
      });
      return {
        id: existing.id,
        periodId: period.id,
        duplicate: false,
        available: Math.max(
          0,
          refreshed.allowance - refreshed.creditsUsed - refreshed.creditsReserved,
        ),
        used: refreshed.creditsUsed,
        allowance: refreshed.allowance,
        resetAt: refreshed.periodEnd,
      };
    }

    if (period.allowance - period.creditsUsed - period.creditsReserved < required) {
      throw new InsufficientCreditsError(
        Math.max(0, period.allowance - period.creditsUsed - period.creditsReserved),
        required,
        period.periodEnd,
      );
    }

    const updated = await tx.aiCreditPeriod.updateMany({
      where: {
        id: period.id,
        creditsUsed: period.creditsUsed,
        creditsReserved: period.creditsReserved,
      },
      data: { creditsReserved: { increment: required } },
    });
    if (updated.count !== 1) {
      throw new Error("The AI credit period changed while reserving credits.");
    }

    let transaction;
    try {
      transaction = await tx.aiCreditTransaction.create({
        data: {
          userId,
          creditPeriodId: period.id,
          featureKey,
          idempotencyKey,
          credits: required,
          status: "RESERVED",
        },
      });
    } catch (error) {
      await tx.aiCreditPeriod.update({
        where: { id: period.id },
        data: { creditsReserved: { decrement: required } },
      });
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new Error("A concurrent credit reservation won this request.");
      }
      throw error;
    }

    const refreshed = await tx.aiCreditPeriod.findUniqueOrThrow({
      where: { id: period.id },
    });
    return {
      id: transaction.id,
      periodId: period.id,
      duplicate: false,
      available: Math.max(
        0,
        refreshed.allowance - refreshed.creditsUsed - refreshed.creditsReserved,
      ),
      used: refreshed.creditsUsed,
      allowance: refreshed.allowance,
      resetAt: refreshed.periodEnd,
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

    await tx.aiCreditTransaction.update({
      where: { id: reservation.id },
      data: { status: "CONSUMED", resolvedAt: new Date() },
    });
    await tx.aiCreditPeriod.update({
      where: { id: reservation.creditPeriodId },
      data: {
        creditsReserved: { decrement: reservation.credits },
        creditsUsed: { increment: reservation.credits },
      },
    });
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

    await tx.aiCreditTransaction.update({
      where: { id: reservation.id },
      data: { status: "REFUNDED", resolvedAt: new Date() },
    });
    await tx.aiCreditPeriod.update({
      where: { id: reservation.creditPeriodId },
      data: { creditsReserved: { decrement: reservation.credits } },
    });
  });
}
