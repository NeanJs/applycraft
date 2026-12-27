"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  getBillingReturnContent,
  type BillingReturnState,
} from "@/app/lib/billing/billing-return-state";

export default function BillingReturnStatus() {
  const [state, setState] = useState<BillingReturnState>("checking");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function checkStatus() {
      try {
        const response = await fetch("/api/billing/status", {
          cache: "no-store",
        });
        if (!response.ok) throw new Error("Unable to check billing status.");
        const result: { confirmed?: boolean } = await response.json();
        if (!active) return;

        if (result.confirmed) {
          setState("confirmed");
          return;
        }
        if (attempt >= 14) {
          setState("pending");
          return;
        }
        setAttempt((current) => current + 1);
        timer = setTimeout(checkStatus, 2000);
      } catch {
        if (active) setState("error");
      }
    }

    void checkStatus();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [attempt]);

  const content = getBillingReturnContent(state);

  return (
    <section className="w-full rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-7 text-center sm:p-10">
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand-cobalt)]">
        Billing update
      </p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[var(--brand-ink)]">
        {content.title}
      </h1>
      <p className="mx-auto mt-4 max-w-lg text-sm leading-6 text-[var(--muted)]">
        {content.description}
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <Link
          href="/billing"
          className="rounded-xl bg-[var(--brand-cobalt)] px-5 py-3 text-sm font-semibold text-white hover:bg-[var(--brand-cobalt-hover)]"
        >
          View billing
        </Link>
        {content.showRetry && (
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-xl border border-[var(--line)] px-5 py-3 text-sm font-semibold text-[var(--brand-ink)]"
          >
            Check again
          </button>
        )}
      </div>
    </section>
  );
}
