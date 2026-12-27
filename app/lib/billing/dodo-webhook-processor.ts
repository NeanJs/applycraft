import {
  PaymentSchema,
  RefundSchema,
  SubscriptionSchema,
  DisputeSchema,
  type WebhookPayload,
} from "@dodopayments/core/schemas";
import type { Prisma } from "@prisma/client";
import type { infer as Infer } from "zod/v3";
import type { DodoCreditPackKey, DodoPlanKey } from "./dodo-client";

const PROVIDER = "DODO";

type DodoProductIds = Readonly<Record<DodoPlanKey, string>>;
type Transaction = Prisma.TransactionClient;

type SubscriptionWebhookEvent = {
  business_id: string;
  type: `subscription.${string}`;
  timestamp: Date;
  data: Infer<typeof SubscriptionSchema>;
};

type PaymentWebhookEvent = {
  business_id: string;
  type:
    | "payment.succeeded"
    | "payment.failed"
    | "payment.processing"
    | "payment.cancelled";
  timestamp: Date;
  data: Infer<typeof PaymentSchema>;
};

type DisputeWebhookEvent = {
  type:
    | "dispute.opened"
    | "dispute.won"
    | "dispute.lost"
    | "dispute.expired"
    | "dispute.accepted"
    | "dispute.cancelled"
    | "dispute.challenged";
  timestamp: Date;
  data: {
    payment_id: string;
    customer: { customer_id: string };
  };
};

type RefundWebhookEvent = {
  business_id: string;
  type: "refund.succeeded";
  timestamp: Date;
  data: Infer<typeof RefundSchema>;
};

function isSubscriptionEventType(
  value: string,
): value is `subscription.${string}` {
  return value.startsWith("subscription.");
}

function parseDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value instanceof Date ? value.getTime() : value);
  return Number.isFinite(date.getTime()) ? date : null;
}

function requiredEventDate(value: Date | string): Date {
  const date = parseDate(value);
  if (!date) throw new Error("Dodo webhook timestamp is invalid.");
  return date;
}

function getSubscriptionEvent(
  event: WebhookPayload,
): SubscriptionWebhookEvent | null {
  if (!isSubscriptionEventType(event.type)) return null;
  const data = SubscriptionSchema.safeParse(event.data);
  if (!data.success) {
    throw new Error("Dodo subscription webhook payload is invalid.");
  }
  return {
    business_id: event.business_id,
    type: event.type,
    timestamp: event.timestamp,
    data: data.data,
  };
}

function getPaymentEvent(event: WebhookPayload): PaymentWebhookEvent | null {
  if (
    event.type !== "payment.succeeded" &&
    event.type !== "payment.failed" &&
    event.type !== "payment.processing" &&
    event.type !== "payment.cancelled"
  ) {
    return null;
  }

  return {
    business_id: event.business_id,
    type: event.type,
    timestamp: event.timestamp,
    data: event.data as PaymentWebhookEvent["data"],
  };
}

function getDisputeEvent(event: WebhookPayload): DisputeWebhookEvent | null {
  if (
    event.type !== "dispute.opened" &&
    event.type !== "dispute.won" &&
    event.type !== "dispute.lost" &&
    event.type !== "dispute.expired" &&
    event.type !== "dispute.accepted" &&
    event.type !== "dispute.cancelled" &&
    event.type !== "dispute.challenged"
  ) {
    return null;
  }
  const parsed = DisputeSchema.safeParse(event.data);
  if (!parsed.success)
    throw new Error("Dodo dispute webhook payload is invalid.");
  return {
    type: event.type,
    timestamp: event.timestamp,
    data: {
      payment_id: parsed.data.payment_id,
      customer: { customer_id: parsed.data.customer.customer_id },
    },
  };
}

function getRefundEvent(event: WebhookPayload): RefundWebhookEvent | null {
  if (event.type !== "refund.succeeded") return null;
  const data = RefundSchema.safeParse(event.data);
  if (!data.success) {
    throw new Error("Dodo refund webhook payload is invalid.");
  }
  return {
    business_id: event.business_id,
    type: "refund.succeeded",
    timestamp: event.timestamp,
    data: data.data,
  };
}

function metadataString(value: unknown, key: string): string | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  const candidate = (value as Record<string, unknown>)[key];
  return typeof candidate === "string" ? candidate : null;
}

function compareEventOrder(
  leftTimestamp: string,
  leftId: string,
  rightTimestamp: string,
  rightId: string,
): number {
  const leftTime = Date.parse(leftTimestamp);
  const rightTime = Date.parse(rightTimestamp);
  if (leftTime !== rightTime) return leftTime - rightTime;
  return leftId.localeCompare(rightId);
}

function isSafeNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

interface CreditPackPaymentPayload {
  payment_id: string;
  currency: string;
  customer: { customer_id: string };
  metadata?: unknown;
  product_cart?: Array<{ product_id: string; quantity: number }> | null;
  total_amount: number;
  tax?: number | null;
  discount_id?: string | null;
  discounts?: unknown[] | null;
  status?: string | null;
}

function hasPaymentDiscount(payment: CreditPackPaymentPayload): boolean {
  const legacyDiscount =
    typeof payment.discount_id === "string" && payment.discount_id.trim() !== "";
  return legacyDiscount || (Array.isArray(payment.discounts) && payment.discounts.length > 0);
}

interface CreditPackPaymentValidation {
  validCart: boolean;
  validTax: boolean;
  validAmount: boolean;
  discounted: boolean;
  receivedTax: number | null;
  preTaxAmount: number | null;
}

function validateCreditPackPayment(
  payment: CreditPackPaymentPayload,
  purchase: {
    providerProductId: string;
    amountMinor: number;
    currency: string;
  },
): CreditPackPaymentValidation {
  const cart = payment.product_cart ?? [];
  const validCart =
    cart.length === 1 &&
    cart[0].product_id === purchase.providerProductId &&
    cart[0].quantity === 1;
  const validTotal = isSafeNonNegativeInteger(payment.total_amount);
  const tax = isSafeNonNegativeInteger(payment.tax) ? payment.tax : null;
  const validTax = tax !== null;
  const preTaxAmount =
    validTotal && validTax && tax !== null ? payment.total_amount - tax : null;
  const discounted = hasPaymentDiscount(payment);
  const validAmount =
    validTotal &&
    validTax &&
    preTaxAmount !== null &&
    preTaxAmount === purchase.amountMinor &&
    payment.currency === purchase.currency &&
    !discounted;

  return {
    validCart,
    validTax,
    validAmount,
    discounted,
    receivedTax: tax,
    preTaxAmount,
  };
}

async function isNewerEvent(
  tx: Transaction,
  eventId: string,
  timestamp: string,
  objectField: "subscriptionId" | "paymentId",
  objectId: string,
): Promise<boolean> {
  const previous = await tx.billingEvent.findMany({
    where: {
      provider: PROVIDER,
      status: "PROCESSED",
      payload: { path: [objectField], equals: objectId },
    },
    select: { providerEventId: true, payload: true },
  });

  return !previous.some((candidate) => {
    const previousTimestamp = metadataString(candidate.payload, "occurredAt");
    if (previousTimestamp === null) return true;
    return compareEventOrder(
      previousTimestamp,
      candidate.providerEventId,
      timestamp,
      eventId,
    ) >= 0;
  });
}

function getPlan(
  productId: string,
  productIds: DodoProductIds,
): { key: DodoPlanKey; interval: "MONTHLY" | "YEARLY" } | null {
  if (productId === productIds.PRO_MONTHLY) {
    return { key: "PRO_MONTHLY", interval: "MONTHLY" };
  }
  if (productId === productIds.PRO_ANNUAL) {
    return { key: "PRO_ANNUAL", interval: "YEARLY" };
  }
  return null;
}

function getLocalStatus(
  status: string,
  cancelAtPeriodEnd: boolean,
): "ACTIVE" | "PAST_DUE" | "CANCELED" | "EXPIRED" | "INCOMPLETE" {
  switch (status) {
    case "active":
      return cancelAtPeriodEnd ? "CANCELED" : "ACTIVE";
    case "cancelled":
      return "CANCELED";
    case "expired":
      return "EXPIRED";
    case "on_hold":
    case "past_due":
    case "paused":
      return "PAST_DUE";
    case "pending":
    case "failed":
    default:
      return "INCOMPLETE";
  }
}

async function getMappedCustomer(tx: Transaction, customerId: string) {
  const customer = await tx.billingCustomer.findUnique({
    where: {
      provider_providerCustomerId: {
        provider: PROVIDER,
        providerCustomerId: customerId,
      },
    },
    select: { id: true, userId: true },
  });
  if (!customer)
    throw new Error("Dodo customer is not mapped to an internal user.");
  return customer;
}

async function processSubscriptionEvent(
  tx: Transaction,
  eventId: string,
  event: SubscriptionWebhookEvent,
  productIds: DodoProductIds,
  eventRowId: string,
  occurredAt: Date,
): Promise<void> {
  const data = event.data;
  const subscriptionId = data.subscription_id;
  const plan = getPlan(data.product_id, productIds);
  const cancelAtPeriodEnd = data.cancel_at_next_billing_date;
  const eventTimestamp = occurredAt.toISOString();

  await tx.billingEvent.update({
    where: { id: eventRowId },
    data: {
      payload: {
        subscriptionId,
        occurredAt: eventTimestamp,
        productId: data.product_id,
        status: data.status,
      },
    },
  });

  if (!plan) return;
  if (
    !(await isNewerEvent(
      tx,
      eventId,
      eventTimestamp,
      "subscriptionId",
      subscriptionId,
    ))
  ) {
    return;
  }

  const customer = await getMappedCustomer(tx, data.customer.customer_id);
  const current = await tx.subscription.findUnique({
    where: {
      provider_providerSubscriptionId: {
        provider: PROVIDER,
        providerSubscriptionId: subscriptionId,
      },
    },
  });

  if (current && current.userId !== customer.userId) {
    throw new Error("Dodo subscription ownership does not match.");
  }

  const status = getLocalStatus(data.status, cancelAtPeriodEnd);
  const currentPeriodStart = parseDate(data.previous_billing_date);
  const currentPeriodEnd = parseDate(data.next_billing_date);
  const canceledAt = parseDate(data.cancelled_at);
  const endedAt =
    status === "EXPIRED"
      ? (parseDate(data.expires_at) ?? occurredAt)
      : status === "CANCELED" && !cancelAtPeriodEnd
        ? (canceledAt ?? occurredAt)
        : null;
  const subscriptionData = {
    billingCustomerId: customer.id,
    userId: customer.userId,
    planKey: "PRO",
    billingInterval: plan.interval,
    status,
    trialStart: null,
    trialEnd: null,
    currentPeriodStart,
    currentPeriodEnd,
    cancelAtPeriodEnd,
    canceledAt,
    endedAt,
    provider: PROVIDER,
    providerSubscriptionId: subscriptionId,
    updatedAt: occurredAt,
  } as const;

  if (!current) {
    await tx.subscription.create({
      data: {
        ...subscriptionData,
        createdAt: parseDate(data.created_at) ?? occurredAt,
      },
    });
    return;
  }

  await tx.subscription.update({
    where: { id: current.id },
    data: subscriptionData,
  });
}

function getCreditPackKey(value: string | null): DodoCreditPackKey | null {
  return value === "starter" || value === "plus" || value === "pro"
    ? value
    : null;
}

async function processCreditPackPayment(
  tx: Transaction,
  eventId: string,
  event: PaymentWebhookEvent,
  eventRowId: string,
  occurredAt: Date,
): Promise<void> {
  const payment = event.data;
  const purchaseId = metadataString(
    payment.metadata,
    "applycraft_credit_purchase_id",
  );
  if (!purchaseId) return;

  const productKey = getCreditPackKey(
    metadataString(payment.metadata, "applycraft_credit_pack_key"),
  );
  const purchase = await tx.creditPackPurchase.findUnique({
    where: { id: purchaseId },
    select: {
      id: true,
      userId: true,
      productKey: true,
      providerProductId: true,
      providerPaymentId: true,
      creditsGranted: true,
      creditsUsed: true,
      creditsReserved: true,
      amountMinor: true,
      currency: true,
      status: true,
    },
  });
  if (!purchase || !productKey) {
    throw new Error(
      "Dodo credit-pack payment is awaiting its purchase record.",
    );
  }

  const mappedCustomer = await getMappedCustomer(
    tx,
    payment.customer.customer_id,
  );
  if (
    mappedCustomer.userId !== purchase.userId ||
    metadataString(payment.metadata, "applycraft_user_id") !==
      purchase.userId ||
    purchase.productKey !== productKey ||
    purchase.creditsGranted <= 0 ||
    (purchase.providerPaymentId !== null &&
      purchase.providerPaymentId !== payment.payment_id)
  ) {
    throw new Error(
      "Dodo credit-pack payment ownership or product does not match.",
    );
  }

  const validation = validateCreditPackPayment(payment, purchase);
  const { validCart, validAmount, validTax, discounted, receivedTax, preTaxAmount } =
    validation;
  const eventTimestamp = occurredAt.toISOString();
  await tx.billingEvent.update({
    where: { id: eventRowId },
    data: {
      payload: {
        paymentId: payment.payment_id,
        creditPurchaseId: purchase.id,
        occurredAt: eventTimestamp,
        status: event.type,
        receivedAmount: payment.total_amount,
        receivedTax,
        preTaxAmount,
        receivedCurrency: payment.currency,
        validCart,
        validTax,
        validAmount,
        discounted,
      },
    },
  });

  if (
    !(await isNewerEvent(
      tx,
      eventId,
      eventTimestamp,
      "paymentId",
      payment.payment_id,
    ))
  ) {
    return;
  }

  let status = purchase.status;
  let paidAt: Date | null | undefined;
  if (event.type === "payment.succeeded") {
    if (
      purchase.status !== "REFUNDED" &&
      purchase.status !== "DISPUTED" &&
      purchase.status !== "RECONCILIATION_REQUIRED"
    ) {
      status = validCart && validAmount ? "PAID" : "RECONCILIATION_REQUIRED";
      paidAt = validCart && validAmount ? occurredAt : null;
    }
  } else if (event.type === "payment.failed" && purchase.status === "PENDING") {
    status = "FAILED";
  } else if (
    event.type === "payment.cancelled" &&
    purchase.status === "PENDING"
  ) {
    status = "CANCELED";
  }

  await tx.creditPackPurchase.update({
    where: { id: purchase.id },
    data: {
      providerPaymentId: payment.payment_id,
      status,
      ...(paidAt !== undefined ? { paidAt } : {}),
    },
  });
}

export async function recoverCreditPackPurchase(
  tx: Transaction,
  purchaseId: string,
  payment: CreditPackPaymentPayload,
  recoveredAt = new Date(),
): Promise<"PAID" | "RECONCILIATION_REQUIRED" | "REFUNDED" | "DISPUTED"> {
  const purchase = await tx.creditPackPurchase.findUnique({
    where: { id: purchaseId },
    select: {
      id: true,
      userId: true,
      productKey: true,
      providerProductId: true,
      providerPaymentId: true,
      creditsGranted: true,
      creditsUsed: true,
      creditsReserved: true,
      amountMinor: true,
      currency: true,
      status: true,
      paidAt: true,
      refundedAt: true,
    },
  });
  if (!purchase) throw new Error("The credit-pack purchase was not found.");

  if (purchase.status === "PAID") return "PAID";
  if (purchase.status === "REFUNDED") return "REFUNDED";
  if (purchase.status === "DISPUTED") return "DISPUTED";
  if (purchase.status !== "RECONCILIATION_REQUIRED") {
    throw new Error("Only reconciliation-required purchases may be recovered.");
  }
  if (!purchase.providerPaymentId || purchase.providerPaymentId !== payment.payment_id) {
    throw new Error("The Dodo payment ID does not match the purchase.");
  }

  const productKey = getCreditPackKey(
    metadataString(payment.metadata, "applycraft_credit_pack_key"),
  );
  const mappedCustomer = await getMappedCustomer(
    tx,
    payment.customer.customer_id,
  );
  const ownershipValid =
    mappedCustomer.userId === purchase.userId &&
    metadataString(payment.metadata, "applycraft_user_id") === purchase.userId &&
    metadataString(
      payment.metadata,
      "applycraft_credit_purchase_id",
    ) === purchase.id &&
    purchase.productKey === productKey &&
    purchase.creditsGranted > 0;
  const validation = validateCreditPackPayment(payment, purchase);
  const succeeded =
    payment.status === "succeeded" &&
    ownershipValid &&
    validation.validCart &&
    validation.validAmount &&
    !validation.discounted;

  const laterEvents = await tx.billingEvent.findMany({
    where: {
      provider: PROVIDER,
      status: "PROCESSED",
      payload: { path: ["paymentId"], equals: payment.payment_id },
    },
    select: {
      id: true,
      providerEventId: true,
      eventType: true,
      payload: true,
    },
  });
  const refundOrDisputeBlocksRecovery = (() => {
    const refundEvents = laterEvents.filter((row) =>
      row.eventType.startsWith("refund."),
    );
    if (refundEvents.length > 0) return true;

    const disputeEvents = laterEvents.filter((row) =>
      row.eventType.startsWith("dispute."),
    );
    if (disputeEvents.length === 0) return false;

    let latestDispute:
      | (typeof disputeEvents)[number]
      | null = null;
    for (const disputeEvent of disputeEvents) {
      const timestamp = metadataString(disputeEvent.payload, "occurredAt");
      if (!timestamp || !disputeEvent.providerEventId) return true;
      if (!latestDispute) {
        latestDispute = disputeEvent;
        continue;
      }
      const latestTimestamp = metadataString(
        latestDispute.payload,
        "occurredAt",
      );
      if (!latestTimestamp) return true;
      if (
        compareEventOrder(
          latestTimestamp,
          latestDispute.providerEventId,
          timestamp,
          disputeEvent.providerEventId,
        ) < 0
      ) {
        latestDispute = disputeEvent;
      }
    }
    return latestDispute?.eventType !== "dispute.won";
  })();
  const originalSuccessEvents = laterEvents.filter(
    (row) => row.eventType === "payment.succeeded",
  );

  const decision =
    succeeded &&
    !refundOrDisputeBlocksRecovery &&
    originalSuccessEvents.length > 0
      ? "PAID"
      : "RECONCILIATION_REQUIRED";

  for (const event of originalSuccessEvents) {
    const existingPayload =
      event.payload &&
      typeof event.payload === "object" &&
      !Array.isArray(event.payload)
        ? (event.payload as Prisma.InputJsonObject)
        : {};
    await tx.billingEvent.update({
      where: { id: event.id },
      data: {
        payload: {
          ...existingPayload,
          recovery: {
            attemptedAt: recoveredAt.toISOString(),
            decision,
            ownershipValid,
            validCart: validation.validCart,
            validTax: validation.validTax,
            validAmount: validation.validAmount,
            discounted: validation.discounted,
            receivedAmount: payment.total_amount,
            receivedTax: validation.receivedTax,
            preTaxAmount: validation.preTaxAmount,
            receivedCurrency: payment.currency,
            laterRefundOrDisputeBlocked: refundOrDisputeBlocksRecovery,
            originalSuccessEventFound: true,
          },
        },
      },
    });
  }

  if (decision !== "PAID") return "RECONCILIATION_REQUIRED";

  await tx.creditPackPurchase.update({
    where: { id: purchase.id },
    data: {
      status: "PAID",
      paidAt: recoveredAt,
    },
  });
  return "PAID";
}

async function processPaymentEvent(
  tx: Transaction,
  eventId: string,
  event: PaymentWebhookEvent,
  eventRowId: string,
  occurredAt: Date,
): Promise<void> {
  const payment = event.data;
  const paymentId = payment.payment_id;
  const subscriptionId = payment.subscription_id ?? null;
  const eventTimestamp = occurredAt.toISOString();

  await tx.billingEvent.update({
    where: { id: eventRowId },
    data: {
      payload: {
        paymentId,
        subscriptionId: subscriptionId ?? null,
        occurredAt: eventTimestamp,
        status: event.type,
      },
    },
  });

  const isLatestPayment = await isNewerEvent(
    tx,
    eventId,
    eventTimestamp,
    "paymentId",
    paymentId,
  );
  if (!subscriptionId) {
    await processCreditPackPayment(tx, eventId, event, eventRowId, occurredAt);
    return;
  }

  let subscription = null;
  subscription = await tx.subscription.findUnique({
    where: {
      provider_providerSubscriptionId: {
        provider: PROVIDER,
        providerSubscriptionId: subscriptionId,
      },
    },
  });

  if (!subscription) {
    throw new Error("Dodo payment is awaiting its subscription event.");
  }

  if (isLatestPayment) {
    const customer = await getMappedCustomer(tx, payment.customer.customer_id);
    if (customer.userId !== subscription.userId) {
      throw new Error("Dodo payment ownership does not match.");
    }
  }

  if (event.type === "payment.failed") {
    if (
      await isNewerEvent(
        tx,
        eventId,
        eventTimestamp,
        "subscriptionId",
        subscriptionId,
      )
    ) {
      await tx.subscription.update({
        where: { id: subscription.id },
        data: { status: "PAST_DUE", updatedAt: occurredAt },
      });
    }
  }

  if (!isLatestPayment) {
    return;
  }

  const amount = payment.total_amount;
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new Error("Dodo payment amount is invalid.");
  }

  await tx.invoice.upsert({
    where: {
      provider_providerInvoiceId: {
        provider: PROVIDER,
        providerInvoiceId: paymentId,
      },
    },
    create: {
      userId: subscription.userId,
      subscriptionId: subscription.id,
      provider: PROVIDER,
      providerInvoiceId: paymentId,
      amountDue: amount,
      amountPaid: event.type === "payment.succeeded" ? amount : 0,
      currency: payment.currency,
      status: event.type === "payment.succeeded" ? "PAID" : "OPEN",
      description: "ApplyCraft Pro subscription payment",
      periodStart: null,
      periodEnd: null,
      paidAt: event.type === "payment.succeeded" ? occurredAt : null,
      createdAt: occurredAt,
    },
    update: {
      subscriptionId: subscription.id,
      amountDue: amount,
      amountPaid: event.type === "payment.succeeded" ? amount : 0,
      currency: payment.currency,
      status: event.type === "payment.succeeded" ? "PAID" : "OPEN",
      periodStart: null,
      periodEnd: null,
      paidAt: event.type === "payment.succeeded" ? occurredAt : null,
    },
  });
}

async function processRefundEvent(
  tx: Transaction,
  eventId: string,
  event: RefundWebhookEvent,
  eventRowId: string,
  occurredAt: Date,
): Promise<void> {
  const refund = event.data;
  const eventTimestamp = occurredAt.toISOString();
  const creditPurchase = await tx.creditPackPurchase.findFirst({
    where: {
      provider: PROVIDER,
      providerPaymentId: refund.payment_id,
    },
  });
  if (creditPurchase) {
    const customer = await getMappedCustomer(tx, refund.customer.customer_id);
    if (customer.userId !== creditPurchase.userId) {
      throw new Error("Dodo credit-pack refund ownership does not match.");
    }

    await tx.billingEvent.update({
      where: { id: eventRowId },
      data: {
        payload: {
          paymentId: refund.payment_id,
          refundId: refund.refund_id,
          creditPurchaseId: creditPurchase.id,
          occurredAt: eventTimestamp,
          isPartial: refund.is_partial,
        },
      },
    });

    if (
      !(await isNewerEvent(
        tx,
        eventId,
        eventTimestamp,
        "paymentId",
        refund.payment_id,
      ))
    ) {
      return;
    }

    await tx.creditPackPurchase.update({
      where: { id: creditPurchase.id },
      data: {
        status:
          !refund.is_partial &&
          creditPurchase.creditsUsed === 0 &&
          creditPurchase.creditsReserved === 0
            ? "REFUNDED"
            : "RECONCILIATION_REQUIRED",
        refundedAt: occurredAt,
      },
    });
    return;
  }

  const invoice = await tx.invoice.findUnique({
    where: {
      provider_providerInvoiceId: {
        provider: PROVIDER,
        providerInvoiceId: refund.payment_id,
      },
    },
  });

  if (!invoice) {
    const mappedCustomer = await tx.billingCustomer.findUnique({
      where: {
        provider_providerCustomerId: {
          provider: PROVIDER,
          providerCustomerId: refund.customer.customer_id,
        },
      },
      select: { id: true },
    });
    if (mappedCustomer) {
      throw new Error("Dodo refund is awaiting its matching invoice.");
    }
    await tx.billingEvent.update({
      where: { id: eventRowId },
      data: {
        payload: {
          refundId: refund.refund_id,
          paymentId: refund.payment_id,
          occurredAt: eventTimestamp,
        },
      },
    });
    return;
  }

  const subscription = invoice.subscriptionId
    ? await tx.subscription.findUnique({
        where: { id: invoice.subscriptionId },
      })
    : null;
  const customer = await getMappedCustomer(tx, refund.customer.customer_id);
  if (
    customer.userId !== invoice.userId ||
    subscription?.userId !== customer.userId
  ) {
    throw new Error("Dodo refund ownership does not match.");
  }

  await tx.billingEvent.update({
    where: { id: eventRowId },
    data: {
      payload: {
        refundId: refund.refund_id,
        paymentId: refund.payment_id,
        subscriptionId: subscription.providerSubscriptionId,
        occurredAt: eventTimestamp,
        isPartial: refund.is_partial,
      },
    },
  });

  const refundAmount = refund.amount;
  const fullRefund = !refund.is_partial;
  if (fullRefund) {
    await tx.invoice.update({
      where: { id: invoice.id },
      data: { amountPaid: 0, status: "VOID" },
    });
  } else if (
    typeof refundAmount === "number" &&
    Number.isSafeInteger(refundAmount) &&
    refundAmount > 0
  ) {
    await tx.invoice.update({
      where: { id: invoice.id },
      data: { amountPaid: Math.max(0, invoice.amountPaid - refundAmount) },
    });
  }

  const coversCurrentPeriod =
    !!subscription?.currentPeriodStart &&
    !!subscription.currentPeriodEnd &&
    (invoice.periodEnd
      ? invoice.periodEnd >= subscription.currentPeriodEnd
      : invoice.createdAt >= subscription.currentPeriodStart &&
        invoice.createdAt < subscription.currentPeriodEnd);
  if (
    fullRefund &&
    subscription &&
    subscription.providerSubscriptionId &&
    coversCurrentPeriod &&
    (await isNewerEvent(
      tx,
      eventId,
      eventTimestamp,
      "subscriptionId",
      subscription.providerSubscriptionId,
    ))
  ) {
    await tx.subscription.update({
      where: { id: subscription.id },
      data: {
        status: "CANCELED",
        cancelAtPeriodEnd: false,
        canceledAt: occurredAt,
        endedAt: occurredAt,
        updatedAt: occurredAt,
      },
    });
  }
}

async function processCreditPackDisputeEvent(
  tx: Transaction,
  eventId: string,
  event: DisputeWebhookEvent,
  eventRowId: string,
): Promise<void> {
  const paymentId = event.data.payment_id;
  const purchase = await tx.creditPackPurchase.findFirst({
    where: { provider: PROVIDER, providerPaymentId: paymentId },
  });
  if (!purchase) return;

  const customer = await getMappedCustomer(tx, event.data.customer.customer_id);
  if (customer.userId !== purchase.userId) {
    throw new Error("Dodo credit-pack dispute ownership does not match.");
  }

  const occurredAt = requiredEventDate(event.timestamp);
  const eventTimestamp = occurredAt.toISOString();
  await tx.billingEvent.update({
    where: { id: eventRowId },
    data: {
      payload: {
        paymentId,
        creditPurchaseId: purchase.id,
        occurredAt: eventTimestamp,
        status: event.type,
      },
    },
  });

  if (
    !(await isNewerEvent(tx, eventId, eventTimestamp, "paymentId", paymentId))
  ) {
    return;
  }

  const status =
    event.type === "dispute.opened" || event.type === "dispute.challenged"
      ? purchase.status === "PAID" || purchase.status === "PENDING"
        ? "DISPUTED"
        : purchase.status
      : event.type === "dispute.lost" ||
          event.type === "dispute.expired" ||
          event.type === "dispute.accepted"
        ? purchase.status === "PAID" || purchase.status === "DISPUTED"
          ? "RECONCILIATION_REQUIRED"
          : purchase.status
        : purchase.status === "DISPUTED"
          ? purchase.paidAt !== null && purchase.refundedAt === null
            ? "PAID"
            : "RECONCILIATION_REQUIRED"
          : purchase.status;
  await tx.creditPackPurchase.update({
    where: { id: purchase.id },
    data: { status },
  });
}

export async function processDodoWebhookEvent(
  tx: Transaction,
  eventId: string,
  event: WebhookPayload,
  productIds: DodoProductIds,
): Promise<void> {
  const occurredAt = requiredEventDate(event.timestamp);
  const eventTimestamp = occurredAt.toISOString();
  const subscriptionEvent = getSubscriptionEvent(event);
  const paymentEvent = getPaymentEvent(event);
  const refundEvent = getRefundEvent(event);
  const disputeEvent = getDisputeEvent(event);
  let payload: Prisma.InputJsonObject = {
    occurredAt: eventTimestamp,
  };

  if (subscriptionEvent) {
    payload = {
      ...payload,
      subscriptionId: subscriptionEvent.data.subscription_id,
      productId: subscriptionEvent.data.product_id,
    };
  } else if (paymentEvent) {
    payload = {
      ...payload,
      paymentId: paymentEvent.data.payment_id,
      subscriptionId: paymentEvent.data.subscription_id ?? null,
    };
  } else if (refundEvent) {
    payload = {
      ...payload,
      paymentId: refundEvent.data.payment_id,
      refundId: refundEvent.data.refund_id,
    };
  } else if (disputeEvent) {
    payload = {
      ...payload,
      paymentId: disputeEvent.data.payment_id,
    };
  }

  const eventRow = await tx.billingEvent.create({
    data: {
      provider: PROVIDER,
      providerEventId: eventId,
      eventType: event.type,
      status: "RECEIVED",
      payload,
      attemptCount: 1,
    },
    select: { id: true },
  });

  if (subscriptionEvent) {
    await processSubscriptionEvent(
      tx,
      eventId,
      subscriptionEvent,
      productIds,
      eventRow.id,
      occurredAt,
    );
  } else if (paymentEvent) {
    await processPaymentEvent(
      tx,
      eventId,
      paymentEvent,
      eventRow.id,
      occurredAt,
    );
  } else if (refundEvent) {
    await processRefundEvent(tx, eventId, refundEvent, eventRow.id, occurredAt);
  } else if (disputeEvent) {
    await processCreditPackDisputeEvent(tx, eventId, disputeEvent, eventRow.id);
  }

  await tx.billingEvent.update({
    where: { id: eventRow.id },
    data: { status: "PROCESSED", processedAt: new Date(), lastError: null },
  });
}
