import type { Metadata } from "next";
import Link from "next/link";
import { getActiveBillingPlans } from "@/app/lib/billing/catalog";
import PricingExperience from "./PricingExperience";
import BackButton from "@/app/components/navigation/BackButton";
import { getCheckoutPlanKey } from "@/app/lib/billing/pricing-flow";

type PricingSearchParams = Record<string, string | string[] | undefined>;

export const metadata: Metadata = {
  title: "Pricing",
  description: "ApplyCraft plan pricing and monthly AI credit allowances.",
};

export const dynamic = "force-dynamic";

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<PricingSearchParams>;
}) {
  const params = await searchParams;
  const initialPlanKey = getCheckoutPlanKey(params.plan);
  let plans;
  try {
    plans = await getActiveBillingPlans();
  } catch {
    plans = null;
  }

  return (
    <main className="mx-auto min-h-[70vh] max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
      <BackButton fallbackHref="/" label="Back to home" />
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--sky)]">
          A gentler start to your job search
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-[var(--brand-ink)] sm:text-5xl">
          Start free. Find your rhythm.
        </h1>
        <p className="mt-4 text-base leading-7 text-[var(--muted)]">
          Explore the tools at your own pace. No trial clock, no payment details to begin, and no pressure to upgrade.
        </p>
      </div>

      {plans === null ? (
        <p className="mt-10 text-center text-sm text-[var(--muted)]">
          We couldn&apos;t load plan details right now. Please try again in a little while.
        </p>
      ) : (
        <PricingExperience
          initialPlanKey={initialPlanKey}
          plans={plans.map((plan) => ({
            key: plan.key,
            name: plan.name,
            description: plan.description,
            billingInterval: plan.billingInterval,
            currency: plan.currency,
            priceMinor: plan.priceMinor,
            monthlyAiCredits: plan.monthlyAiCredits,
          }))}
        />
      )}

      <div className="mt-10 flex flex-col items-center gap-3 text-sm text-[var(--muted)] sm:flex-row sm:justify-center sm:gap-6">
        <span>Questions? Read the details whenever you&apos;re ready:</span>
        <div className="flex gap-5">
          <Link className="underline underline-offset-4 hover:text-[var(--brand-cobalt)]" href="/terms">Terms</Link>
          <Link className="underline underline-offset-4 hover:text-[var(--brand-cobalt)]" href="/privacy">Privacy</Link>
        </div>
      </div>
    </main>
  );
}
