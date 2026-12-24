import { auth } from "@clerk/nextjs/server";
import {
  getDodoClient,
  getDodoProductId,
  getDodoReturnUrl,
} from "@/app/lib/billing/dodo-client";
import {
  createDodoCheckoutHandler,
  type CheckoutPlanKey,
} from "@/app/lib/billing/dodo-checkout-handler";
import { getOrCreateDodoCustomer } from "@/app/lib/billing/dodo-customer";
import { getUserEntitlements } from "@/app/lib/billing/entitlements";
import { getBillingPlan } from "@/app/lib/billing/catalog";
import { prisma } from "@/app/lib/prisma";
import { syncUser } from "@/app/lib/sync-user";
import { getCheckoutCancellationUrl } from "@/app/lib/billing/pricing-flow";

export const POST = createDodoCheckoutHandler({
  async getAuthenticatedUser() {
    const { userId } = await auth();
    if (!userId) return null;

    const user = await syncUser();
    return user ? { id: user.id, email: user.email } : null;
  },
  async hasActiveProSubscription(userId) {
    const [entitlements, activeSubscription] = await Promise.all([
      getUserEntitlements(userId),
      prisma.subscription.findFirst({
        where: {
          userId,
          provider: "DODO",
          planKey: "PRO",
          status: "ACTIVE",
        },
        select: { id: true },
      }),
    ]);
    return entitlements.planKey === "PRO" || activeSubscription !== null;
  },
  async createCheckoutUrl(user, planKey: CheckoutPlanKey) {
    const plan = await getBillingPlan(planKey);
    const expectedInterval = planKey === "PRO_MONTHLY" ? "MONTHLY" : "YEARLY";
    if (!plan || plan.billingInterval !== expectedInterval) {
      throw new Error("The selected billing plan is not active.");
    }

    const productId = getDodoProductId(planKey);
    const returnUrl = getDodoReturnUrl();
    const customer = await getOrCreateDodoCustomer(user);
    try {
      const session = await getDodoClient().checkoutSessions.create({
        product_cart: [{ product_id: productId, quantity: 1 }],
        customer: { customer_id: customer.providerCustomerId },
        metadata: {
          applycraft_user_id: user.id,
          applycraft_plan_key: planKey,
        },
        subscription_data: { trial_period_days: 0 },
        return_url: returnUrl,
        cancel_url: getCheckoutCancellationUrl(returnUrl, planKey),
      });

      if (!session.checkout_url) {
        throw new Error("Dodo Payments did not return a checkout URL.");
      }

      return session.checkout_url;
    } catch (error) {
      console.error("[DODO CHECKOUT ERROR]", {
        message: error instanceof Error ? error.message : String(error),
        name: error instanceof Error ? error.name : undefined,
        status: (error as { status?: number })?.status,
      });

      throw error;
    }
  },
});
