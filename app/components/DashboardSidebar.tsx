"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton } from "@clerk/nextjs";
import {
  CreditCard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
  X,
} from "lucide-react";
import { useState } from "react";

import ThemeToggle from "./ThemeToggle";
import {
  analyticsNavigationLink,
  getWorkspaceBreadcrumbs,
  workspacePrimaryLinks,
  workspaceToolLinks,
  type NavigationLink,
} from "@/app/lib/navigation";

export default function DashboardSidebar({
  canSeeAnalytics,
  isSignedIn,
  billingPlanKey = null,
  collapsed = false,
  onToggleCollapsed,
  workspaceShell = false,
}: {
  canSeeAnalytics: boolean;
  isSignedIn: boolean;
  billingPlanKey?: "FREE" | "PRO" | null;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  workspaceShell?: boolean;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  function isActive(href: string) {
    return href === "/dashboard"
      ? pathname === href || pathname.startsWith("/resume/")
      : pathname === href || pathname.startsWith(`${href}/`);
  }

  function renderLinks(links: readonly NavigationLink[], compact = false) {
    return links.map(({ href, label, icon: Icon }) => {
      const active = isActive(href);
      return (
        <Link
          key={href}
          href={href}
          onClick={() => setMobileOpen(false)}
          aria-current={active ? "page" : undefined}
          aria-label={compact ? label : undefined}
          title={compact ? label : undefined}
          className={`flex items-center rounded-xl py-2.5 text-sm transition-colors ${
            compact ? "justify-center px-2" : "gap-3 px-3"
          } ${
            active
              ? "bg-[var(--brand-soft-cobalt)] font-semibold text-[var(--brand-cobalt)]"
              : "text-[var(--muted)] hover:bg-[var(--brand-warm-white)] hover:text-[var(--brand-ink)]"
          }`}
        >
          <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
          {!compact && label}
        </Link>
      );
    });
  }
  function renderSidebar(compact = false) {
    return (
      <div className="flex h-full flex-col bg-[var(--surface)]">
        <Link
          href={isSignedIn ? "/dashboard" : "/"}
          className={`flex h-16 items-center border-b border-[var(--line)] ${
            compact ? "justify-center px-2" : "gap-2.5 px-5"
          }`}
          onClick={() => setMobileOpen(false)}
          aria-label="ApplyCraft home"
          title={compact ? "ApplyCraft" : undefined}
        >
          <Image
            src="/logo-180.png"
            alt=""
            width={36}
            height={36}
            className="rounded-lg border border-[var(--line)] bg-white p-1"
          />
          {!compact && (
            <span className="text-sm tracking-tight text-[var(--brand-ink)]">
              <strong>Apply</strong>Craft
            </span>
          )}
        </Link>

        <nav
          aria-label="ApplyCraft navigation"
          className={`flex-1 space-y-6 ${compact ? "p-2" : "p-4"}`}
        >
          {isSignedIn && (
            <div className="space-y-1">
              {renderLinks(workspacePrimaryLinks, compact)}
            </div>
          )}

          <div>
            {!compact && (
              <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
                Tools
              </p>
            )}
            <div className="space-y-1">
              {renderLinks(workspaceToolLinks, compact)}
            </div>
          </div>

          {canSeeAnalytics && (
            <div className="space-y-1">
              {renderLinks([analyticsNavigationLink], compact)}
            </div>
          )}
        </nav>

        {isSignedIn && billingPlanKey && (
          <div
            className={`border-t border-[var(--line)] ${compact ? "p-2" : "p-4"}`}
          >
            <Link
              href={billingPlanKey === "PRO" ? "/billing" : "/pricing"}
              onClick={() => setMobileOpen(false)}
              aria-label={
                compact
                  ? billingPlanKey === "PRO"
                    ? "Manage Subscription"
                    : "Upgrade to Pro"
                  : undefined
              }
              title={
                compact
                  ? billingPlanKey === "PRO"
                    ? "Manage Subscription"
                    : "Upgrade to Pro"
                  : undefined
              }
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-center text-sm font-semibold transition-colors ${
                compact ? "px-1" : "px-3"
              } ${
                billingPlanKey === "PRO"
                  ? "text-[var(--brand-cobalt)] hover:bg-[var(--brand-soft-cobalt)]"
                  : "bg-[var(--brand-cobalt)] text-white hover:bg-[var(--brand-cobalt-hover)]"
              }`}
            >
              {billingPlanKey === "PRO" ? (
                <CreditCard size={16} aria-hidden="true" />
              ) : (
                <Sparkles size={16} aria-hidden="true" />
              )}
              {!compact &&
                (billingPlanKey === "PRO"
                  ? "Manage Subscription"
                  : "Upgrade to Pro")}
            </Link>
          </div>
        )}

        {workspaceShell && onToggleCollapsed && (
          <div className="hidden border-t border-[var(--line)] p-3 md:block">
            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className={`flex w-full items-center rounded-lg px-2 py-2 text-sm text-[var(--muted)] transition-colors hover:bg-[var(--brand-warm-white)] hover:text-[var(--brand-ink)] ${
                collapsed ? "justify-center" : "gap-2"
              }`}
            >
              {collapsed ? (
                <PanelLeftOpen size={18} aria-hidden="true" />
              ) : (
                <PanelLeftClose size={18} aria-hidden="true" />
              )}
              {!collapsed && <span>Collapse sidebar</span>}
            </button>
          </div>
        )}

        {isSignedIn ? (
          <div
            className={`flex items-center justify-between gap-2 border-t border-[var(--line)] px-4 py-4 ${
              workspaceShell ? "md:hidden" : ""
            }`}
          >
            <div className="flex items-center gap-3">
              <UserButton />
              <span className="text-xs text-[var(--muted)]">Account</span>
            </div>
            <ThemeToggle />
          </div>
        ) : (
          <div className="space-y-2 border-t border-[var(--line)] p-4">
            <div className="mb-3 flex justify-center">
              <ThemeToggle />
            </div>
            <Link
              href="/sign-in"
              className="block rounded-xl px-3 py-2.5 text-center text-sm font-medium text-[var(--muted)] hover:bg-[var(--brand-warm-white)]"
              onClick={() => setMobileOpen(false)}
            >
              Sign in
            </Link>
            <Link
              href="/sign-up"
              className="brand-button-primary block rounded-xl px-3 py-2.5 text-center text-sm font-semibold"
              onClick={() => setMobileOpen(false)}
            >
              Create account
            </Link>
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[var(--line)] bg-white px-4 md:hidden">
        <Link
          href={isSignedIn ? "/dashboard" : "/"}
          className="flex items-center gap-2"
        >
          <Image src="/logo-180.png" alt="" width={30} height={30} />
          <span className="text-sm font-semibold text-[var(--brand-ink)]">
            ApplyCraft
          </span>
        </Link>
        {workspaceShell && (
          <span
            aria-current="page"
            className="truncate px-2 text-sm font-medium text-[var(--brand-ink)]"
          >
            {getWorkspaceBreadcrumbs(pathname).at(-1)?.label}
          </span>
        )}
        <button
          type="button"
          onClick={() => setMobileOpen((open) => !open)}
          aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={mobileOpen}
          aria-controls="dashboard-sidebar"
          className="rounded-lg p-2 text-[var(--muted)] hover:bg-[var(--brand-warm-white)]"
        >
          {mobileOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </header>

      <aside
        className={`fixed inset-y-0 left-0 z-40 hidden border-r border-[var(--line)] transition-[width] duration-200 md:block ${
          workspaceShell && collapsed ? "w-20" : "w-64"
        }`}
      >
        {renderSidebar(workspaceShell && collapsed)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-[var(--brand-ink)]/35"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          />
          <aside
            id="dashboard-sidebar"
            aria-label="ApplyCraft navigation"
            className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-[var(--line)] shadow-xl"
          >
            {renderSidebar()}
          </aside>
        </div>
      )}
    </>
  );
}
