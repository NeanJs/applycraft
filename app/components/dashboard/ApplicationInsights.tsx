import Link from "next/link";

type ApplicationStats = {
  total: number;
  interviews: number;
  offers: number;
};

const metrics = [
  {
    key: "total",
    label: "Tracked applications",
    detail: "View your full pipeline",
    href: "/tracker",
  },
  {
    key: "interviews",
    label: "Interviews",
    detail: "View interview-stage applications",
    href: "/tracker?status=INTERVIEW",
  },
  {
    key: "offers",
    label: "Offers",
    detail: "View offer-stage applications",
    href: "/tracker?status=OFFER",
  },
] as const;

export default function ApplicationInsights({
  stats,
}: {
  stats: ApplicationStats;
}) {
  return (
    <section className="mb-10" aria-labelledby="application-insights-title">
      <h2
        id="application-insights-title"
        className="mb-4 text-lg font-semibold text-[var(--brand-ink)]"
      >
        Application progress
      </h2>
      <div className="grid gap-4 sm:grid-cols-3">
        {metrics.map((metric) => (
          <Link
            key={metric.key}
            href={metric.href}
            className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 transition-colors hover:bg-[var(--brand-soft-cobalt)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-cobalt)]"
          >
            <p className="text-xs uppercase tracking-widest text-[var(--muted)]">
              {metric.label}
            </p>
            <p className="mt-3 text-3xl font-semibold text-[var(--brand-ink)]">
              {stats[metric.key]}
            </p>
            <p className="mt-2 text-xs text-[var(--muted)]">{metric.detail}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
