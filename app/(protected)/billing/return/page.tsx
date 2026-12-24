import type { Metadata } from "next";
import BillingReturnStatus from "@/app/components/billing/BillingReturnStatus";

export const metadata: Metadata = { title: "Confirming your subscription" };

export default function BillingReturnPage() {
  return (
    <main className="mx-auto flex min-h-[65vh] max-w-2xl items-center px-5 py-12">
      <BillingReturnStatus />
    </main>
  );
}
