import Link from "next/link";

export default function AccountSyncNotice() {
  return (
    <section
      role="alert"
      className="mx-auto my-8 max-w-3xl rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-8"
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand-cobalt)]">
        Account access
      </p>
      <h1 className="mt-2 text-2xl font-semibold text-[var(--brand-ink)]">
        We couldn&apos;t load your ApplyCraft account
      </h1>
      <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
        We couldn&apos;t safely match this sign-in to an ApplyCraft profile. No
        account data was changed by this request.
      </p>
      <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
        Sign out from the account menu and try the account you originally used.
        If the problem continues, contact support so we can verify account
        ownership.
      </p>
      <Link
        href="mailto:hello@applycraft.xyz?subject=ApplyCraft%20account%20access"
        className="mt-5 inline-flex rounded-xl bg-[var(--brand-cobalt)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-cobalt-hover)]"
      >
        Contact support
      </Link>
    </section>
  );
}
