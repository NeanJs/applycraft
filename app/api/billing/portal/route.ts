import { auth } from "@clerk/nextjs/server";
import { getDodoClient, getDodoReturnUrl } from "@/app/lib/billing/dodo-client";
import { createDodoPortalHandler } from "@/app/lib/billing/dodo-portal-handler";
import { prisma } from "@/app/lib/prisma";
import { syncUser } from "@/app/lib/sync-user";

export const POST = createDodoPortalHandler({
  async getAuthenticatedUser() {
    const { userId } = await auth();
    if (!userId) return null;

    const user = await syncUser();
    return user ? { id: user.id } : null;
  },
  async getOwnedCustomerId(userId) {
    const customer = await prisma.billingCustomer.findUnique({
      where: { userId_provider: { userId, provider: "DODO" } },
      select: { providerCustomerId: true },
    });
    return customer?.providerCustomerId ?? null;
  },
  async createPortalUrl(customerId) {
    const returnUrl = new URL("/billing", getDodoReturnUrl()).toString();
    const portal = await getDodoClient().customers.customerPortal.create(
      customerId,
      { return_url: returnUrl },
    );
    if (!portal.link) throw new Error("Dodo Payments did not return a portal URL.");
    return portal.link;
  },
});
