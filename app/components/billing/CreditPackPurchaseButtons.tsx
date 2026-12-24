"use client";

import { useState } from "react";

interface CreditPack {
  key: string;
  name: string;
  credits: number;
  priceMinor: number;
  currency: string;
}

function formatPrice(priceMinor: number, currency: string): string {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(priceMinor / 100);
}

export default function CreditPackPurchaseButtons({
  packs,
}: {
  packs: CreditPack[];
}) {
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function startCheckout(productKey: string) {
    setPendingKey(productKey);
    setError(null);
    try {
      const response = await fetch("/api/billing/credit-packs/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ productKey }),
      });
      const data: unknown = await response.json();
      const checkoutUrl =
        typeof data === "object" &&
        data !== null &&
        "checkoutUrl" in data &&
        typeof data.checkoutUrl === "string"
          ? data.checkoutUrl
          : null;
      if (!response.ok || !checkoutUrl) {
        const message =
          typeof data === "object" &&
          data !== null &&
          "error" in data &&
          typeof data.error === "string"
            ? data.error
            : "Checkout could not start. Please try again.";
        throw new Error(message);
      }
      window.location.assign(checkoutUrl);
    } catch (checkoutError) {
      setError(
        checkoutError instanceof Error
          ? checkoutError.message
          : "Checkout could not start. Please try again.",
      );
      setPendingKey(null);
    }
  }

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-3">
        {packs.map((pack) => (
          <article
            key={pack.key}
            className="flex flex-col rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4"
          >
            <h3 className="font-semibold text-[var(--brand-ink)]">{pack.name}</h3>
            <p className="mt-1 text-sm text-[var(--muted)]">
              {pack.credits} non-expiring credits
            </p>
            <p className="mt-3 text-lg font-semibold text-[var(--brand-ink)]">
              {formatPrice(pack.priceMinor, pack.currency)}
            </p>
            <button
              type="button"
              onClick={() => void startCheckout(pack.key)}
              disabled={pendingKey !== null}
              className="mt-4 rounded-xl bg-[var(--brand-cobalt)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-cobalt-hover)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {pendingKey === pack.key ? "Starting checkout…" : "Buy credits"}
            </button>
          </article>
        ))}
      </div>
      {pendingKey && (
        <p className="mt-3 text-sm text-[var(--muted)]" role="status">
          You will continue to secure checkout hosted by Dodo Payments.
        </p>
      )}
      {error && (
        <p className="mt-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
