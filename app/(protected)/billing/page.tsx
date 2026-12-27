import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { syncUser } from "@/app/lib/sync-user";
import { getCreditStatus } from "@/app/lib/billing/credits";
import { prisma } from "@/app/lib/prisma";
import BackButton from "@/app/components/navigation/BackButton";
import CreditPackPurchaseButtons from "@/app/components/billing/CreditPackPurchaseButtons";
import CreditPackStatus from "@/app/components/billing/CreditPackStatus";
import AccountSyncNotice from "@/app/components/workspace/AccountSyncNotice";
import {
  getDodoCreditPackDetails,
  type DodoCreditPackKey,
} from "@/app/lib/billing/dodo-client";

export const metadata: Metadata = { title: "Billing" };

type BillingSearchParams = {
  purchaseId?: string | string[];
  checkout?: string | string[];
};

function isDodoCreditPackKey(value: string): value is DodoCreditPackKey {
  return value === "starter" || value === "plus" || value === "pro";
}

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<BillingSearchParams>;
}) {
  const params = await searchParams;
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  const dbUser = await syncUser();
  if (!dbUser) return <AccountSyncNotice />;

  const purchaseId =
    typeof params.purchaseId === "string" ? params.purchaseId : null;
  const [credits, creditPurchases, creditTransactions, checkoutPurchase] = await Promise.all([
    getCreditStatus(dbUser.id),
    prisma.creditPackPurchase.findMany({
      where: { userId: dbUser.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 8,
      select: {
        id: true,
        productKey: true,
        creditsGranted: true,
        amountMinor: true,
        currency: true,
        status: true,
        createdAt: true,
      },
    }),
    prisma.aiCreditTransaction.findMany({
      where: { userId: dbUser.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 8,
      select: {
        id: true,
        featureKey: true,
        credits: true,
        status: true,
        createdAt: true,
        allocations: { select: { source: true, credits: true } },
      },
    }),
    purchaseId
      ? prisma.creditPackPurchase.findFirst({
          where: { id: purchaseId, userId: dbUser.id },
          select: { id: true, status: true },
        })
      : Promise.resolve(null),
  ]);
  const creditUsage = Math.min(
    100,
    Math.round(((credits.monthlyUsed + credits.monthlyReserved) / Math.max(1, credits.allowance)) * 100),
  );
  const creditPacks = (["starter", "plus", "pro"] as const).map((key) =>
    getDodoCreditPackDetails(key),
  );
  const creditPackNames: Record<DodoCreditPackKey, string> = {
    starter: "Starter",
    plus: "Plus",
    pro: "Pro",
  };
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
          Credits &amp; purchases
        </h1>
        <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
          Check your available balance and purchase one-time credit packs when you need them.
        </p>
      </header>

      {checkoutPurchase && (
        <CreditPackStatus
          purchaseId={checkoutPurchase.id}
          initialStatus={checkoutPurchase.status}
          checkoutCancelled={params.checkout === "cancelled"}
        />
      )}
      {params.checkout === "cancelled" && !checkoutPurchase && (
        <p
          className="mt-5 rounded-2xl bg-[var(--brand-soft-cobalt)] p-4 text-sm text-[var(--brand-ink)]"
          role="status"
        >
          Checkout was canceled. No credits were added.
        </p>
      )}

      <div className="mt-7">
        <section className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-7">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-sm text-[var(--muted)]">AI credits available</p>
              <p className="mt-1 text-3xl font-semibold text-[var(--brand-ink)]">
                {credits.available}
                <span className="ml-2 text-base font-normal text-[var(--muted)]">
                  total
                </span>
              </p>
            </div>
            <p className="text-sm text-[var(--muted)]">
              Included credits reset {credits.resetAt.toLocaleDateString("en-CA")}
            </p>
          </div>
          <div
            className="mt-5 h-2.5 overflow-hidden rounded-full bg-[var(--brand-warm-white)]"
            role="progressbar"
            aria-label="Included AI credits used or reserved"
            aria-valuemin={0}
            aria-valuemax={credits.allowance}
            aria-valuenow={Math.min(
              credits.allowance,
              credits.monthlyUsed + credits.monthlyReserved,
            )}
          >
            <div
              className="h-full rounded-full bg-[var(--brand-cobalt)] transition-[width]"
              style={{ width: `${creditUsage}%` }}
            />
          </div>
          <div className="mt-3 flex justify-between text-xs text-[var(--muted)]">
            <span>{credits.monthlyUsed} included used</span>
            {credits.monthlyReserved > 0 && (
              <span>{credits.monthlyReserved} in progress</span>
            )}
          </div>
          <dl className="mt-5 grid gap-2 rounded-2xl bg-[var(--brand-warm-white)] p-4 text-sm sm:grid-cols-2">
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--muted)]">Included credits left</dt>
              <dd className="font-semibold text-[var(--brand-ink)]">
                {credits.monthlyAvailable}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--muted)]">Purchased credits left</dt>
              <dd className="font-semibold text-[var(--brand-ink)]">
                {credits.purchasedAvailable}
              </dd>
            </div>
          </dl>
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
              Included credits reset on the date shown and don&apos;t roll over. Purchased credits do not expire. Your Job Tracker doesn&apos;t use credits.
            </p>
          </details>
        </section>
      </div>

      <section className="mt-7 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-7">
        <div className="mb-5 max-w-2xl">
          <h2 className="text-xl font-semibold text-[var(--brand-ink)]">
            Buy credit packs
          </h2>
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
            Included credits are used first. Purchased credits do not expire and are only added after Dodo confirms payment.
          </p>
        </div>
        <CreditPackPurchaseButtons packs={creditPacks} />
      </section>

      <div className="mt-7 grid gap-5 lg:grid-cols-2">
        <section className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6">
          <h2 className="text-lg font-semibold text-[var(--brand-ink)]">
            Recent credit-pack purchases
          </h2>
          {creditPurchases.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--muted)]">
              Purchased credit packs will appear here.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-[var(--line)]">
              {creditPurchases.map((purchase) => {
                const packKey =
                  isDodoCreditPackKey(purchase.productKey)
                    ? purchase.productKey
                    : null;
                return (
                  <li
                    key={purchase.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div>
                      <p className="font-medium text-[var(--brand-ink)]">
                        {packKey ? `${creditPackNames[packKey]} pack` : "Credit pack"} · {purchase.creditsGranted} credits
                      </p>
                      <p className="mt-1 text-xs text-[var(--muted)]">
                        {purchase.createdAt.toLocaleDateString("en-CA")}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-medium text-[var(--brand-ink)]">
                        {new Intl.NumberFormat("en-CA", {
                          style: "currency",
                          currency: purchase.currency,
                        }).format(purchase.amountMinor / 100)}
                      </p>
                      <p className="mt-1 text-xs text-[var(--muted)]">
                        {purchase.status.replaceAll("_", " ").toLowerCase()}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6">
          <h2 className="text-lg font-semibold text-[var(--brand-ink)]">
            Recent AI credit activity
          </h2>
          {creditTransactions.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--muted)]">
              AI credit usage will appear here after your first generation.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-[var(--line)]">
              {creditTransactions.map((transaction) => (
                <li
                  key={transaction.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium capitalize text-[var(--brand-ink)]">
                      {transaction.featureKey.replaceAll("_", " ")}
                    </p>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      {transaction.createdAt.toLocaleDateString("en-CA")}
                      {transaction.allocations.length > 0 &&
                        ` · ${transaction.allocations
                          .map((allocation) => `${allocation.credits} ${allocation.source.toLowerCase()}`)
                          .join(", ")}`}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-medium text-[var(--brand-ink)]">
                      {transaction.credits} credits
                    </p>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      {transaction.status.toLowerCase()}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <p className="mt-6 text-center text-xs leading-5 text-[var(--muted)]">
        Payment details are handled by Dodo Payments and are never stored by ApplyCraft.
      </p>
    </main>
  );
}
