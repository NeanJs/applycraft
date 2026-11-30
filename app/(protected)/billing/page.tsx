import type { Metadata } from "next";
import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { syncUser } from "@/app/lib/sync-user";
import { getUserEntitlements } from "@/app/lib/billing/entitlements";
import { getCreditStatus } from "@/app/lib/billing/credits";
import { prisma } from "@/app/lib/prisma";
import BackButton from "@/app/components/navigation/BackButton";

export const metadata: Metadata = { title: "Billing" };

export default async function BillingPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  const dbUser = await syncUser();
  if (!dbUser) redirect("/sign-in");

  const [entitlements, credits] = await Promise.all([
    getUserEntitlements(dbUser.id),
    getCreditStatus(dbUser.id),
  ]);
  const subscription = await prisma.subscription.findFirst({
    where: { userId: dbUser.id, status: { in: ["ACTIVE", "CANCELED"] } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      billingInterval: true,
      status: true,
      currentPeriodStart: true,
      currentPeriodEnd: true,
      cancelAtPeriodEnd: true,
      endedAt: true,
    },
  });
  const creditUsage = Math.min(
    100,
    Math.round(((credits.used + credits.reserved) / Math.max(1, credits.allowance)) * 100),
  );
  const statusLabel =
    entitlements.state === "NO_SUBSCRIPTION"
      ? "Free plan"
      : entitlements.state === "ACTIVE"
        ? "Active"
        : entitlements.state === "CANCELED"
          ? "Ending soon"
          : entitlements.state === "PAST_DUE"
            ? "Needs attention"
            : entitlements.state === "EXPIRED"
              ? "Ended"
              : "Free plan";

  return (
    <main className="mx-auto max-w-5xl px-5 py-8 sm:px-8 sm:py-12">
      <div className="mb-5">
        <BackButton fallbackHref="/dashboard" label="Back to workspace" />
      </div>
      <header className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand-cobalt)]">
          Your account
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--brand-ink)] sm:text-4xl">
          Plan &amp; credits
        </h1>
        <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
          A clear view of what you have available. There are no surprise charges here.
        </p>
      </header>

      <div className="mt-7 grid items-start gap-5 lg:grid-cols-[0.9fr_1.1fr]">
        <section className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm text-[var(--muted)]">Your current plan</p>
              <h2 className="mt-1 text-2xl font-semibold text-[var(--brand-ink)]">
                {entitlements.planKey === "PRO" ? "Pro" : "Free"}
              </h2>
            </div>
            <span className="rounded-full bg-[var(--brand-soft-cobalt)] px-3 py-1 text-xs font-medium text-[var(--brand-cobalt)]">
              {statusLabel}
            </span>
          </div>
          {subscription && entitlements.planKey === "PRO" ? (
            <div className="mt-5 space-y-2 rounded-2xl bg-[var(--brand-warm-white)] p-4 text-sm">
              <p className="text-[var(--brand-ink)]">
                {subscription.billingInterval === "YEARLY" ? "Annual" : "Monthly"} billing
              </p>
              <p className="text-[var(--muted)]">
                Current paid period ends{" "}
                {subscription.currentPeriodEnd?.toLocaleDateString("en-CA") ?? "on the date shown by your provider"}.
              </p>
              {subscription.cancelAtPeriodEnd && (
                <p className="text-[var(--muted)]">
                  Your Pro access continues until the end of this paid period.
                </p>
              )}
            </div>
          ) : (
            <p className="mt-4 text-sm leading-6 text-[var(--muted)]">
              Your Free plan includes the Job Tracker and {credits.allowance} AI credits each month.
            </p>
          )}
          <div className="mt-6 rounded-2xl border border-[var(--line)] p-4">
            <p className="text-sm font-medium text-[var(--brand-ink)]">
              Paid plans aren&apos;t available just yet
            </p>
            <p className="mt-1 text-sm leading-6 text-[var(--muted)]">
              Checkout is not enabled, so this page will never charge you. You can keep using Free.
            </p>
            <Link
              href="/pricing"
              className="mt-3 inline-flex text-sm font-medium text-[var(--brand-cobalt)] underline underline-offset-4 hover:text-[var(--brand-cobalt-hover)]"
            >
              See plan details
            </Link>
          </div>
        </section>

        <section className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-7">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-sm text-[var(--muted)]">AI credits this month</p>
              <p className="mt-1 text-3xl font-semibold text-[var(--brand-ink)]">
                {credits.available}
                <span className="ml-2 text-base font-normal text-[var(--muted)]">
                  of {credits.allowance} left
                </span>
              </p>
            </div>
            <p className="text-sm text-[var(--muted)]">
              Refreshes {credits.resetAt.toLocaleDateString("en-CA")}
            </p>
          </div>
          <div
            className="mt-5 h-2.5 overflow-hidden rounded-full bg-[var(--brand-warm-white)]"
            role="progressbar"
            aria-label="Monthly AI credits used or reserved"
            aria-valuemin={0}
            aria-valuemax={credits.allowance}
            aria-valuenow={Math.min(credits.allowance, credits.used + credits.reserved)}
          >
            <div
              className="h-full rounded-full bg-[var(--brand-cobalt)] transition-[width]"
              style={{ width: `${creditUsage}%` }}
            />
          </div>
          <div className="mt-3 flex justify-between text-xs text-[var(--muted)]">
            <span>{credits.used} used</span>
            {credits.reserved > 0 && <span>{credits.reserved} in progress</span>}
          </div>
          <details className="group mt-6 rounded-2xl border border-[var(--line)] p-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium text-[var(--brand-ink)]">
              How do credits work?
              <span aria-hidden="true" className="text-lg text-[var(--muted)] group-open:rotate-45">+</span>
            </summary>
            <ul className="mt-3 space-y-2 text-sm text-[var(--muted)]">
              <li className="flex justify-between gap-4"><span>Resume tailoring</span><span>3 credits</span></li>
              <li className="flex justify-between gap-4"><span>ATS analysis</span><span>2 credits</span></li>
              <li className="flex justify-between gap-4"><span>Cover letter</span><span>2 credits</span></li>
              <li className="flex justify-between gap-4"><span>Bullet improvement</span><span>1 credit</span></li>
              <li className="flex justify-between gap-4"><span>Resume summary</span><span>1 credit</span></li>
            </ul>
            <p className="mt-3 text-xs leading-5 text-[var(--muted)]">
              Unused credits reset monthly and don&apos;t roll over. Your Job Tracker doesn&apos;t use credits.
            </p>
          </details>
        </section>
      </div>

      <p className="mt-6 text-center text-xs leading-5 text-[var(--muted)]">
        No invoices or payment methods are shown because paid checkout is not active.
      </p>
    </main>
  );
}
