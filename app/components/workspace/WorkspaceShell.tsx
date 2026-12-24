"use client";

import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { usePathname } from "next/navigation";
import { useState } from "react";

import DashboardSidebar from "@/app/components/DashboardSidebar";
import ThemeToggle from "@/app/components/ThemeToggle";
import NotificationCenter from "@/app/components/workspace/NotificationCenter";
import { getWorkspaceBreadcrumbs } from "@/app/lib/navigation";

export default function WorkspaceShell({
  children,
  canSeeAnalytics,
  billingPlanKey,
}: {
  children: React.ReactNode;
  canSeeAnalytics: boolean;
  billingPlanKey: "FREE" | "PRO" | null;
}) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const pathname = usePathname();
  const breadcrumbs = getWorkspaceBreadcrumbs(pathname);

  return (
    <div className="min-h-screen bg-[var(--brand-warm-white)]">
      <DashboardSidebar
        canSeeAnalytics={canSeeAnalytics}
        billingPlanKey={billingPlanKey}
        isSignedIn
        collapsed={sidebarCollapsed}
        onToggleCollapsed={() => setSidebarCollapsed((collapsed) => !collapsed)}
        workspaceShell
      />
      <div
        className={`min-h-screen min-w-0 transition-[padding] duration-200 ${
          sidebarCollapsed ? "md:pl-20" : "md:pl-64"
        }`}
      >
        <header className="brand-nav-surface sticky top-0 z-20 hidden h-16 items-center justify-between border-b border-[var(--line)] px-6 md:flex">
          <nav aria-label="Breadcrumb">
            <ol className="flex items-center gap-2 text-sm">
              {breadcrumbs.map((breadcrumb, index) => (
                <li
                  key={`${breadcrumb.label}-${index}`}
                  className="flex items-center gap-2"
                >
                  {index > 0 && (
                    <span className="text-[var(--muted)]" aria-hidden="true">
                      /
                    </span>
                  )}
                  {breadcrumb.href ? (
                    <Link
                      href={breadcrumb.href}
                      className="text-[var(--muted)] transition-colors hover:text-[var(--brand-cobalt)]"
                    >
                      {breadcrumb.label}
                    </Link>
                  ) : (
                    <span
                      aria-current="page"
                      className="font-medium text-[var(--brand-ink)]"
                    >
                      {breadcrumb.label}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
          <div className="flex items-center gap-3">
            <NotificationCenter />
            <ThemeToggle />
            <UserButton />
          </div>
        </header>
        <main className="min-h-screen min-w-0">{children}</main>
      </div>
    </div>
  );
}
