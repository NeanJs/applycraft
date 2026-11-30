"use client";

import { AnimatePresence } from "motion/react";
import { useEffect } from "react";
import { AddJobDialog } from "@/app/features/job-tracker/components/AddJobDialog";
import { DetailPanel } from "@/app/features/job-tracker/components/DetailPanel";
import { Header } from "@/app/features/job-tracker/components/Header";
import { KanbanBoard } from "@/app/features/job-tracker/components/KanbanBoard";
import { StatsBar } from "@/app/features/job-tracker/components/StatsBar";
import { STATUS_META, STATUS_ORDER } from "@/app/features/job-tracker/constants";
import { useJobTrackerStore } from "@/app/features/job-tracker/store/useJobTrackerStore";
import { useSearchParams } from "next/navigation";
import Link from "next/link";

export function JobTrackerView() {
  const selectedJob = useJobTrackerStore((state) => state.selectedJob);
  const jobs = useJobTrackerStore((state) => state.jobs);
  const hasLoaded = useJobTrackerStore((state) => state.hasLoaded);
  const selectJob = useJobTrackerStore((state) => state.selectJob);
  const searchParams = useSearchParams();
  const requestedApplicationId = searchParams.get("applicationId");
  const requestedStatus = searchParams.get("status");
  const statusFilter = STATUS_ORDER.find((status) => status === requestedStatus);
  const requestedApplicationExists = jobs.some(
    (job) => job.id === requestedApplicationId,
  );

  useEffect(() => {
    if (!requestedApplicationId || !hasLoaded) return;
    const application = jobs.find((job) => job.id === requestedApplicationId);
    if (application) selectJob(application);
  }, [hasLoaded, jobs, requestedApplicationId, selectJob]);

  return (
    <div className="flex min-h-screen flex-col bg-[#f7f7f9]">
      <Header />
      <div className="border-b border-gray-100 bg-white px-6 py-3">
        <StatsBar />
      </div>

      {statusFilter && (
        <div
          className="flex items-center justify-between gap-3 border-b border-[var(--line)] bg-[var(--surface)] px-6 py-3 text-sm"
          aria-live="polite"
        >
          <p className="text-[var(--brand-ink)]">
            Showing {STATUS_META[statusFilter].label.toLowerCase()} applications.
          </p>
          <Link
            href="/tracker"
            className="font-medium text-[var(--brand-cobalt)] hover:underline"
          >
            View full pipeline
          </Link>
        </div>
      )}
      {requestedApplicationId && hasLoaded && !requestedApplicationExists ? (
        <p
          className="border-b border-[var(--line)] bg-[var(--surface)] px-6 py-3 text-sm text-[var(--muted)]"
          role="status"
        >
          This application is no longer available in your tracker.
        </p>
      ) : null}

      <div className="flex flex-1 overflow-hidden">
        <div className="flex-1 overflow-x-auto overflow-y-hidden">
          <KanbanBoard statusFilter={statusFilter} />
        </div>
        <AnimatePresence>{selectedJob ? <DetailPanel /> : null}</AnimatePresence>
      </div>

      <AddJobDialog />
    </div>
  );
}
