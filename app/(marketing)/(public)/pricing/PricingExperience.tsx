import Link from "next/link";
import CreditPackPurchaseButtons from "@/app/components/billing/CreditPackPurchaseButtons";
import type { DodoCreditPackDetails } from "@/app/lib/billing/dodo-client";
import { getAuthPageHref } from "@/app/lib/billing/pricing-flow";

export default function PricingExperience({
  packs,
  isSignedIn,
}: {
  packs: DodoCreditPackDetails[];
  isSignedIn: boolean;
}) {
  return (
    <>
      <section className="mt-9 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand-cobalt)]">
            One-time purchases
          </p>
          <h2 className="mt-2 text-2xl font-semibold text-[var(--brand-ink)]">
            Choose a credit pack
          </h2>
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
            Free accounts include 5 AI credits, with the reset date shown in
            Billing. If you need more, purchase a pack once and use those
            credits whenever you need them.
          </p>
        </div>

        {isSignedIn ? (
          <div className="mt-6">
            <CreditPackPurchaseButtons packs={packs} />
          </div>
        ) : (
          <>
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              {packs.map((pack) => (
                <article
                  key={pack.key}
                  className="rounded-2xl border border-[var(--line)] bg-[var(--brand-warm-white)] p-5"
                >
                  <h3 className="font-semibold text-[var(--brand-ink)]">
                    {pack.name}
                  </h3>
                  <p className="mt-1 text-sm text-[var(--muted)]">
                    {pack.credits} non-expiring credits
                  </p>
                  <p className="mt-3 text-lg font-semibold text-[var(--brand-ink)]">
                    {new Intl.NumberFormat("en-CA", {
                      style: "currency",
                      currency: pack.currency,
                    }).format(pack.priceMinor / 100)}
                  </p>
                </article>
              ))}
            </div>
            <p className="mt-5 text-center text-sm text-[var(--muted)]">
              <Link
                href={getAuthPageHref("sign-in", "/billing")}
                className="font-semibold text-[var(--brand-cobalt)] underline underline-offset-4"
              >
                Sign in
              </Link>{" "}
              or{" "}
              <Link
                href={getAuthPageHref("sign-up", "/billing")}
                className="font-semibold text-[var(--brand-cobalt)] underline underline-offset-4"
              >
                create an account
              </Link>{" "}
              to purchase a credit pack.
            </p>
          </>
        )}
      </section>

      <section className="mt-8 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand-cobalt)]">
            No guesswork
          </p>
          <h2 className="mt-2 text-2xl font-semibold text-[var(--brand-ink)]">
            See what credits cover
          </h2>
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
            Credits are used only for AI tools. Saving applications in your Job
            Tracker is included.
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
            <div
              key={label}
              className="rounded-2xl bg-[var(--brand-warm-white)] p-4"
            >
              <p className="text-sm font-medium text-[var(--brand-ink)]">
                {label}
              </p>
              <p className="mt-2 text-xs text-[var(--muted)]">
                {cost} per generation
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-8 rounded-3xl border border-[var(--line)] bg-[var(--brand-warm-white)] p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
          Coming in a future update
        </p>
        <h2 className="mt-2 text-xl font-semibold text-[var(--brand-ink)]">
          More flexible ways to access ApplyCraft are on the way.
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">
          We&apos;re working on subscription plans with recurring credits and
          additional options for regular users. For now, you can purchase credit
          packs and use them whenever you need them.
        </p>
      </section>

      <section className="mx-auto mt-12 max-w-3xl">
        <h2 className="text-center text-2xl font-semibold text-[var(--brand-ink)]">
          A few quick answers
        </h2>
        <div className="mt-5 divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-5">
          {[
            {
              question: "Can I try ApplyCraft without paying?",
              answer:
                "Yes. Free accounts include 5 AI credits. There is no trial period or countdown, and the reset date is shown in Billing.",
            },
            {
              question: "Do purchased credits expire?",
              answer:
                "No. Purchased credit-pack credits do not expire. Included free credits reset on the date shown in Billing and do not roll over.",
            },
            {
              question: "What uses an AI credit?",
              answer:
                "Resume tailoring uses 3 credits; ATS analysis and cover-letter generation use 2 each; bullet improvement and summary generation use 1 each. The Job Tracker does not use AI credits.",
            },
            {
              question: "How do I purchase a pack?",
              answer:
                "Sign in, choose a pack from your Billing page, and complete the one-time checkout hosted by Dodo Payments. Credits are added after payment is confirmed.",
            },
          ].map((faq) => (
            <details key={faq.question} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium text-[var(--brand-ink)]">
                {faq.question}
                <span
                  aria-hidden="true"
                  className="text-lg text-[var(--muted)] group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="mt-3 pr-7 text-sm leading-6 text-[var(--muted)]">
                {faq.answer}
              </p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
