export type BillingReturnState = "checking" | "confirmed" | "pending" | "error";

type BillingReturnContent = {
  title: string;
  description: string;
  showRetry: boolean;
};

const BILLING_RETURN_CONTENT: Record<BillingReturnState, BillingReturnContent> = {
  checking: {
    title: "Checking your subscription",
    description:
      "We’re waiting for the signed billing update and checking your account. This may take a moment.",
    showRetry: true,
  },
  confirmed: {
    title: "Your Pro subscription is confirmed",
    description:
      "ApplyCraft has received and verified your subscription update. Your plan and credits are now shown in billing.",
    showRetry: false,
  },
  pending: {
    title: "We’re still confirming your payment",
    description:
      "Your checkout return does not activate a plan by itself. We haven’t received a verified subscription update yet. You can check billing again shortly.",
    showRetry: true,
  },
  error: {
    title: "We couldn’t check your billing status",
    description:
      "Please try again. Your plan changes only after the billing status is verified by ApplyCraft.",
    showRetry: true,
  },
};

export function getBillingReturnContent(
  state: BillingReturnState,
): BillingReturnContent {
  return BILLING_RETURN_CONTENT[state];
}
