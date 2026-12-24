import { Webhooks } from "@dodopayments/nextjs";
import { Prisma } from "@prisma/client";
import type { NextRequest } from "next/server";
import {
  DodoConfigurationError,
  getDodoProductId,
  getDodoWebhookKey,
} from "@/app/lib/billing/dodo-client";
import { processDodoWebhookEvent } from "@/app/lib/billing/dodo-webhook-processor";
import { prisma } from "@/app/lib/prisma";

export async function POST(request: NextRequest) {
  const eventId = request.headers.get("webhook-id");
  if (!eventId) {
    return Response.json({ error: "Missing webhook ID." }, { status: 400 });
  }

  let webhookKey: string;
  try {
    webhookKey = getDodoWebhookKey();
  } catch (error) {
    if (error instanceof DodoConfigurationError) {
      return Response.json(
        { error: "Webhook verification is not configured." },
        { status: 503 },
      );
    }
    throw error;
  }

  const handler = Webhooks({
    webhookKey,
    async onPayload(event) {
      try {
        await prisma.$transaction(
          (tx) =>
            processDodoWebhookEvent(
              tx,
              eventId,
              event,
              {
                PRO_MONTHLY: getDodoProductId("PRO_MONTHLY"),
                PRO_ANNUAL: getDodoProductId("PRO_ANNUAL"),
              },
            ),
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
      } catch (error) {
        const existing = await prisma.billingEvent.findUnique({
          where: {
            provider_providerEventId: {
              provider: "DODO",
              providerEventId: eventId,
            },
          },
          select: { status: true },
        });
        if (existing?.status === "PROCESSED") return;
        throw error;
      }
    },
  });

  return handler(request);
}
