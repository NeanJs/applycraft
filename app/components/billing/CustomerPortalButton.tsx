"use client";

import { useState } from "react";

export default function CustomerPortalButton() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function openPortal() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/billing/portal", { method: "POST" });
      const result: { portalUrl?: string; error?: string } =
        await response.json();
      if (!response.ok || !result.portalUrl) {
        throw new Error(result.error ?? "Unable to open billing management.");
      }
      window.location.assign(result.portalUrl);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Unable to open billing management.",
      );
      setLoading(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={openPortal}
        disabled={loading}
        className="mt-4 rounded-xl bg-[var(--brand-cobalt)] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-cobalt-hover)] disabled:cursor-wait disabled:opacity-60"
      >
        {loading ? "Opening billing management…" : "Manage subscription"}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
