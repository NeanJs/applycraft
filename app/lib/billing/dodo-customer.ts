import "server-only";
import { Prisma } from "@prisma/client";
import { getDodoClient } from "./dodo-client";
import type { CheckoutUser } from "./dodo-checkout-handler";
import { prisma } from "@/app/lib/prisma";

const DODO_PROVIDER = "DODO";

export async function getOrCreateDodoCustomer(user: CheckoutUser) {
  const existing = await prisma.billingCustomer.findUnique({
    where: { userId_provider: { userId: user.id, provider: DODO_PROVIDER } },
  });
  if (existing) return existing;

  const customer = await getDodoClient().customers.create({
    email: user.email,
    name: user.email,
    metadata: { applycraft_user_id: user.id },
  });

  try {
    return await prisma.billingCustomer.create({
      data: {
        userId: user.id,
        provider: DODO_PROVIDER,
        providerCustomerId: customer.customer_id,
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const concurrentlyCreated = await prisma.billingCustomer.findUnique({
        where: {
          userId_provider: { userId: user.id, provider: DODO_PROVIDER },
        },
      });
      if (concurrentlyCreated) return concurrentlyCreated;
    }
    throw error;
  }
}
