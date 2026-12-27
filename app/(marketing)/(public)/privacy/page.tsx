import type { Metadata } from "next";
import BackButton from "@/app/components/navigation/BackButton";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How ApplyCraft handles account, resume, and application data.",
};

function PolicySection({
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
      <div className="space-y-4 border-t border-[var(--line)] pb-5 pt-4 text-sm leading-7 text-[var(--muted)]">
        {children}
      </div>
    </details>
  );
}

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-4xl px-5 py-10 sm:px-8 sm:py-14">
      <BackButton fallbackHref="/pricing" label="Back" />
      <header className="mx-auto max-w-2xl text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--brand-cobalt)]">
          Your information, explained
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-[var(--brand-ink)] sm:text-5xl">
          Privacy, in plain language
        </h1>
        <p className="mt-4 text-base leading-7 text-[var(--muted)]">
          Your resume is personal. Here&apos;s a clear overview of what ApplyCraft handles and why.
        </p>
        <p className="mt-3 text-xs text-[var(--muted)]">
          Effective November 30, 2026 · About a 4 minute read
        </p>
      </header>

      <section
        aria-label="Privacy at a glance"
        className="mt-8 grid gap-3 sm:grid-cols-3"
      >
        {[
          ["You choose what to provide", "Add resume and job details when you use a tool."],
          ["AI tools process your input", "Requested resume and job content may be sent to Anthropic."],
          ["We are transparent about limits", "Some provider locations and retention details need confirmation."],
        ].map(([title, description]) => (
          <div
            key={title}
            className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4"
          >
            <h2 className="text-sm font-semibold text-[var(--brand-ink)]">{title}</h2>
            <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{description}</p>
          </div>
        ))}
      </section>

      <div className="mx-auto mt-8 max-w-3xl space-y-3">
        <PolicySection title="What information does ApplyCraft handle?" open>
          <p>
            When you create an account, Clerk authentication processes account identifiers and the primary email address used for sign-up or sign-in. ApplyCraft stores an internal user record and Clerk account identifier in Supabase PostgreSQL through Prisma.
          </p>
          <p>
            You may provide resume text or PDF files, job descriptions, generated resumes, cover letters, ATS information, application records, tracker notes, and account usage metadata. Uploaded PDF files are processed for text extraction; they are not claimed here to remain exclusively on a particular device or region.
          </p>
        </PolicySection>

        <PolicySection title="Why do you use it?">
          <p>
            Resume text and job descriptions are used to perform requested AI generation and to save results that you choose to associate with your account. Job application information supports the tracker. Usage records, AI credit reservations, credit-pack purchases, and billing events are used to enforce the service, prevent duplicate or excessive use, and maintain account history. Existing subscription records, where applicable, are retained as part of billing history; subscriptions are not offered for purchase in this release.
          </p>
        </PolicySection>

        <PolicySection title="Which services process information, and where?">
          <p>
            ApplyCraft uses Clerk for authentication, Supabase PostgreSQL for application data, Anthropic Claude for AI resume and cover-letter generation, Vercel for hosting and deployment, and Vercel Analytics and Speed Insights for service measurement. PDF text is extracted server-side or in browser-supported processing depending on the active feature implementation.
          </p>
          <p>
            Data may be transferred or processed outside Canada by these providers according to their own infrastructure and terms. ApplyCraft does not currently make a verified claim that every record is stored exclusively in Canada.
          </p>
        </PolicySection>

        <PolicySection title="How are resumes used with AI, and how long are they kept?">
          <p>
            Resume and job-description content may be submitted to Anthropic to generate requested output. ApplyCraft does not claim that Anthropic does not retain or use submitted content beyond the current provider terms and configuration.
          </p>
          <p>
            Retention by ApplyCraft and each provider depends on the active configuration. AI cache entries and account records may remain until removed or deleted by normal account-management processes. A complete retention schedule still needs to be confirmed by the owner.
          </p>
        </PolicySection>

        <PolicySection title="What about cookies, analytics, and payments?">
          <p>
            Clerk uses cookies and session technologies for authentication. ApplyCraft stores theme preference locally in your browser. Vercel may collect hosting, performance, and analytics information. Anonymous AI rate limits use IP-based counters.
          </p>
          <p>
            Credit-pack checkout is hosted by Dodo Payments. ApplyCraft does not receive or store card numbers, CVVs, or payment credentials. ApplyCraft stores provider and account linkage, credit-pack purchase and payment status, and redacted event metadata needed to process purchases and maintain billing history.
          </p>
        </PolicySection>

        <PolicySection title="How do I make a privacy request?">
          <p>
            ApplyCraft uses authenticated server-side identity resolution and database authorization patterns. No security control is absolute. Resume content and account records should be considered sensitive. Avoid uploading information you do not have permission to provide.
          </p>
          <p>
            Subject to applicable law and verification requirements, you may request access to or correction or deletion of your ApplyCraft information. The website currently lists{" "}
            <a
              className="font-medium text-[var(--brand-cobalt)] underline underline-offset-4"
              href="mailto:hello@applycraft.xyz"
            >
              hello@applycraft.xyz
            </a>{" "}
            as its contact address; the owner should confirm it is monitored for privacy requests.
          </p>
          <p>
            This notice is intended to support PIPEDA and applicable provincial laws, including BC&apos;s Personal Information Protection Act where they apply. The final legal entity, retention schedule, and jurisdiction details require confirmation by the owner.
          </p>
        </PolicySection>
      </div>

      <p className="mx-auto mt-7 max-w-3xl text-center text-xs leading-5 text-[var(--muted)]">
        The details are here when you need them. Nothing on this page is a claim that data stays exclusively in Canada or that AI providers never retain submitted information.
      </p>
    </main>
  );
}
