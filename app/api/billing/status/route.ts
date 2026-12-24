import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/app/lib/prisma";
import { getUserEntitlements } from "@/app/lib/billing/entitlements";
import { syncUser } from "@/app/lib/sync-user";

export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  const user = await syncUser();
  if (!user) {
    return Response.json({ error: "User not found." }, { status: 404 });
  }

  const [entitlements, subscription] = await Promise.all([
    getUserEntitlements(user.id),
    prisma.subscription.findFirst({
      where: {
        userId: user.id,
        provider: "DODO",
        planKey: "PRO",
        status: { in: ["ACTIVE", "CANCELED"] },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        billingInterval: true,
        status: true,
        currentPeriodEnd: true,
      },
    }),
  ]);
  const confirmed =
    entitlements.planKey === "PRO" &&
    !!subscription?.currentPeriodEnd &&
    subscription.currentPeriodEnd > new Date();

  return Response.json(
    {
      confirmed,
      billingInterval: confirmed ? subscription.billingInterval : null,
      accessEndsAt: confirmed ? subscription.currentPeriodEnd : null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
