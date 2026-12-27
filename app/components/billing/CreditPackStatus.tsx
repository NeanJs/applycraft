"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type PurchaseStatus =
  | "PENDING"
  | "PAID"
  | "FAILED"
  | "CANCELED"
  | "REFUNDED"
  | "DISPUTED"
  | "RECONCILIATION_REQUIRED";

const terminalStatuses = new Set<PurchaseStatus>([
  "PAID",
  "FAILED",
  "CANCELED",
  "REFUNDED",
  "DISPUTED",
  "RECONCILIATION_REQUIRED",
]);

function isPurchaseStatus(value: string): value is PurchaseStatus {
  return (
    value === "PENDING" ||
    value === "PAID" ||
    value === "FAILED" ||
    value === "CANCELED" ||
    value === "REFUNDED" ||
    value === "DISPUTED" ||
    value === "RECONCILIATION_REQUIRED"
  );
}

export default function CreditPackStatus({
  purchaseId,
  initialStatus,
  checkoutCancelled = false,
}: {
  purchaseId: string;
  initialStatus: PurchaseStatus;
  checkoutCancelled?: boolean;
}) {
  const [status, setStatus] = useState(initialStatus);
  const [refreshError, setRefreshError] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (!checkoutCancelled || status !== "PENDING") return;

    let active = true;
    const markCanceled = async () => {
      try {
        const response = await fetch(
          `/api/billing/credit-packs/${encodeURIComponent(purchaseId)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "cancel" }),
          },
        );
        const result: unknown = await response.json();
        if (
          !response.ok ||
          typeof result !== "object" ||
          result === null ||
          !("status" in result) ||
          typeof result.status !== "string" ||
          !isPurchaseStatus(result.status)
        ) {
          throw new Error("Cancellation status update failed.");
        }
        if (!active) return;
        setStatus(result.status);
        setRefreshError(false);
        router.refresh();
      } catch {
        if (active) setRefreshError(true);
      }
    };

    void markCanceled();
    return () => {
      active = false;
    };
  }, [checkoutCancelled, purchaseId, router, status]);

  useEffect(() => {
    if (terminalStatuses.has(status)) return;

    let active = true;
    let timeout: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      try {
        const response = await fetch(
          `/api/billing/credit-packs/${encodeURIComponent(purchaseId)}`,
          { cache: "no-store" },
        );
        if (!response.ok) throw new Error("Status refresh failed.");
        const result: unknown = await response.json();
        if (
          typeof result !== "object" ||
          result === null ||
          !("status" in result) ||
          typeof result.status !== "string" ||
          !isPurchaseStatus(result.status)
        ) {
          throw new Error("Invalid purchase status response.");
        }
        if (!active) return;
        const nextStatus = result.status;
        setStatus(nextStatus);
        setRefreshError(false);
        if (nextStatus === "PAID") router.refresh();
        if (!terminalStatuses.has(nextStatus)) {
          timeout = setTimeout(() => void refresh(), 2500);
        }
      } catch {
        if (!active) return;
        setRefreshError(true);
      }
    };

    timeout = setTimeout(() => void refresh(), 1500);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [purchaseId, router, status]);

  const message =
    status === "PAID"
      ? "Payment confirmed. Your purchased credits are available."
      : status === "PENDING"
        ? "Payment confirmation is still processing. Credits are added only after Dodo confirms payment."
        : status === "FAILED"
          ? "Payment failed. No credits were added."
          : status === "CANCELED"
            ? "Checkout was canceled. No credits were added."
            : status === "REFUNDED"
              ? "This credit-pack purchase was refunded."
              : status === "DISPUTED"
                ? "This payment is under dispute, so its credits are temporarily unavailable."
                : "This payment needs review. Its credits are not available yet.";

  return (
    <div
      className="mt-5 rounded-2xl bg-[var(--brand-soft-cobalt)] p-4 text-sm leading-6 text-[var(--brand-ink)]"
      role="status"
    >
      <p>{message}</p>
      {refreshError && status === "PENDING" && (
        <p className="mt-1 text-[var(--muted)]">
          {checkoutCancelled
            ? "We couldn&apos;t update the canceled checkout. Reload this page to check again."
            : "We couldn&apos;t refresh the payment status. Reload this page to check again."}
        </p>
      )}
    </div>
  );
}
