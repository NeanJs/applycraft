import { auth } from "@clerk/nextjs/server";
import { syncUser } from "@/app/lib/sync-user";
import { getCreditStatus } from "@/app/lib/billing/credits";

export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return Response.json(
      { error: "Unauthorized." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const user = await syncUser();
  if (!user) {
    return Response.json(
      { error: "User not found." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  const credits = await getCreditStatus(user.id);
  return Response.json(
    {
      planKey: credits.planKey,
      allowance: credits.allowance,
      used: credits.used,
      reserved: credits.reserved,
      available: credits.available,
      monthlyUsed: credits.monthlyUsed,
      monthlyReserved: credits.monthlyReserved,
      monthlyAvailable: credits.monthlyAvailable,
      purchasedUsed: credits.purchasedUsed,
      purchasedReserved: credits.purchasedReserved,
      purchasedAvailable: credits.purchasedAvailable,
      resetAt: credits.resetAt.toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
