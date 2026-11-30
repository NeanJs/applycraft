// components/ResumeList.tsx
"use client";

import Link from "next/link";
import { useState } from "react";
import toast from "react-hot-toast";
import { ConfirmDialog } from "../ConfirmDialog";
import { getResumeDisplayTitle } from "@/app/helpers/resumeTitle";

function formatDateTime(date: Date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(date));
}

interface ResumeProps {
  id: string;
  title: string | null;
  createdAt: Date;
  updatedAt: Date;
  generations: {
    jobTitle: string | null;
    companyName: string | null;
  }[];
}

export default function ResumeList({
  resumes: initial,
}: {
  resumes: ResumeProps[];
}) {
  const [resumes, setResumes] = useState(initial);
  const [pendingDelete, setPendingDelete] = useState<ResumeProps | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const pendingDeleteTitle = pendingDelete
    ? getResumeDisplayTitle(pendingDelete.title, pendingDelete.generations[0])
    : "";

  async function confirmDelete() {
    if (!pendingDelete) return;
    setIsDeleting(true);

    const res = await fetch("/api/resume/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resumeId: pendingDelete.id }),
    });

    if (res.ok) {
      setResumes((prev) => prev.filter((r) => r.id !== pendingDelete.id));
      toast.success("Resume deleted.");
    } else {
      toast.error("Could not delete resume. Please try again.");
    }

    setIsDeleting(false);
    setPendingDelete(null);
  }

  return (
    <>
      <div className="grid gap-3">
        {resumes.map((resume) => (
          <div
            key={resume.id}
            className="group flex items-center justify-between rounded-xl border border-[var(--line)] px-6 py-5 transition-all hover:bg-[var(--brand-warm-white)]"
          >
            <div className="flex items-center gap-4 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] transition-colors">
                <span>
                  {getResumeDisplayTitle(resume.title, resume.generations[0]).charAt(0)}
                </span>
              </div>

              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-[var(--brand-ink)]">
                  {getResumeDisplayTitle(resume.title, resume.generations[0])}
                </p>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  Generated {formatDateTime(resume.createdAt)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 ml-4 shrink-0">
              <Link
                href={`/resume/${resume.id}`}
                className="rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs font-medium text-[var(--brand-ink)] transition-colors hover:bg-[var(--brand-soft-cobalt)]"
              >
                Open →
              </Link>
              <button
                onClick={() => setPendingDelete(resume)}
                className="rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs font-medium text-[var(--error)] transition-colors hover:bg-[var(--brand-soft-cobalt)]"
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>

      <ConfirmDialog
        open={!!pendingDelete}
        title="Delete resume?"
        description={`"${pendingDeleteTitle}" will be permanently deleted. This can't be undone.`}
        confirmLabel={isDeleting ? "Deleting…" : "Delete"}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
}
