import type { Metadata } from "next";
import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { getDodoCreditPackDetails } from "@/app/lib/billing/dodo-client";
import PricingExperience from "./PricingExperience";
import BackButton from "@/app/components/navigation/BackButton";

export const metadata: Metadata = {
  title: "Credit Packs & Pricing",
  description: "Choose a one-time ApplyCraft credit pack.",
};

export const dynamic = "force-dynamic";

export default async function PricingPage() {
  const { userId } = await auth();
  const packs = (["starter", "plus", "pro"] as const).map((key) =>
    getDodoCreditPackDetails(key),
  );

  return (
    <main className="mx-auto min-h-[70vh] max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
      <BackButton fallbackHref="/" label="Back to home" />
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--sky)]">
          A gentler start to your job search
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-[var(--brand-ink)] sm:text-5xl">
          Straightforward credit packs.
        </h1>
        <p className="mt-4 text-base leading-7 text-[var(--muted)]">
          Start with the included free credits, then purchase a one-time pack
          whenever you need more.
        </p>
      </div>

      <PricingExperience packs={packs} isSignedIn={!!userId} />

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
