import { auth } from "@clerk/nextjs/server";
import { Prisma } from "@prisma/client";
import { syncUser } from "@/app/lib/sync-user";
import { prisma } from "@/app/lib/prisma";
import { getDodoClient } from "@/app/lib/billing/dodo-client";
import { recoverCreditPackPurchase } from "@/app/lib/billing/dodo-webhook-processor";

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
  request: Request,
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
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Malformed JSON request body." },
      { status: 400 },
    );
  }
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    !("action" in body) ||
    (body.action !== "cancel" && body.action !== "recover")
  ) {
    return Response.json(
      { error: "Unsupported purchase action." },
      { status: 400 },
    );
  }
  const action = body.action;

  if (action === "recover") {
    const purchase = await prisma.creditPackPurchase.findFirst({
      where: { id: purchaseId, userId: user.id },
      select: { status: true, providerPaymentId: true },
    });
    if (!purchase) {
      return Response.json(
        { error: "Credit pack purchase not found." },
        { status: 404 },
      );
    }
    if (purchase.status === "PAID") {
      return Response.json(
        { status: "PAID" },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    if (
      purchase.status === "REFUNDED" ||
      purchase.status === "DISPUTED"
    ) {
      return Response.json(
        { status: purchase.status },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    if (
      purchase.status !== "RECONCILIATION_REQUIRED" ||
      !purchase.providerPaymentId
    ) {
      return Response.json(
        { status: "RECONCILIATION_REQUIRED" },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    try {
      const payment = await getDodoClient().payments.retrieve(
        purchase.providerPaymentId,
      );
      const status = await prisma.$transaction(
        (tx) => recoverCreditPackPurchase(tx, purchaseId, payment),
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      return Response.json(
        { status },
        { headers: { "Cache-Control": "no-store" } },
      );
    } catch {
      return Response.json(
        { error: "The purchase could not be safely verified." },
        { status: 422 },
      );
    }
  }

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
