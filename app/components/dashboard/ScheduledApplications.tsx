"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";

type ScheduledApplication = {
  id: string;
  company: string | null;
  role: string | null;
  followUpAt: Date | null;
  interviewAt: Date | null;
};

function formatDateTime(value: Date) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(value);
}

function formatUtcDateTime(value: Date) {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(value);
}

function subscribeToNothing() {
  return () => {};
}

function LocalDateTime({ value }: { value: Date }) {
  const formattedValue = useSyncExternalStore(
    subscribeToNothing,
    () => formatDateTime(value),
    () => formatUtcDateTime(value),
  );

  return <time dateTime={value.toISOString()}>{formattedValue}</time>;
}

function ApplicationList({
  applications,
  dateField,
  emptyMessage,
}: {
  applications: ScheduledApplication[];
  dateField: "followUpAt" | "interviewAt";
  emptyMessage: string;
}) {
  if (applications.length === 0) {
    return <p className="text-sm text-[var(--muted)]">{emptyMessage}</p>;
  }

  return (
    <ul className="space-y-2">
      {applications.map((application) => {
        const date = application[dateField];
        if (!date) return null;
        const company = application.company?.trim() || "Untitled company";
        const role = application.role?.trim() || "Role pending";

        return (
          <li key={application.id}>
            <Link
              href={`/tracker?applicationId=${encodeURIComponent(application.id)}`}
              className="block rounded-xl border border-[var(--line)] bg-[var(--brand-warm-white)] px-3 py-2.5 transition-colors hover:bg-[var(--brand-soft-cobalt)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-cobalt)]"
            >
              <span className="block text-sm font-medium text-[var(--brand-ink)]">
                {role} · {company}
              </span>
              <span className="mt-1 block text-xs text-[var(--muted)]">
                <LocalDateTime value={date} />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export default function ScheduledApplications({
  followUps,
  upcomingInterviews,
}: {
  followUps: ScheduledApplication[];
  upcomingInterviews: ScheduledApplication[];
}) {
  return (
    <div className="mb-10 grid gap-4 lg:grid-cols-2">
      <section
        aria-labelledby="outstanding-followups-title"
        className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5"
      >
        <h2
          id="outstanding-followups-title"
          className="mb-4 text-sm font-semibold text-[var(--brand-ink)]"
        >
          Outstanding follow-ups
        </h2>
        <ApplicationList
          applications={followUps}
          dateField="followUpAt"
          emptyMessage="No follow-ups are due in the next seven days."
        />
      </section>

      <section
        aria-labelledby="upcoming-interviews-title"
        className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5"
      >
        <h2
          id="upcoming-interviews-title"
          className="mb-4 text-sm font-semibold text-[var(--brand-ink)]"
        >
          Upcoming interviews
        </h2>
        <ApplicationList
          applications={upcomingInterviews}
          dateField="interviewAt"
          emptyMessage="No interviews are scheduled in the next 30 days."
        />
      </section>
    </div>
  );
}
