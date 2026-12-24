"use client";

import Link from "next/link";
import { useState } from "react";
import {
  getCheckoutConfirmationPath,
  getCheckoutPlanKey,
  type CheckoutPlanKey,
} from "@/app/lib/billing/pricing-flow";

interface PricingPlan {
  key: string;
  name: string;
  description: string | null;
  billingInterval: "MONTHLY" | "YEARLY" | null;
  currency: string;
  priceMinor: number;
  monthlyAiCredits: number;
}

interface PricingExperienceProps {
  plans: PricingPlan[];
  initialPlanKey?: CheckoutPlanKey | null;
}

function formatPrice(priceMinor: number, currency: string) {
  const formatted = new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    maximumFractionDigits: 2,
  }).format(priceMinor / 100);
  return `CAD ${formatted}`;
}

function PlanCard({
  plan,
  highlighted = false,
  annualSavingsMinor = 0,
}: {
  plan: PricingPlan;
  highlighted?: boolean;
  annualSavingsMinor?: number;
}) {
  const isFree = plan.key === "FREE";
  const checkoutPlanKey = getCheckoutPlanKey(plan.key);

  return (
    <article
      className={`flex flex-col rounded-3xl border p-6 sm:p-7 ${
        highlighted
          ? "border-[var(--brand-cobalt)] bg-[var(--brand-soft-cobalt)] shadow-[var(--shadow-card)]"
          : "border-[var(--line)] bg-[var(--surface)]"
      }`}
    >
      {highlighted && (
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-[var(--brand-cobalt)]">
          Your selected billing option
        </p>
      )}
      {plan.billingInterval === "YEARLY" && annualSavingsMinor > 0 && (
        <p className="mt-2 inline-flex w-fit rounded-full bg-[var(--brand-soft-cobalt)] px-3 py-1 text-xs font-semibold text-[var(--brand-cobalt)]">
          Save {formatPrice(annualSavingsMinor, plan.currency)} over 12 monthly payments
        </p>
      )}
      <h2 className="text-xl font-semibold text-[var(--brand-ink)]">{plan.name}</h2>
      <p className="mt-2 min-h-12 text-sm leading-6 text-[var(--muted)]">
        {plan.description}
      </p>
      <p className="mt-5 text-4xl font-semibold tracking-tight text-[var(--brand-ink)]">
        {formatPrice(plan.priceMinor, plan.currency)}
      </p>
      <p className="mt-1 text-sm text-[var(--muted)]">
        {plan.billingInterval === "YEARLY"
          ? "billed yearly"
          : plan.billingInterval === "MONTHLY"
            ? "billed monthly"
            : "no payment"}
      </p>

      <div className="my-6 border-t border-[var(--line)]" />
      <ul className="space-y-3 text-sm text-[var(--foreground)]">
        <li className="flex gap-2"><span aria-hidden="true" className="text-[var(--success)]">✓</span>{plan.monthlyAiCredits} AI credits each month</li>
        <li className="flex gap-2"><span aria-hidden="true" className="text-[var(--success)]">✓</span>Job Tracker included</li>
        <li className="flex gap-2"><span aria-hidden="true" className="text-[var(--success)]">✓</span>Resume storage included</li>
        <li className="flex gap-2"><span aria-hidden="true" className="text-[var(--success)]">✓</span>No free-trial countdown</li>
      </ul>

      <div className="mt-auto pt-7">
        {isFree ? (
          <>
            <Link
              href="/sign-up"
              className="block rounded-xl bg-[var(--brand-cobalt)] px-5 py-3 text-center text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-cobalt-hover)]"
            >
              Get started for free
            </Link>
            <p className="mt-3 text-center text-xs text-[var(--muted)]">
              No card details needed to start.
            </p>
          </>
        ) : (
          checkoutPlanKey ? (
            <Link
              href={getCheckoutConfirmationPath(checkoutPlanKey)}
              className="block rounded-xl bg-[var(--brand-cobalt)] px-5 py-3 text-center text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-cobalt-hover)]"
            >
              Choose this Pro plan
            </Link>
          ) : (
            <p role="status" className="text-sm text-[var(--muted)]">
              This plan is not available for checkout right now.
            </p>
          )
        )}
      </div>
    </article>
  );
}

const faqs = [
  {
    question: "Can I try ApplyCraft without paying?",
    answer:
      "Yes. The Free plan costs CAD $0 and includes 5 AI credits each calendar month. There is no trial period or countdown.",
  },
  {
    question: "What happens to unused credits?",
    answer:
      "Unused monthly credits reset at the start of each UTC calendar month and do not roll over. Purchased credits do not expire, and monthly credits are used first.",
  },
  {
    question: "What uses an AI credit?",
    answer:
      "Resume tailoring uses 3 credits; ATS analysis and cover-letter generation use 2 each; bullet improvement and summary generation use 1 each. The Job Tracker does not use AI credits.",
  },
  {
    question: "Can I buy Pro right now?",
    answer:
      "Yes. Pro checkout is securely hosted by Dodo Payments. Your plan changes only after ApplyCraft verifies the subscription update.",
  },
];

export default function PricingExperience({
  plans,
  initialPlanKey,
}: PricingExperienceProps) {
  const [interval, setInterval] = useState<"MONTHLY" | "YEARLY">(
    initialPlanKey === "PRO_ANNUAL" ? "YEARLY" : "MONTHLY",
  );
  const freePlan = plans.find((plan) => plan.key === "FREE");
  const monthlyPlan = plans.find((plan) => plan.key === "PRO_MONTHLY");
  const annualPlan = plans.find((plan) => plan.key === "PRO_ANNUAL");
  const selectedPro = interval === "MONTHLY" ? monthlyPlan : annualPlan;
  const annualSavingsMinor =
    monthlyPlan && annualPlan
      ? monthlyPlan.priceMinor * 12 - annualPlan.priceMinor
      : 0;

  if (!freePlan || !selectedPro) {
    return (
      <div className="mt-10 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-7 text-center">
        <h2 className="font-semibold text-[var(--brand-ink)]">Plans are temporarily unavailable</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">
          We couldn&apos;t load the current plan details. Please check back soon.
        </p>
      </div>
    );
  }

  return (
    <>
      <section className="mt-9 flex flex-col items-center">
        <p className="text-sm font-medium text-[var(--brand-ink)]">Choose the billing view that suits you</p>
        <div
          className="mt-3 inline-flex rounded-full border border-[var(--line)] bg-[var(--surface)] p-1"
          aria-label="Choose a Pro billing interval"
        >
          {(["MONTHLY", "YEARLY"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={interval === option}
              onClick={() => setInterval(option)}
              className={`rounded-full px-4 py-2 text-sm font-medium transition-colors focus-visible:outline ${
                interval === option
                  ? "bg-[var(--brand-cobalt)] text-white"
                  : "text-[var(--muted)] hover:text-[var(--brand-ink)]"
              }`}
            >
              {option === "MONTHLY" ? "Monthly" : "Annual"}
            </button>
          ))}
        </div>
      </section>

      <div className="mt-7 grid items-stretch gap-5 md:grid-cols-2">
        <PlanCard plan={freePlan} />
        <PlanCard
          plan={selectedPro}
          highlighted
          annualSavingsMinor={annualSavingsMinor}
        />
      </div>

      <section className="mt-12 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand-cobalt)]">
            No guesswork
          </p>
          <h2 className="mt-2 text-2xl font-semibold text-[var(--brand-ink)]">
            See what credits cover
          </h2>
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
            Credits are used only for AI tools. Saving applications in your Job Tracker is included on both plans.
          </p>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            ["Tailor a resume", "3 credits"],
            ["Check ATS match", "2 credits"],
            ["Create a cover letter", "2 credits"],
            ["Improve a bullet", "1 credit"],
            ["Write a resume summary", "1 credit"],
          ].map(([label, cost]) => (
            <div key={label} className="rounded-2xl bg-[var(--brand-warm-white)] p-4">
              <p className="text-sm font-medium text-[var(--brand-ink)]">{label}</p>
              <p className="mt-2 text-xs text-[var(--muted)]">{cost} per generation</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-12 max-w-3xl">
        <h2 className="text-center text-2xl font-semibold text-[var(--brand-ink)]">
          A few quick answers
        </h2>
        <div className="mt-5 divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-5">
          {faqs.map((faq) => (
            <details key={faq.question} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium text-[var(--brand-ink)]">
                {faq.question}
                <span aria-hidden="true" className="text-lg text-[var(--muted)] group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 pr-7 text-sm leading-6 text-[var(--muted)]">{faq.answer}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
