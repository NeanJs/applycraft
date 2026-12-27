import { auth } from "@clerk/nextjs/server";
import {
  getDodoClient,
  getDodoCreditPack,
  getDodoCreditPackDetails,
  getDodoReturnUrl,
} from "@/app/lib/billing/dodo-client";
import {
  createDodoCreditPackCheckoutHandler,
  type CreditPackCheckoutUser,
} from "@/app/lib/billing/dodo-credit-pack-checkout-handler";
import { getOrCreateDodoCustomer } from "@/app/lib/billing/dodo-customer";
import { prisma } from "@/app/lib/prisma";
import { syncUser } from "@/app/lib/sync-user";

export const POST = createDodoCreditPackCheckoutHandler({
  async getAuthenticatedUser() {
    const { userId } = await auth();
    if (!userId) return null;

    const user = await syncUser();
    return user ? { id: user.id, email: user.email } : null;
  },
  async createPurchase(user: CreditPackCheckoutUser, productKey) {
    const product = getDodoCreditPack(productKey);
    const details = getDodoCreditPackDetails(productKey);
    return prisma.creditPackPurchase.create({
      data: {
        userId: user.id,
        productKey,
        providerProductId: product.productId,
        creditsGranted: details.credits,
        amountMinor: details.priceMinor,
        currency: details.currency,
        status: "PENDING",
      },
      select: { id: true },
    });
  },
  async createCheckoutUrl(user, purchaseId, productKey) {
    const product = getDodoCreditPack(productKey);
    const customer = await getOrCreateDodoCustomer(user);
    const returnUrl = new URL("/billing", getDodoReturnUrl());
    returnUrl.searchParams.set("purchaseId", purchaseId);

    const cancelUrl = new URL(returnUrl);
    cancelUrl.searchParams.set("checkout", "cancelled");

    const session = await getDodoClient().checkoutSessions.create({
      product_cart: [{ product_id: product.productId, quantity: 1 }],
      customer: { customer_id: customer.providerCustomerId },
      metadata: {
        applycraft_user_id: user.id,
        applycraft_credit_purchase_id: purchaseId,
        applycraft_credit_pack_key: productKey,
      },
      return_url: returnUrl.toString(),
      cancel_url: cancelUrl.toString(),
    });

    if (!session.checkout_url) {
      throw new Error("Dodo Payments did not return a checkout URL.");
    }

    return session.checkout_url;
  },
  async cancelPurchase(purchaseId) {
    await prisma.creditPackPurchase.updateMany({
      where: { id: purchaseId, status: "PENDING" },
      data: { status: "CANCELED" },
    });
  },
});
