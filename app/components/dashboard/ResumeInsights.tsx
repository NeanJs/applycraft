type ResumeInsightProps = {
  resumes: {
    atsBefore: number;
    atsAfter: number;
  }[];
};

export default function ResumeInsights({ resumes }: ResumeInsightProps) {
  if (!resumes.length) return null;

  const averageBefore = Math.round(
    resumes.reduce((acc, r) => acc + r.atsBefore, 0) / resumes.length,
  );

  const averageAfter = Math.round(
    resumes.reduce((acc, r) => acc + r.atsAfter, 0) / resumes.length,
  );

  const improvement = averageAfter - averageBefore;

  return (
    <div className="mb-10 grid grid-cols-1 gap-4 md:grid-cols-3">
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5">
        <p className="text-xs uppercase tracking-widest text-[var(--muted)]">
          Resumes Optimized
        </p>

        <p className="mt-3 text-3xl font-semibold text-[var(--brand-ink)]">
          {resumes.length}
        </p>
      </div>
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5">
        <p className="text-xs uppercase tracking-widest text-[var(--muted)]">
          Average estimated match
        </p>

        <div className="flex items-end gap-2 mt-3">
          <span className="text-3xl font-semibold text-[var(--brand-ink)]">
            {averageAfter}%
          </span>

          <span className="mb-1 text-sm text-[var(--success)]">
            {improvement > 0 ? "+" : ""}
            {improvement}%
          </span>
        </div>
      </div>

      <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5">
        <p className="text-xs uppercase tracking-widest text-[var(--muted)]">
          Average starting estimate
        </p>

        <p className="mt-3 text-3xl font-semibold text-[var(--brand-ink)]">
          {averageBefore}%
        </p>
      </div>
    </div>
  );
}
