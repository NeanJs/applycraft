export type CreditAllocation =
  | {
      source: "MONTHLY";
      creditPeriodId: string;
      credits: number;
    }
  | {
      source: "PURCHASED";
      creditPurchaseId: string;
      credits: number;
    };

export interface PurchasedCreditSource {
  id: string;
  available: number;
}

export function planCreditAllocations(
  required: number,
  monthlyAvailable: number,
  monthlyPeriodId: string,
  purchases: readonly PurchasedCreditSource[],
): CreditAllocation[] | null {
  if (!Number.isSafeInteger(required) || required <= 0) return null;
  if (
    !Number.isSafeInteger(monthlyAvailable) ||
    monthlyAvailable < 0 ||
    !monthlyPeriodId
  ) {
    return null;
  }

  let remaining = required;
  const allocations: CreditAllocation[] = [];

  const monthlyCredits = Math.min(monthlyAvailable, remaining);
  if (monthlyCredits > 0) {
    allocations.push({
      source: "MONTHLY",
      creditPeriodId: monthlyPeriodId,
      credits: monthlyCredits,
    });
    remaining -= monthlyCredits;
  }

  for (const purchase of purchases) {
    if (remaining === 0) break;
    if (!Number.isSafeInteger(purchase.available) || purchase.available <= 0) {
      continue;
    }
    const credits = Math.min(purchase.available, remaining);
    allocations.push({
      source: "PURCHASED",
      creditPurchaseId: purchase.id,
      credits,
    });
    remaining -= credits;
  }

  return remaining === 0 ? allocations : null;
}
