"use client";

import { Bell, CalendarClock, Clock } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

type WorkspaceNotification = {
  id: string;
  type: "follow-up" | "interview";
  applicationId: string;
  company: string | null;
  role: string | null;
  dueAt: string;
};

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function NotificationCenter() {
  const [notifications, setNotifications] = useState<WorkspaceNotification[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadNotifications() {
      setIsLoading(true);
      try {
        const response = await fetch("/api/notifications", { cache: "no-store" });
        const data = (await response.json()) as {
          error?: string;
          notifications?: WorkspaceNotification[];
        };
        if (!response.ok) {
          throw new Error(data.error || "Unable to load reminders.");
        }
        if (!cancelled) {
          setNotifications(data.notifications ?? []);
          setError(null);
        }
      } catch {
        if (!cancelled) {
          setError("Unable to load reminders. Please try again later.");
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void loadNotifications();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  function toggleNotifications() {
    const shouldOpen = !isOpen;
    setIsOpen(shouldOpen);
    if (shouldOpen) setRefreshKey((key) => key + 1);
  }

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={
          notifications.length
            ? `Open reminders, ${notifications.length} due`
            : "Open reminders"
        }
        aria-expanded={isOpen}
        aria-controls="workspace-reminders"
        onClick={toggleNotifications}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--muted)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--brand-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-cobalt)]"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {notifications.length > 0 ? (
          <span className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--brand-cobalt)] px-1 text-[9px] font-semibold text-white">
            {notifications.length > 9 ? "9+" : notifications.length}
          </span>
        ) : null}
      </button>

      {isOpen ? (
        <section
          id="workspace-reminders"
          aria-label="Follow-up and interview reminders"
          className="absolute right-0 top-12 z-30 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-xl"
        >
          <h2 className="mb-3 text-sm font-semibold text-[var(--brand-ink)]">
            Reminders
          </h2>
          {isLoading ? (
            <p className="text-sm text-[var(--muted)]" role="status">
              Loading reminders…
            </p>
          ) : error ? (
            <p className="text-sm text-[var(--muted)]" role="alert">
              {error}
            </p>
          ) : notifications.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">
              No upcoming reminders.
            </p>
          ) : (
            <ul className="max-h-80 space-y-2 overflow-y-auto">
              {notifications.map((notification) => {
                const company =
                  notification.company?.trim() || "Untitled company";
                const role = notification.role?.trim() || "Role pending";
                const isInterview = notification.type === "interview";

                return (
                  <li key={notification.id}>
                    <Link
                      href={`/tracker?applicationId=${encodeURIComponent(notification.applicationId)}`}
                      onClick={() => setIsOpen(false)}
                      className="flex gap-3 rounded-xl px-2.5 py-2 transition-colors hover:bg-[var(--brand-soft-cobalt)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-cobalt)]"
                    >
                      {isInterview ? (
                        <CalendarClock
                          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-cobalt)]"
                          aria-hidden="true"
                        />
                      ) : (
                        <Clock
                          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-cobalt)]"
                          aria-hidden="true"
                        />
                      )}
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-[var(--brand-ink)]">
                          {isInterview ? "Interview" : "Follow up"}: {role} ·{" "}
                          {company}
                        </span>
                        <span className="mt-1 block text-xs text-[var(--muted)]">
                          {formatDateTime(notification.dueAt)}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
