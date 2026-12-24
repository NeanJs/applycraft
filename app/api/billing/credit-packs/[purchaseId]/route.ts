import { auth } from "@clerk/nextjs/server";
import { syncUser } from "@/app/lib/sync-user";
import { prisma } from "@/app/lib/prisma";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ purchaseId: string }> },
) {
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

  const { purchaseId } = await params;
  const purchase = await prisma.creditPackPurchase.findFirst({
    where: { id: purchaseId, userId: user.id },
    select: { status: true, creditsGranted: true, updatedAt: true },
  });
  if (!purchase) {
    return Response.json(
      { error: "Credit pack purchase not found." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  return Response.json(
    {
      status: purchase.status,
      credits: purchase.creditsGranted,
      updatedAt: purchase.updatedAt.toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ purchaseId: string }> },
) {
  const { userId } = await auth();
  if (!userId) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  const user = await syncUser();
  if (!user) {
    return Response.json({ error: "User not found." }, { status: 404 });
  }

  const { purchaseId } = await params;
  const canceled = await prisma.creditPackPurchase.updateMany({
    where: {
      id: purchaseId,
      userId: user.id,
      status: "PENDING",
      providerPaymentId: null,
    },
    data: { status: "CANCELED" },
  });
  const purchase = await prisma.creditPackPurchase.findFirst({
    where: { id: purchaseId, userId: user.id },
    select: { status: true },
  });
  if (!purchase) {
    return Response.json(
      { error: "Credit pack purchase not found." },
      { status: 404 },
    );
  }

  return Response.json(
    { status: canceled.count === 1 ? "CANCELED" : purchase.status },
    { headers: { "Cache-Control": "no-store" } },
  );
}
