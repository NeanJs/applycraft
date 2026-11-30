import Link from "next/link";
import { currentUser } from "@clerk/nextjs/server";
import { prisma } from "@/app/lib/prisma";
import { workspaceToolLinks } from "@/app/lib/navigation";
import PageHeader from "@/app/components/workspace/PageHeader";
import ResumeList from "@/app/components/dashboard/ResumeLists";

export default async function ResumeStudioPage() {
  const clerkUser = await currentUser();
  if (!clerkUser) return null;

  const dbUser = await prisma.user.findUnique({
    where: { clerkId: clerkUser.id },
    select: { id: true },
  });

  if (!dbUser) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-10" role="alert">
        <PageHeader
          eyebrow="Resume Studio"
          title="Your resumes"
          description="We couldn't load your workspace profile. Please refresh the page or contact support if the problem continues."
        />
      </div>
    );
  }

  const resumes = await prisma.resume.findMany({
    where: { userId: dbUser.id },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      createdAt: true,
      updatedAt: true,
      generations: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          jobTitle: true,
          companyName: true,
        },
      },
    },
  });

  return (
    <div className="mx-auto max-w-6xl px-6 py-10">
      <PageHeader
        eyebrow="Resume Studio"
        title="Your resumes"
        description="Open saved resume versions or continue with one of the existing resume tools."
        actions={
          <Link
            href="/resume-tailor"
            className="brand-button-primary rounded-xl px-4 py-2.5 text-sm font-medium"
          >
            Tailor a resume
          </Link>
        }
      />

      <section aria-labelledby="resume-library-title" className="mb-10">
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2
            id="resume-library-title"
            className="text-lg font-semibold text-[var(--brand-ink)]"
          >
            Resume library
          </h2>
          <span className="text-xs text-[var(--muted)]">
            {resumes.length} saved
          </span>
        </div>
        {resumes.length > 0 ? (
          <ResumeList resumes={resumes} />
        ) : (
          <div className="rounded-2xl border border-dashed border-[var(--line)] bg-[var(--surface)] px-6 py-14 text-center">
            <p className="text-sm font-medium text-[var(--brand-ink)]">
              No saved resumes yet
            </p>
            <p className="mt-2 text-sm text-[var(--muted)]">
              Tailor a resume for a role to create your first saved version.
            </p>
            <Link
              href="/resume-tailor"
              className="brand-button-primary mt-5 inline-flex rounded-xl px-4 py-2.5 text-sm font-medium"
            >
              Start with Resume Tailor
            </Link>
          </div>
        )}
      </section>

      <section aria-labelledby="resume-tools-title">
        <h2
          id="resume-tools-title"
          className="mb-4 text-lg font-semibold text-[var(--brand-ink)]"
        >
          Resume tools
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {workspaceToolLinks.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 text-sm font-medium text-[var(--brand-ink)] transition-colors hover:bg-[var(--brand-soft-cobalt)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-cobalt)]"
            >
              <Icon size={18} aria-hidden="true" />
              {label}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
