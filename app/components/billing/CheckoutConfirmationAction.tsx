"use client";

import Link from "next/link";
import { useState } from "react";
import {
  getAuthPageHref,
  type CheckoutPlanKey,
} from "@/app/lib/billing/pricing-flow";

export default function CheckoutConfirmationAction({
  planKey,
  returnPath,
}: {
  planKey: CheckoutPlanKey;
  returnPath: string;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alreadyPro, setAlreadyPro] = useState(false);

  async function continueToCheckout() {
    setPending(true);
    setError(null);
    setAlreadyPro(false);

    try {
      const response = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planKey }),
      });
      const payload: unknown = await response.json();
      const result =
        typeof payload === "object" && payload !== null
          ? payload
          : null;
      const checkoutUrl =
        result && "checkoutUrl" in result && typeof result.checkoutUrl === "string"
          ? result.checkoutUrl
          : null;
      const message =
        result && "error" in result && typeof result.error === "string"
          ? result.error
          : null;

      if (response.status === 401) {
        window.location.assign(getAuthPageHref("sign-in", returnPath));
        return;
      }
      if (response.status === 409) setAlreadyPro(true);
      if (!response.ok || !checkoutUrl) {
        throw new Error(message ?? "Unable to start checkout. Please try again.");
      }

      window.location.assign(checkoutUrl);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Unable to start checkout. Please try again.",
      );
      setPending(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={continueToCheckout}
        disabled={pending}
        className="w-full rounded-xl bg-[var(--brand-cobalt)] px-5 py-3 text-center text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-cobalt-hover)] disabled:cursor-wait disabled:opacity-60"
      >
        {pending ? "Preparing secure checkout…" : "Continue to Secure Checkout"}
      </button>
      {error && (
        <p role="alert" className="mt-3 text-sm leading-6 text-red-700">
          {error}{" "}
          {alreadyPro && (
            <Link className="font-semibold underline underline-offset-4" href="/billing">
              Manage Subscription
            </Link>
          )}
        </p>
      )}
    </div>
  );
}
