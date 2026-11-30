"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useUser } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { JobTrackerView } from "@/app/features/job-tracker/components/JobTrackerView";
import { useJobTrackerStore } from "@/app/features/job-tracker/store/useJobTrackerStore";
import PageHeader from "@/app/components/workspace/PageHeader";

export default function TrackerPage() {
  const { isSignedIn, isLoaded } = useUser();
  const router = useRouter();
  const jobs = useJobTrackerStore((state) => state.jobs);
  const loading = useJobTrackerStore((state) => state.loading);
  const fetchJobs = useJobTrackerStore((state) => state.fetchJobs);
  const openDialog = useJobTrackerStore((state) => state.openDialog);

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      router.replace("/sign-in");
      return;
    }

    if (!isSignedIn) return;

    const timer = window.setTimeout(() => {
      void fetchJobs();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [fetchJobs, isLoaded, isSignedIn, router]);

  if (!isLoaded || loading) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-12 text-sm text-gray-500">
        Loading tracker…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-6 py-10">
      <PageHeader
        eyebrow="Job tracker"
        title="Keep your applications moving."
        description="Track every role you're pursuing, save tool outputs to a job card, and keep the next step in view."
        actions={
          <Link
            href="/"
            className="text-sm text-[var(--muted)] hover:text-[var(--brand-cobalt)]"
          >
            ← Back home
          </Link>
        }
      />

      {jobs.length === 0 ? (
        <div className="mb-6 rounded-2xl border border-dashed border-gray-200 bg-gray-50 p-6 text-center">
          <h2 className="text-lg font-semibold text-gray-900">No jobs yet</h2>
          <p className="mt-2 text-sm text-gray-500">
            Save a result from any AI tool, or add your first job manually to
            start tracking your pipeline.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={() => openDialog()}
              className="rounded-xl bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 transition-colors"
            >
              Add first job
            </button>
            <Link
              href="/resume-tailor"
              className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:border-gray-400 hover:text-gray-900 transition-colors"
            >
              Tailor a resume
            </Link>
          </div>
        </div>
      ) : null}

      <JobTrackerView />
    </div>
  );
}
