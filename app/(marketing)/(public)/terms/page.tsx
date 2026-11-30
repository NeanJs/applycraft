import type { Metadata } from "next";
import BackButton from "@/app/components/navigation/BackButton";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms for using ApplyCraft resume and job search tools.",
};

function TermsSection({
  title,
  children,
  open = false,
}: {
  title: string;
  children: React.ReactNode;
  open?: boolean;
}) {
  return (
    <details
      open={open}
      className="group rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-5 sm:px-6"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-left text-base font-semibold text-[var(--brand-ink)]">
        {title}
        <span
          aria-hidden="true"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--brand-warm-white)] text-lg font-normal text-[var(--muted)] transition-transform group-open:rotate-45"
        >
          +
        </span>
      </summary>
      <div className="space-y-5 border-t border-[var(--line)] pb-5 pt-4 text-sm leading-7 text-[var(--muted)]">
        {children}
      </div>
    </details>
  );
}

function LegalItem({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h3 className="font-semibold text-[var(--brand-ink)]">{title}</h3>
      <p className="mt-1">{children}</p>
    </section>
  );
}

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-4xl px-5 py-10 sm:px-8 sm:py-14">
      <BackButton fallbackHref="/pricing" label="Back" />
      <header className="mx-auto max-w-2xl text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--brand-cobalt)]">
          The practical version
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-[var(--brand-ink)] sm:text-5xl">
          Terms, without the guesswork
        </h1>
        <p className="mt-4 text-base leading-7 text-[var(--muted)]">
          A plain-language guide to using ApplyCraft. The full details are grouped below so you can read what matters to you.
        </p>
        <p className="mt-3 text-xs text-[var(--muted)]">
          Effective November 30, 2026 · About a 5 minute read
        </p>
      </header>

      <section
        aria-label="Terms at a glance"
        className="mt-8 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-7"
      >
        <h2 className="text-lg font-semibold text-[var(--brand-ink)]">
          The short version
        </h2>
        <ul className="mt-4 grid gap-3 text-sm leading-6 text-[var(--muted)] sm:grid-cols-3">
          <li className="rounded-2xl bg-[var(--brand-warm-white)] p-4">
            <strong className="block text-[var(--brand-ink)]">Your content is yours</strong>
            You keep your rights to resumes and other content you provide.
          </li>
          <li className="rounded-2xl bg-[var(--brand-warm-white)] p-4">
            <strong className="block text-[var(--brand-ink)]">Review AI suggestions</strong>
            Check generated content for accuracy before you use it.
          </li>
          <li className="rounded-2xl bg-[var(--brand-warm-white)] p-4">
            <strong className="block text-[var(--brand-ink)]">Free means free</strong>
            Paid checkout is not enabled. There is no trial clock or charge.
          </li>
        </ul>
      </section>

      <div className="mx-auto mt-8 max-w-3xl space-y-3">
        <TermsSection title="1–3. Your account and using ApplyCraft" open>
          <LegalItem title="1. Acceptance">
            By accessing or using ApplyCraft, you agree to these terms. If you do not agree, do not use the service.
          </LegalItem>
          <LegalItem title="2. Eligibility and account responsibilities">
            You must be able to form a binding agreement and provide accurate account information. You are responsible for maintaining your sign-in credentials and for activity performed through your account.
          </LegalItem>
          <LegalItem title="3. Acceptable use">
            You may not misuse the service, interfere with other users, evade limits, scrape or reverse engineer protected systems, introduce malicious code, or use generated or uploaded content in violation of law or third-party rights.
          </LegalItem>
        </TermsSection>

        <TermsSection title="4–5. Your content and AI suggestions">
          <LegalItem title="4. Resume and job content">
            You retain ownership of resumes, job descriptions, and other content you submit, to the extent of your lawful rights. You grant ApplyCraft permission to process that content to provide and improve the requested service. Do not upload content you are not authorized to use.
          </LegalItem>
          <LegalItem title="5. AI-generated output">
            AI output can be inaccurate, incomplete, or inappropriate. You must review every generated resume, cover letter, ATS result, summary, or bullet before use. ApplyCraft does not guarantee interviews, employment, ATS performance, hiring outcomes, or factual correctness of third-party or AI-produced information.
          </LegalItem>
        </TermsSection>

        <TermsSection title="6–8. Plans, credits, and payments">
          <LegalItem title="6. Plans and credits">
            The Free plan is CAD $0 and includes 5 AI credits per monthly allowance period. Pro Monthly is CAD $11.99 per month and Pro Annual is CAD $99.99 per year, with 50 AI credits per monthly allowance period on both plans. Annual billing costs CAD $43.89 less than twelve monthly payments at the current listed prices. Resume tailoring uses 3 credits; ATS analysis and cover-letter generation use 2 each; bullet improvement and summary generation use 1 each. Usage is measured on the server. Unused credits do not roll over. There is no free trial. The Job Tracker is available to Free and Pro users.
          </LegalItem>
          <LegalItem title="7. Subscription status">
            Paid checkout is not currently enabled and no subscription should be understood as active until a valid, provider-verified payment record exists. Once implemented, monthly or annual renewal will occur only according to a confirmed subscription, cancellation will prevent the next renewal, and access will continue through the valid paid period unless termination for a material violation applies.
          </LegalItem>
          <LegalItem title="8. Payment, refunds, and taxes">
            No payment provider is currently selected or integrated. Future payment terms, taxes, invoices, refunds, chargebacks, and provider-specific terms will be disclosed before paid checkout is enabled. Nothing here removes rights that cannot be waived under applicable consumer law.
          </LegalItem>
        </TermsSection>

        <TermsSection title="9–11. Service, ownership, and other providers">
          <LegalItem title="9. Availability and suspension">
            The service may be unavailable, modified, suspended, or discontinued for maintenance, security, legal, or operational reasons. We may suspend access for misuse or security risk.
          </LegalItem>
          <LegalItem title="10. Intellectual property">
            ApplyCraft and its interface, software, branding, and documentation are owned by or licensed to ApplyCraft. These terms do not transfer ownership of the ApplyCraft platform to you.
          </LegalItem>
          <LegalItem title="11. Third-party services">
            Clerk, Supabase, Anthropic, Vercel, and future billing providers may process or store information needed to operate the service. Their terms and privacy notices may also apply.
          </LegalItem>
        </TermsSection>

        <TermsSection title="12–13. Legal details and changes">
          <LegalItem title="12. Disclaimers and liability">
            The service is provided as available, without implied warranties beyond those that cannot be excluded by law. To the maximum extent permitted, ApplyCraft is not liable for indirect, incidental, special, consequential, or lost-income or lost-opportunity damages. Any mandatory statutory liability cannot be excluded or limited.
          </LegalItem>
          <LegalItem title="13. Termination and changes">
            You may stop using the service or request account deletion. We may update these terms or plan terms prospectively. Material changes will be communicated when feasible. The legal entity, registered address, governing jurisdiction, and notice method have not yet been provided by the owner and must be confirmed before legal launch.
          </LegalItem>
        </TermsSection>
      </div>

      <p className="mx-auto mt-7 max-w-3xl text-center text-xs leading-5 text-[var(--muted)]">
        This plain-language presentation does not replace rights that apply under consumer law. We&apos;ll provide more payment detail before any paid checkout is enabled.
      </p>
    </main>
  );
}
