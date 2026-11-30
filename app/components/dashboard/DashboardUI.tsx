import Link from "next/link";
import ResumeList from "@/app/components/dashboard/ResumeLists";
import { GenerationType } from "@prisma/client";
import ResumeInsights from "./ResumeInsights";
import RecentActivity from "./RecentActivity";
import PageHeader from "@/app/components/workspace/PageHeader";
import ApplicationInsights from "./ApplicationInsights";
import ScheduledApplications from "./ScheduledApplications";

type Resume = {
  id: string;
  title: string;
  createdAt: Date;
  updatedAt: Date;
  atsBefore: number;
  atsAfter: number;
  confidenceScore: number | null;
  generations: {
    jobTitle: string | null;
    companyName: string | null;
  }[];
};
type Generation = {
  id: string;
  type: GenerationType;
  title: string | null;
  jobTitle: string | null;
  companyName: string | null;
  createdAt: Date;
};
export default function DashboardUI({
  resumes,
  generations,
  applicationStats,
  followUps,
  upcomingInterviews,
  firstName,
}: {
  resumes: Resume[];
  firstName: string;
  generations: Generation[];
  applicationStats: {
    total: number;
    interviews: number;
    offers: number;
  };
  followUps: {
    id: string;
    company: string | null;
    role: string | null;
    followUpAt: Date | null;
    interviewAt: Date | null;
  }[];
  upcomingInterviews: {
    id: string;
    company: string | null;
    role: string | null;
    followUpAt: Date | null;
    interviewAt: Date | null;
  }[];
}) {
  function formatDate(date: Date) {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(date);
  }

  return (
    <div className="min-h-screen bg-[var(--brand-warm-white)] text-[var(--brand-ink)]">
      <div className="mx-auto max-w-5xl px-6 py-12">
        <PageHeader
          eyebrow="Dashboard"
          title={`Good to see you, ${firstName}.`}
          description={
            resumes.length === 0
              ? "Create your first AI-powered resume and start applying."
              : `You have ${resumes.length} tailored resume${
                  resumes.length > 1 ? "s" : ""
                } ready.`
          }
          className="mb-10"
          actions={
            <>
              <Link
                href="/resume-tailor"
                className="brand-button-primary whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-medium transition"
              >
                + Tailor Resume
              </Link>
              <Link
                href="/tracker"
                className="rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm font-medium text-[var(--brand-ink)] transition hover:bg-[var(--brand-soft-cobalt)]"
              >
                Open Job Tracker
              </Link>
            </>
          }
        />

        <ApplicationInsights stats={applicationStats} />
        <ScheduledApplications
          followUps={followUps}
          upcomingInterviews={upcomingInterviews}
        />
        <ResumeInsights resumes={resumes} />

        <RecentActivity initialItems={generations} />

        <section>
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-lg font-semibold">Recent resumes</h2>
            <Link
              href="/resume-studio"
              className="text-sm font-medium text-[var(--brand-cobalt)] hover:underline"
            >
              Open Resume Studio
            </Link>
          </div>

          {resumes.length > 0 ? (
            <ResumeList resumes={resumes.slice(0, 5)} />
          ) : (
            <div
              className="
              bg-[var(--surface)]
              border
              border-dashed border-[var(--line)]
              rounded-2xl
              py-20
              flex
              flex-col
              items-center
              justify-center
              text-center
            "
            >
              <div
                className="
                w-12
                h-12
                rounded-xl
                bg-[var(--brand-warm-white)]
                border border-[var(--line)]
                flex
                items-center
                justify-center
                text-[var(--muted)]
                mb-5
              "
              >
                📄
              </div>

              <p className="text-sm font-medium">No resumes yet</p>

              <p
                className="
                text-sm
                text-[var(--muted)]
                mt-2
                max-w-sm
              "
              >
                Upload your resume, add a job description, and let AI tailor it
                for the role.
              </p>

              <Link
                href="/resume-tailor"
                className="
                  mt-6
                  brand-button-primary
                  px-5
                  py-2.5
                  rounded-xl
                  text-sm
                  font-medium
                  hover:bg-[var(--brand-cobalt-hover)]
                  transition
                "
              >
                Create your first resume →
              </Link>
            </div>
          )}
        </section>

        {/* Footer info */}
        {resumes.length > 0 && (
          <p className="mt-10 text-center text-xs text-[var(--muted)]">
            Last updated {formatDate(resumes[0].updatedAt)}
          </p>
        )}
      </div>
    </div>
  );
}
