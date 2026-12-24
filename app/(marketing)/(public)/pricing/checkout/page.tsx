import type { Metadata } from "next";
import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { notFound, redirect } from "next/navigation";
import CheckoutConfirmationAction from "@/app/components/billing/CheckoutConfirmationAction";
import { getUserEntitlements } from "@/app/lib/billing/entitlements";
import { getBillingPlan } from "@/app/lib/billing/catalog";
import {
  getAuthPageHref,
  getCheckoutConfirmationPath,
  getCheckoutPlanKey,
  getPricingPlanPath,
} from "@/app/lib/billing/pricing-flow";
import { syncUser } from "@/app/lib/sync-user";

type CheckoutSearchParams = Record<string, string | string[] | undefined>;

export const metadata: Metadata = {
  title: "Confirm your Pro plan",
  description: "Review your Pro plan details before continuing to secure checkout.",
};

function formatPrice(priceMinor: number, currency: string): string {
  const formatted = new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(priceMinor / 100);
  return `${currency} ${formatted}`;
}

export default async function CheckoutConfirmationPage({
  searchParams,
}: {
  searchParams: Promise<CheckoutSearchParams>;
}) {
  const params = await searchParams;
  const planKey = getCheckoutPlanKey(params.plan);
  if (!planKey) notFound();

  const plan = await getBillingPlan(planKey);
  const expectedInterval = planKey === "PRO_MONTHLY" ? "MONTHLY" : "YEARLY";
  if (!plan || plan.billingInterval !== expectedInterval) notFound();

  const confirmationPath = getCheckoutConfirmationPath(planKey);
  const { userId } = await auth();
  if (!userId) redirect(getAuthPageHref("sign-up", confirmationPath));

  const dbUser = await syncUser();
  const entitlements = dbUser ? await getUserEntitlements(dbUser.id) : null;
  const price = formatPrice(plan.priceMinor, plan.currency);
  const billingLabel = plan.billingInterval === "YEARLY" ? "annually" : "monthly";
  const renewalLabel = plan.billingInterval === "YEARLY" ? "year" : "month";
  const wasCancelled = params.checkout === "cancelled";

  return (
    <main className="mx-auto min-h-[70vh] max-w-3xl px-5 py-8 sm:px-8 sm:py-12">
      <Link
        href={getPricingPlanPath(planKey)}
        className="text-sm font-medium text-[var(--muted)] underline underline-offset-4 hover:text-[var(--brand-cobalt)]"
      >
        Back to pricing and change plan
      </Link>

      <section className="mt-7 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-9">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand-cobalt)]">
          Checkout confirmation
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--brand-ink)] sm:text-4xl">
          Review your {plan.name} plan
        </h1>
        <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
          You won&apos;t be charged until you continue and complete payment on Dodo Payments.
        </p>

        {wasCancelled && (
          <p
            role="status"
            className="mt-5 rounded-2xl bg-[var(--brand-soft-cobalt)] p-4 text-sm leading-6 text-[var(--brand-ink)]"
          >
            Checkout was canceled before payment was completed. You can review the plan again or safely restart checkout below.
          </p>
        )}

        <dl className="mt-7 divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] px-4 sm:px-6">
          <div className="flex flex-wrap justify-between gap-2 py-4">
            <dt className="text-sm text-[var(--muted)]">Selected plan</dt>
            <dd className="text-sm font-semibold text-[var(--brand-ink)]">{plan.name}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2 py-4">
            <dt className="text-sm text-[var(--muted)]">Price and interval</dt>
            <dd className="text-sm font-semibold text-[var(--brand-ink)]">
              {price} / {plan.billingInterval === "YEARLY" ? "year" : "month"}
            </dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2 py-4">
            <dt className="text-sm text-[var(--muted)]">AI credits</dt>
            <dd className="text-sm font-semibold text-[var(--brand-ink)]">
              {plan.monthlyAiCredits} each month
            </dd>
          </div>
        </dl>

        <p className="mt-5 text-sm leading-6 text-[var(--muted)]">
          Your subscription renews {billingLabel} at {price} per {renewalLabel} until canceled. AI credits refresh monthly; unused credits do not roll over. Payment details are handled by Dodo Payments.
        </p>

        <div className="mt-7">
          {entitlements?.planKey === "PRO" ? (
            <div className="rounded-2xl bg-[var(--brand-warm-white)] p-5">
              <p className="font-semibold text-[var(--brand-ink)]">
                You already have Pro.
              </p>
              <Link
                href="/billing"
                className="mt-3 inline-flex rounded-xl bg-[var(--brand-cobalt)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-cobalt-hover)]"
              >
                Manage Subscription
              </Link>
            </div>
          ) : !dbUser ? (
            <p role="alert" className="text-sm leading-6 text-red-700">
              We couldn&apos;t verify your ApplyCraft account, so checkout is unavailable.{" "}
              <Link
                href={getAuthPageHref("sign-in", confirmationPath)}
                className="font-semibold underline underline-offset-4"
              >
                Sign in again
              </Link>
              .
            </p>
          ) : (
            <CheckoutConfirmationAction
              planKey={planKey}
              returnPath={confirmationPath}
            />
          )}
        </div>
      </section>
    </main>
  );
}
