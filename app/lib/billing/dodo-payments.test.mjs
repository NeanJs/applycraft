import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import ts from "typescript";
import DodoPayments from "dodopayments";

const { Webhooks } = createRequire(import.meta.url)("@dodopayments/nextjs");

function compileModule(fileName) {
  const source = readFileSync(new URL(fileName, import.meta.url), "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ES2022,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(output).toString("base64")}`);
}

const [
  processor,
  checkoutHandler,
  creditPackCheckoutHandler,
  webhookHandler,
  portalHandler,
  creditPeriod,
] = await Promise.all([
  import("./dodo-webhook-processor.ts"),
  compileModule("./dodo-checkout-handler.ts"),
  compileModule("./dodo-credit-pack-checkout-handler.ts"),
  compileModule("./dodo-webhook-handler.ts"),
  compileModule("./dodo-portal-handler.ts"),
  compileModule("./credit-period.ts"),
]);

const PRODUCT_IDS = {
  PRO_MONTHLY: "pdt_monthly_test",
  PRO_ANNUAL: "pdt_annual_test",
};
const CUSTOMER = {
  id: "local-customer",
  userId: "user-1",
  provider: "DODO",
  providerCustomerId: "cus_test_1",
};
const DODO_CUSTOMER = {
  customer_id: CUSTOMER.providerCustomerId,
  email: "customer@example.test",
  name: "Test Customer",
};
const BILLING_ADDRESS = {
  city: null,
  country: "CA",
  state: null,
  street: null,
  zipcode: null,
};

function makeState() {
  return {
    billingEvents: [],
    billingCustomers: [CUSTOMER],
    subscriptions: [],
    invoices: [],
    creditPeriods: [],
    creditPackPurchases: [],
  };
}

function makeTransaction(state) {
  return {
    billingEvent: {
      async create({ data, select }) {
        if (
          state.billingEvents.some(
            (row) =>
              row.provider === data.provider &&
              row.providerEventId === data.providerEventId,
          )
        ) {
          const error = new Error("Unique delivery.");
          error.code = "P2002";
          throw error;
        }
        const row = { ...data, id: `event-${state.billingEvents.length + 1}` };
        state.billingEvents.push(row);
        return select ? { id: row.id } : row;
      },
      async update({ where, data }) {
        const row = state.billingEvents.find((item) => item.id === where.id);
        Object.assign(row, data);
        return row;
      },
      async findMany({ where }) {
        const field = where.payload?.path?.[0];
        const expected = where.payload?.equals;
        return state.billingEvents
          .filter(
            (row) =>
              row.provider === where.provider &&
              row.status === where.status &&
              row.payload?.[field] === expected,
          )
          .map(({ id, providerEventId, eventType, payload }) => ({
            id,
            providerEventId,
            eventType,
            payload,
          }));
      },
      async findUnique({ where }) {
        return (
          state.billingEvents.find(
            (row) =>
              row.provider === where.provider_providerEventId.provider &&
              row.providerEventId ===
                where.provider_providerEventId.providerEventId,
          ) ?? null
        );
      },
    },
    billingCustomer: {
      async findUnique({ where }) {
        const lookup = where.provider_providerCustomerId;
        return (
          state.billingCustomers.find(
            (row) =>
              row.provider === lookup.provider &&
              row.providerCustomerId === lookup.providerCustomerId,
          ) ?? null
        );
      },
    },
    subscription: {
      async findUnique({ where }) {
        if (where.id) {
          return state.subscriptions.find((row) => row.id === where.id) ?? null;
        }
        const lookup = where.provider_providerSubscriptionId;
        return (
          state.subscriptions.find(
            (row) =>
              row.provider === lookup.provider &&
              row.providerSubscriptionId === lookup.providerSubscriptionId,
          ) ?? null
        );
      },
      async create({ data }) {
        const row = { ...data, id: `subscription-${state.subscriptions.length + 1}` };
        state.subscriptions.push(row);
        return row;
      },
      async update({ where, data }) {
        const row = state.subscriptions.find((item) => item.id === where.id);
        Object.assign(row, data);
        return row;
      },
    },
    invoice: {
      async findUnique({ where }) {
        const lookup = where.provider_providerInvoiceId;
        return (
          state.invoices.find(
            (row) =>
              row.provider === lookup.provider &&
              row.providerInvoiceId === lookup.providerInvoiceId,
          ) ?? null
        );
      },
      async upsert({ where, create, update }) {
        const lookup = where.provider_providerInvoiceId;
        const existing = state.invoices.find(
          (row) =>
            row.provider === lookup.provider &&
            row.providerInvoiceId === lookup.providerInvoiceId,
        );
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const row = { ...create, id: `invoice-${state.invoices.length + 1}` };
        state.invoices.push(row);
        return row;
      },
      async update({ where, data }) {
        const row = state.invoices.find((item) => item.id === where.id);
        Object.assign(row, data);
        return row;
      },
    },
    creditPackPurchase: {
      async findUnique({ where }) {
        return (
          state.creditPackPurchases.find((row) => row.id === where.id) ?? null
        );
      },
      async findFirst({ where }) {
        return (
          state.creditPackPurchases.find(
            (row) =>
              row.provider === where.provider &&
              row.providerPaymentId === where.providerPaymentId,
          ) ?? null
        );
      },
      async update({ where, data }) {
        const row = state.creditPackPurchases.find(
          (item) => item.id === where.id,
        );
        Object.assign(row, data);
        return row;
      },
    },
  };
}

function subscriptionEvent(type, timestamp, overrides = {}) {
  return {
    business_id: "bus_test",
    type,
    timestamp,
    data: {
      payload_type: "Subscription",
      addons: [],
      billing: BILLING_ADDRESS,
      brand_id: "brand_test",
      subscription_id: "sub_test_1",
      product_id: PRODUCT_IDS.PRO_MONTHLY,
      status: "active",
      customer: DODO_CUSTOMER,
      cancel_at_next_billing_date: false,
      created_at: "2026-11-01T00:00:00.000Z",
      credit_entitlement_cart: [],
      currency: "CAD",
      meter_credit_entitlement_cart: [],
      meters: [],
      previous_billing_date: "2026-12-01T00:00:00.000Z",
      next_billing_date: "2027-01-01T00:00:00.000Z",
      on_demand: false,
      payment_frequency_count: 1,
      payment_frequency_interval: "Month",
      quantity: 1,
      recurring_pre_tax_amount: 1199,
      subscription_period_count: 1,
      subscription_period_interval: "Month",
      tax_inclusive: false,
      trial_period_days: 0,
      metadata: {},
      ...overrides,
    },
  };
}

function paymentEvent(type, timestamp, overrides = {}) {
  return {
    business_id: "bus_test",
    type,
    timestamp,
    data: {
      payload_type: "Payment",
      billing: BILLING_ADDRESS,
      brand_id: "brand_test",
      business_id: "bus_test",
      created_at: timestamp,
      currency: "CAD",
      customer: DODO_CUSTOMER,
      digital_products_delivered: false,
      disputes: [],
      is_update_payment_method: false,
      metadata: {},
      payment_id: "pay_test_1",
      payment_provider: "dodo",
      refunds: [],
      retry_attempt: 0,
      settlement_amount: 1199,
      settlement_currency: "CAD",
      total_amount: 1199,
      tax: 0,
      discount_id: null,
      discounts: null,
      status: "succeeded",
      subscription_id: "sub_test_1",
      product_cart: [{ product_id: PRODUCT_IDS.PRO_MONTHLY, quantity: 1 }],
      ...overrides,
    },
  };
}

function refundEvent(timestamp, overrides = {}) {
  return {
    business_id: "bus_test",
    type: "refund.succeeded",
    timestamp,
    data: {
      payload_type: "Refund",
      brand_id: "brand_test",
      business_id: "bus_test",
      created_at: timestamp,
      customer: DODO_CUSTOMER,
      is_partial: false,
      metadata: {},
      payment_id: "pay_test_1",
      refund_id: "rfnd_test",
      status: "succeeded",
      amount: 1199,
      ...overrides,
    },
  };
}

function creditPackPurchase(overrides = {}) {
  return {
    id: "pack-purchase-1",
    userId: "user-1",
    provider: "DODO",
    providerPaymentId: null,
    productKey: "starter",
    providerProductId: "pdt_pack_starter",
    creditsGranted: 10,
    creditsUsed: 0,
    creditsReserved: 0,
    amountMinor: 399,
    currency: "CAD",
    status: "PENDING",
    ...overrides,
  };
}

function creditPackPaymentEvent(type, timestamp, overrides = {}) {
  return paymentEvent(type, timestamp, {
    payment_id: "pay_pack_1",
    subscription_id: null,
    total_amount: 399,
    tax: 0,
    discount_id: null,
    discounts: null,
    metadata: {
      applycraft_user_id: "user-1",
      applycraft_credit_purchase_id: "pack-purchase-1",
      applycraft_credit_pack_key: "starter",
    },
    product_cart: [{ product_id: "pdt_pack_starter", quantity: 1 }],
    ...overrides,
  });
}

function disputeEvent(type, timestamp, overrides = {}) {
  const status =
    type === "dispute.opened"
      ? "dispute_opened"
      : type === "dispute.won"
        ? "dispute_won"
        : "dispute_lost";
  return {
    business_id: "bus_test",
    type,
    timestamp,
    data: {
      amount: "399",
      brand_id: "brand_test",
      business_id: "bus_test",
      created_at: timestamp,
      currency: "CAD",
      customer: DODO_CUSTOMER,
      dispute_id: "dp_test_1",
      dispute_stage: "dispute",
      dispute_status: status,
      payment_id: "pay_pack_1",
      payment_provider: "dodo",
      payload_type: "Dispute",
      ...overrides,
    },
  };
}

async function apply(state, eventId, event) {
  return processor.processDodoWebhookEvent(
    makeTransaction(state),
    eventId,
    event,
    PRODUCT_IDS,
  );
}

function webhookRequest(eventId, signature = "valid") {
  return new Request("https://applycraft.test/api/billing/dodo-webhook", {
    method: "POST",
    headers: {
      "webhook-id": eventId,
      "webhook-signature": signature,
      "webhook-timestamp": String(Math.floor(Date.now() / 1000)),
    },
    body: "{}",
  });
}

async function captureConsoleErrors(operation) {
  const originalError = console.error;
  const entries = [];
  console.error = (...args) => entries.push(args);
  try {
    return { result: await operation(), entries };
  } finally {
    console.error = originalError;
  }
}

describe("Dodo checkout and webhook integration", () => {
  it("creates a credit-pack checkout only for an authenticated allowlisted request", async () => {
    let createdKey = null;
    const handler =
      creditPackCheckoutHandler.createDodoCreditPackCheckoutHandler({
        async getAuthenticatedUser() {
          return { id: "user-1", email: "user@example.test" };
        },
        async createPurchase(_user, productKey) {
          createdKey = productKey;
          return { id: "purchase-1" };
        },
        async createCheckoutUrl(_user, purchaseId, productKey) {
          assert.equal(purchaseId, "purchase-1");
          assert.equal(productKey, createdKey);
          return "https://checkout.test/credit-pack";
        },
        async cancelPurchase() {
          assert.fail("A valid checkout should not be canceled.");
        },
      });

    const response = await handler(
      new Request("https://applycraft.test/api/billing/credit-packs/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ productKey: "plus" }),
      }),
    );
    assert.equal(response.status, 200);
    assert.equal(createdKey, "plus");
    assert.deepEqual(await response.json(), {
      checkoutUrl: "https://checkout.test/credit-pack",
    });

    const invalid = await handler(
      new Request("https://applycraft.test/api/billing/credit-packs/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ productKey: "custom" }),
      }),
    );
    assert.equal(invalid.status, 400);
  });

  it("cancels its pending credit-purchase record when checkout creation fails", async () => {
    let canceledPurchaseId = null;
    const handler =
      creditPackCheckoutHandler.createDodoCreditPackCheckoutHandler({
        async getAuthenticatedUser() {
          return { id: "user-1", email: "user@example.test" };
        },
        async createPurchase() {
          return { id: "purchase-2" };
        },
        async createCheckoutUrl() {
          throw new Error("Provider unavailable.");
        },
        async cancelPurchase(purchaseId) {
          canceledPurchaseId = purchaseId;
        },
      });

    const { result: response, entries } = await captureConsoleErrors(() =>
      handler(
        new Request("https://applycraft.test/api/billing/credit-packs/checkout", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-vercel-id": "vercel-request-123",
          },
          body: JSON.stringify({ productKey: "starter" }),
        }),
      ),
    );
    assert.equal(response.status, 502);
    assert.equal(canceledPurchaseId, "purchase-2");
    assert.equal(entries.length, 1);
    assert.equal(entries[0][0], "[DODO CREDIT PACK CHECKOUT ERROR]");
    assert.equal(entries[0][1].stage, "createCheckoutUrl");
    assert.equal(entries[0][1].name, "Error");
    assert.equal(entries[0][1].message, "Provider unavailable.");
    assert.match(entries[0][1].stack, /Provider unavailable\./);
    assert.equal(entries[0][1].requestId, "vercel-request-123");
    assert.doesNotMatch(JSON.stringify(entries), /customer@example\.test|starter/);
  });

  it("logs purchase-creation failures without attempting cancellation", async () => {
    let canceled = false;
    const handler =
      creditPackCheckoutHandler.createDodoCreditPackCheckoutHandler({
        async getAuthenticatedUser() {
          return { id: "user-1", email: "customer@example.test" };
        },
        async createPurchase() {
          throw new Error("Purchase insert failed.");
        },
        async createCheckoutUrl() {
          assert.fail("Checkout creation must not run after purchase failure.");
        },
        async cancelPurchase() {
          canceled = true;
        },
      });

    const { result: response, entries } = await captureConsoleErrors(() =>
      handler(
        new Request("https://applycraft.test/api/billing/credit-packs/checkout", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-vercel-id": "vercel-request-456",
          },
          body: JSON.stringify({ productKey: "plus" }),
        }),
      ),
    );

    assert.equal(response.status, 502);
    assert.equal(canceled, false);
    assert.equal(entries.length, 1);
    assert.equal(entries[0][1].stage, "createPurchase");
    assert.equal(entries[0][1].name, "Error");
    assert.equal(entries[0][1].message, "Purchase insert failed.");
    assert.match(entries[0][1].stack, /Purchase insert failed\./);
    assert.equal(entries[0][1].requestId, "vercel-request-456");
    assert.doesNotMatch(JSON.stringify(entries), /customer@example\.test|plus/);
  });

  it("logs cancellation failures separately and preserves the review response", async () => {
    const handler =
      creditPackCheckoutHandler.createDodoCreditPackCheckoutHandler({
        async getAuthenticatedUser() {
          return { id: "user-1", email: "customer@example.test" };
        },
        async createPurchase() {
          return { id: "purchase-3" };
        },
        async createCheckoutUrl() {
          throw new Error("Provider unavailable.");
        },
        async cancelPurchase() {
          throw new Error("Cancellation update failed.");
        },
      });

    const { result: response, entries } = await captureConsoleErrors(() =>
      handler(
        new Request("https://applycraft.test/api/billing/credit-packs/checkout", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-vercel-id": "vercel-request-789",
          },
          body: JSON.stringify({ productKey: "pro" }),
        }),
      ),
    );

    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), {
      error: "Checkout could not start and its pending purchase needs review.",
    });
    assert.equal(entries.length, 2);
    assert.equal(entries[0][1].stage, "createCheckoutUrl");
    assert.equal(entries[0][1].message, "Provider unavailable.");
    assert.equal(entries[1][1].stage, "cancellation after failure");
    assert.equal(entries[1][1].message, "Cancellation update failed.");
    assert.equal(entries[1][1].requestId, "vercel-request-789");
  });

  it("rejects checkout before reading a body when no authenticated user exists", async () => {
    const handler = checkoutHandler.createDodoCheckoutHandler({
      async getAuthenticatedUser() {
        return null;
      },
      async hasActiveProSubscription() {
        return false;
      },
      async createCheckoutUrl() {
        assert.fail("Unauthenticated requests must not create checkout sessions.");
      },
    });

    const response = await handler(
      new Request("https://applycraft.test/api/billing/checkout", {
        method: "POST",
        body: "not-json",
      }),
    );
    assert.equal(response.status, 401);
  });

  it("rejects any checkout plan outside the server allowlist", async () => {
    let created = false;
    const handler = checkoutHandler.createDodoCheckoutHandler({
      async getAuthenticatedUser() {
        return { id: "user-1", email: "user@example.test" };
      },
      async hasActiveProSubscription() {
        return false;
      },
      async createCheckoutUrl() {
        created = true;
        return "https://checkout.test/session";
      },
    });

    const response = await handler(
      new Request("https://applycraft.test/api/billing/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          planKey: "PRO_MONTHLY",
          product_id: "attacker-controlled",
        }),
      }),
    );
    assert.equal(response.status, 200);
    assert.equal(created, true);

    const invalid = await handler(
      new Request("https://applycraft.test/api/billing/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ planKey: "FREE", product_id: "pdt_attacker" }),
      }),
    );
    assert.equal(invalid.status, 400);
  });

  it("does not grant Pro from a checkout URL or client-side response", async () => {
    const state = makeState();
    const handler = checkoutHandler.createDodoCheckoutHandler({
      async getAuthenticatedUser() {
        return { id: "user-1", email: "user@example.test" };
      },
      async hasActiveProSubscription(userId) {
        return state.subscriptions.some((row) => row.userId === userId);
      },
      async createCheckoutUrl() {
        return "https://checkout.test/session";
      },
    });

    const response = await handler(
      new Request("https://applycraft.test/api/billing/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ planKey: "PRO_ANNUAL" }),
      }),
    );
    assert.equal(response.status, 200);
    assert.deepEqual(state.subscriptions, []);
  });

  it("blocks checkout when an active Pro subscription already exists", async () => {
    let created = false;
    const handler = checkoutHandler.createDodoCheckoutHandler({
      async getAuthenticatedUser() {
        return { id: "user-1", email: "user@example.test" };
      },
      async hasActiveProSubscription() {
        return true;
      },
      async createCheckoutUrl() {
        created = true;
        return "https://checkout.test/session";
      },
    });

    const response = await handler(
      new Request("https://applycraft.test/api/billing/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ planKey: "PRO_MONTHLY" }),
      }),
    );
    assert.equal(response.status, 409);
    assert.equal(created, false);
  });

  it("creates a portal only for the signed-in user's mapped Dodo customer", async () => {
    const customer = { id: "local-customer", userId: "user-1", providerCustomerId: "cus_test_1" };
    const portalCalls = [];
    const handler = portalHandler.createDodoPortalHandler({
      async getAuthenticatedUser() {
        return { id: "user-1" };
      },
      async getOwnedCustomerId(userId) {
        assert.equal(userId, "user-1");
        return customer.userId === userId ? customer.providerCustomerId : null;
      },
      async createPortalUrl(customerId) {
        portalCalls.push(customerId);
        return "https://portal.test/session";
      },
    });

    const response = await handler();
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      portalUrl: "https://portal.test/session",
    });
    assert.deepEqual(portalCalls, ["cus_test_1"]);
  });

  it("does not create a portal when the signed-in user has no mapped customer", async () => {
    let created = false;
    const handler = portalHandler.createDodoPortalHandler({
      async getAuthenticatedUser() {
        return { id: "user-2" };
      },
      async getOwnedCustomerId(userId) {
        return userId === CUSTOMER.userId ? CUSTOMER.providerCustomerId : null;
      },
      async createPortalUrl() {
        created = true;
        return "https://portal.test/session";
      },
    });

    const response = await handler();
    assert.equal(response.status, 404);
    assert.equal(created, false);
  });

  it("resets AI credits at UTC calendar-month boundaries", () => {
    const march = creditPeriod.getUtcCreditPeriod(
      new Date("2026-03-31T23:59:59.999Z"),
    );
    const april = creditPeriod.getUtcCreditPeriod(
      new Date("2026-04-01T00:00:00.000Z"),
    );

    assert.equal(march.periodStart.toISOString(), "2026-03-01T00:00:00.000Z");
    assert.equal(march.periodEnd.toISOString(), "2026-04-01T00:00:00.000Z");
    assert.equal(april.periodStart.toISOString(), "2026-04-01T00:00:00.000Z");
    assert.equal(april.periodEnd.toISOString(), "2026-05-01T00:00:00.000Z");
  });

  it("rejects an invalid signature using the official Dodo SDK verifier", async () => {
    let processed = false;
    const webhookKey = `whsec_${Buffer.from("local-test-webhook-key").toString("base64")}`;
    const client = new DodoPayments({
      bearerToken: "test-only",
      environment: "test_mode",
      webhookKey,
    });
    const handler = webhookHandler.createDodoWebhookHandler({
      verify(rawBody, headers) {
        return client.webhooks.unwrap(rawBody, { headers, key: webhookKey });
      },
      async process() {
        processed = true;
      },
      async isProcessedDuplicate() {
        return false;
      },
    });

    const response = await handler(webhookRequest("whk_invalid", "v1,bad-signature"));
    assert.equal(response.status, 401);
    assert.equal(processed, false);
  });

  it("rejects an invalid signature using the official Next.js adapter", async () => {
    let processed = false;
    const handler = Webhooks({
      webhookKey: `whsec_${Buffer.from("local-test-webhook-key").toString("base64")}`,
      async onPayload() {
        processed = true;
      },
    });

    const response = await handler(
      webhookRequest("whk_invalid_adapter", "v1,bad-signature"),
    );
    assert.equal(response.status, 401);
    assert.equal(processed, false);
  });

  it("returns a retryable server error when webhook verification is not configured", async () => {
    const configurationError = new Error("Webhook key missing.");
    let processed = false;
    const handler = webhookHandler.createDodoWebhookHandler({
      verify() {
        throw configurationError;
      },
      isConfigurationError(error) {
        return error === configurationError;
      },
      async process() {
        processed = true;
      },
      async isProcessedDuplicate() {
        return false;
      },
    });

    const response = await handler(webhookRequest("whk_unconfigured"));
    assert.equal(response.status, 503);
    assert.equal(processed, false);
  });

  it("activates only a verified subscription for a locally mapped Dodo customer", async () => {
    const state = makeState();
    await apply(
      state,
      "whk_active",
      subscriptionEvent("subscription.active", "2026-12-01T12:00:00.000Z"),
    );

    assert.equal(state.subscriptions.length, 1);
    assert.equal(state.subscriptions[0].userId, "user-1");
    assert.equal(state.subscriptions[0].planKey, "PRO");
    assert.equal(state.subscriptions[0].billingInterval, "MONTHLY");
    assert.equal(state.subscriptions[0].status, "ACTIVE");
    assert.equal(state.subscriptions[0].trialStart, null);
    assert.equal(state.subscriptions[0].trialEnd, null);
  });

  it("maps the annual test product to the existing yearly plan interval", async () => {
    const state = makeState();
    await apply(
      state,
      "whk_annual_active",
      subscriptionEvent("subscription.active", "2026-12-01T12:00:00.000Z", {
        product_id: PRODUCT_IDS.PRO_ANNUAL,
      }),
    );

    assert.equal(state.subscriptions.length, 1);
    assert.equal(state.subscriptions[0].planKey, "PRO");
    assert.equal(state.subscriptions[0].billingInterval, "YEARLY");
    assert.equal(state.subscriptions[0].status, "ACTIVE");
  });

  it("updates one subscription on renewal without creating credit allowances", async () => {
    const state = makeState();
    await apply(
      state,
      "whk_active",
      subscriptionEvent("subscription.active", "2026-12-01T12:00:00.000Z"),
    );
    const renewed = subscriptionEvent(
      "subscription.renewed",
      "2027-01-01T12:00:00.000Z",
      {
        previous_billing_date: "2027-01-01T00:00:00.000Z",
        next_billing_date: "2027-02-01T00:00:00.000Z",
      },
    );
    const tx = makeTransaction(state);
    const handler = webhookHandler.createDodoWebhookHandler({
      verify() {
        return renewed;
      },
      async process(eventId, verifiedEvent) {
        await processor.processDodoWebhookEvent(
          tx,
          eventId,
          verifiedEvent,
          PRODUCT_IDS,
        );
      },
      async isProcessedDuplicate(eventId) {
        return state.billingEvents.some(
          (row) =>
            row.providerEventId === eventId && row.status === "PROCESSED",
        );
      },
    });
    await handler(webhookRequest("whk_renewed"));
    await handler(webhookRequest("whk_renewed"));

    assert.equal(state.subscriptions.length, 1);
    assert.equal(
      state.subscriptions[0].currentPeriodEnd.toISOString(),
      "2027-02-01T00:00:00.000Z",
    );
    assert.equal(state.creditPeriods.length, 0);
  });

  it("ignores an older subscription event delivered after cancellation", async () => {
    const state = makeState();
    await apply(
      state,
      "whk_active",
      subscriptionEvent("subscription.active", "2026-12-01T12:00:00.000Z"),
    );
    await apply(
      state,
      "whk_cancelled",
      subscriptionEvent("subscription.cancelled", "2026-12-15T12:00:00.000Z", {
        status: "cancelled",
        cancel_at_next_billing_date: true,
        cancelled_at: "2026-12-15T12:00:00.000Z",
      }),
    );
    await apply(
      state,
      "whk_old_active",
      subscriptionEvent("subscription.active", "2026-12-10T12:00:00.000Z", {
        next_billing_date: "2027-01-01T00:00:00.000Z",
      }),
    );

    assert.equal(state.subscriptions[0].status, "CANCELED");
    assert.equal(state.subscriptions[0].cancelAtPeriodEnd, true);
  });

  it("preserves access through the paid-through date for scheduled cancellation", async () => {
    const state = makeState();
    await apply(
      state,
      "whk_active",
      subscriptionEvent("subscription.active", "2026-12-01T12:00:00.000Z"),
    );
    await apply(
      state,
      "whk_cancelled",
      subscriptionEvent("subscription.cancelled", "2026-12-15T12:00:00.000Z", {
        status: "cancelled",
        cancel_at_next_billing_date: true,
        cancelled_at: "2026-12-15T12:00:00.000Z",
      }),
    );

    assert.equal(state.subscriptions[0].status, "CANCELED");
    assert.equal(state.subscriptions[0].cancelAtPeriodEnd, true);
    assert.equal(state.subscriptions[0].endedAt, null);
  });

  it("expires subscriptions and removes access after expiry", async () => {
    const state = makeState();
    await apply(
      state,
      "whk_expired",
      subscriptionEvent("subscription.expired", "2026-12-20T12:00:00.000Z", {
        status: "expired",
        next_billing_date: "2026-12-20T12:00:00.000Z",
        expires_at: "2026-12-20T12:00:00.000Z",
      }),
    );

    assert.equal(state.subscriptions[0].status, "EXPIRED");
    assert.equal(
      state.subscriptions[0].endedAt.toISOString(),
      "2026-12-20T12:00:00.000Z",
    );
  });

  it("moves a subscription to the existing no-grace past-due state on failed payment", async () => {
    const state = makeState();
    await apply(
      state,
      "whk_active",
      subscriptionEvent("subscription.active", "2026-12-01T12:00:00.000Z"),
    );
    await apply(
      state,
      "whk_payment_failed",
      paymentEvent("payment.failed", "2026-12-10T12:00:00.000Z", {
        payment_id: "pay_failed",
      }),
    );

    assert.equal(state.subscriptions[0].status, "PAST_DUE");
  });

  it("revokes current-period access on a full refund", async () => {
    const state = makeState();
    await apply(
      state,
      "whk_active",
      subscriptionEvent("subscription.active", "2026-12-01T12:00:00.000Z"),
    );
    await apply(
      state,
      "whk_payment_succeeded",
      paymentEvent("payment.succeeded", "2026-12-01T12:05:00.000Z", {
        payment_id: "pay_paid",
      }),
    );
    await apply(
      state,
      "whk_refund",
      refundEvent("2026-12-16T12:00:00.000Z", {
        payment_id: "pay_paid",
      }),
    );

    assert.equal(state.invoices[0].status, "VOID");
    assert.equal(state.subscriptions[0].status, "CANCELED");
    assert.equal(state.subscriptions[0].cancelAtPeriodEnd, false);
  });

  it("adds a purchased credit pack only after a matching successful payment", async () => {
    const state = makeState();
    state.creditPackPurchases.push(creditPackPurchase());

    await apply(
      state,
      "whk_pack_paid",
      creditPackPaymentEvent("payment.succeeded", "2026-12-10T12:00:00.000Z"),
    );
    await apply(
      state,
      "whk_pack_paid_duplicate",
      creditPackPaymentEvent("payment.succeeded", "2026-12-10T12:01:00.000Z"),
    );

    assert.equal(state.creditPackPurchases.length, 1);
    assert.equal(state.creditPackPurchases[0].status, "PAID");
    assert.equal(state.creditPackPurchases[0].providerPaymentId, "pay_pack_1");
    assert.equal(state.creditPackPurchases[0].creditsGranted, 10);
  });

  it("validates tax-inclusive credit-pack payments without comparing tax as the purchase price", async () => {
    const state = makeState();
    state.creditPackPurchases.push(
      creditPackPurchase({
        id: "pack-purchase-pro",
        productKey: "pro",
        providerProductId: "pdt_0NukYtCbo71PNC25ToNav",
        creditsGranted: 75,
        amountMinor: 1999,
      }),
    );
    await apply(
      state,
      "whk_pack_tax_inclusive",
      creditPackPaymentEvent(
        "payment.succeeded",
        "2026-12-23T12:00:00.000Z",
        {
          payment_id: "pay_0NuxJpnhValYsWioRa6ZU",
          metadata: {
            applycraft_user_id: "user-1",
            applycraft_credit_purchase_id: "pack-purchase-pro",
            applycraft_credit_pack_key: "pro",
          },
          product_cart: [
            {
              product_id: "pdt_0NukYtCbo71PNC25ToNav",
              quantity: 1,
            },
          ],
          total_amount: 2259,
          tax: 260,
        },
      ),
    );

    assert.equal(state.creditPackPurchases[0].status, "PAID");
    const audit = state.billingEvents.find(
      (row) => row.providerEventId === "whk_pack_tax_inclusive",
    );
    assert.equal(audit.payload.validTax, true);
    assert.equal(audit.payload.validAmount, true);
    assert.equal(audit.payload.discounted, false);
  });

  it("rejects mismatched pre-tax amounts, missing tax, invalid tax, and discounts", async () => {
    const mismatchState = makeState();
    mismatchState.creditPackPurchases.push(
      creditPackPurchase({ providerPaymentId: "pay_pack_1" }),
    );
    await apply(
      mismatchState,
      "whk_pack_pretax_mismatch",
      creditPackPaymentEvent(
        "payment.succeeded",
        "2026-12-23T12:00:00.000Z",
          { total_amount: 401, tax: 1 },
      ),
    );
    assert.equal(
      mismatchState.creditPackPurchases[0].status,
      "RECONCILIATION_REQUIRED",
    );

    for (const [eventId, tax] of [
      ["whk_pack_missing_tax", null],
      ["whk_pack_negative_tax", -1],
      ["whk_pack_fractional_tax", 1.5],
    ]) {
      const state = makeState();
      state.creditPackPurchases.push(
        creditPackPurchase({ providerPaymentId: "pay_pack_1" }),
      );
      await apply(
        state,
        eventId,
        creditPackPaymentEvent(
          "payment.succeeded",
          "2026-12-23T12:00:00.000Z",
          { tax },
        ),
      );
      assert.equal(
        state.creditPackPurchases[0].status,
        "RECONCILIATION_REQUIRED",
      );
    }

    const discountedState = makeState();
    discountedState.creditPackPurchases.push(
      creditPackPurchase({ providerPaymentId: "pay_pack_1" }),
    );
    await apply(
      discountedState,
      "whk_pack_discount",
      creditPackPaymentEvent(
        "payment.succeeded",
        "2026-12-23T12:00:00.000Z",
        {
          discount_id: "disc_test",
          discounts: [
            {
              amount: 100,
              code: "TEST",
            },
          ],
        },
      ),
    );
    assert.equal(
      discountedState.creditPackPurchases[0].status,
      "RECONCILIATION_REQUIRED",
    );
  });

  it("recovers valid reconciliation-required purchases transactionally and preserves counters", async () => {
    const state = makeState();
    state.creditPackPurchases.push(
      creditPackPurchase({
        providerPaymentId: "pay_pack_1",
        status: "RECONCILIATION_REQUIRED",
        creditsUsed: 2,
        creditsReserved: 3,
      }),
    );
    await apply(
      state,
      "whk_pack_original_success",
      creditPackPaymentEvent(
        "payment.succeeded",
        "2026-12-23T12:00:00.000Z",
        { total_amount: 500, tax: 101 },
      ),
    );

    const tx = makeTransaction(state);
    const result = await processor.recoverCreditPackPurchase(
      tx,
      "pack-purchase-1",
      creditPackPaymentEvent(
        "payment.succeeded",
        "2026-12-23T12:00:00.000Z",
        { total_amount: 399, tax: 0 },
      ).data,
    );

    assert.equal(result, "PAID");
    assert.equal(state.creditPackPurchases[0].status, "PAID");
    assert.equal(state.creditPackPurchases[0].creditsUsed, 2);
    assert.equal(state.creditPackPurchases[0].creditsReserved, 3);
    const audit = state.billingEvents.find(
      (row) => row.eventType === "payment.succeeded",
    );
    assert.equal(audit.payload.recovery.decision, "PAID");
  });

  it("rejects recovery when payment purchase metadata does not match the purchase", async () => {
    const state = makeState();
    state.creditPackPurchases.push(
      creditPackPurchase({
        providerPaymentId: "pay_pack_1",
        status: "RECONCILIATION_REQUIRED",
      }),
    );
    await apply(
      state,
      "whk_pack_original_success",
      creditPackPaymentEvent(
        "payment.succeeded",
        "2026-12-23T12:00:00.000Z",
      ),
    );

    const mismatched = creditPackPaymentEvent(
      "payment.succeeded",
      "2026-12-23T12:00:00.000Z",
      {
        metadata: {
          applycraft_user_id: "user-1",
          applycraft_credit_purchase_id: "different-purchase-id",
          applycraft_credit_pack_key: "starter",
        },
      },
    ).data;
    const result = await processor.recoverCreditPackPurchase(
      makeTransaction(state),
      "pack-purchase-1",
      mismatched,
    );

    assert.equal(result, "RECONCILIATION_REQUIRED");
    assert.equal(
      state.creditPackPurchases[0].status,
      "RECONCILIATION_REQUIRED",
    );
  });

  it("does not recover refunded or disputed purchases, and later refund/dispute events block recovery", async () => {
    for (const status of ["REFUNDED", "DISPUTED"]) {
      const state = makeState();
      state.creditPackPurchases.push(
        creditPackPurchase({
          providerPaymentId: "pay_pack_1",
          status,
        }),
      );
      const result = await processor.recoverCreditPackPurchase(
        makeTransaction(state),
        "pack-purchase-1",
        creditPackPaymentEvent(
          "payment.succeeded",
          "2026-12-23T12:00:00.000Z",
        ).data,
      );
      assert.equal(result, status);
      assert.equal(state.creditPackPurchases[0].status, status);
    }

    const state = makeState();
    state.creditPackPurchases.push(
      creditPackPurchase({
        providerPaymentId: "pay_pack_1",
        status: "RECONCILIATION_REQUIRED",
        creditsUsed: 2,
      }),
    );
    await apply(
      state,
      "whk_pack_original_success",
      creditPackPaymentEvent(
        "payment.succeeded",
        "2026-12-23T12:00:00.000Z",
        { total_amount: 500, tax: 101 },
      ),
    );
    await apply(
      state,
      "whk_pack_later_refund",
      refundEvent("2026-12-23T12:10:00.000Z", {
        payment_id: "pay_pack_1",
        amount: 399,
      }),
    );
    const result = await processor.recoverCreditPackPurchase(
      makeTransaction(state),
      "pack-purchase-1",
      creditPackPaymentEvent(
        "payment.succeeded",
        "2026-12-23T12:00:00.000Z",
      ).data,
    );
    assert.equal(result, "RECONCILIATION_REQUIRED");
    assert.equal(
      state.creditPackPurchases[0].status,
      "RECONCILIATION_REQUIRED",
    );

    const disputeState = makeState();
    disputeState.creditPackPurchases.push(
      creditPackPurchase({
        providerPaymentId: "pay_pack_1",
        status: "RECONCILIATION_REQUIRED",
      }),
    );
    await apply(
      disputeState,
      "whk_pack_original_success",
      creditPackPaymentEvent(
        "payment.succeeded",
        "2026-12-23T12:00:00.000Z",
        { total_amount: 500, tax: 101 },
      ),
    );
    await apply(
      disputeState,
      "whk_pack_later_dispute",
      disputeEvent("dispute.opened", "2026-12-23T12:10:00.000Z"),
    );
    const disputeResult = await processor.recoverCreditPackPurchase(
      makeTransaction(disputeState),
      "pack-purchase-1",
      creditPackPaymentEvent(
        "payment.succeeded",
        "2026-12-23T12:00:00.000Z",
      ).data,
    );
    assert.equal(disputeResult, "RECONCILIATION_REQUIRED");
    assert.equal(
      disputeState.creditPackPurchases[0].status,
      "RECONCILIATION_REQUIRED",
    );
  });

  it("uses chronological dispute outcomes when deciding whether recovery is safe", async () => {
    const payment = creditPackPaymentEvent(
      "payment.succeeded",
      "2026-12-23T12:00:00.000Z",
    ).data;

    for (const disputeType of ["dispute.opened", "dispute.lost"]) {
      const state = makeState();
      state.creditPackPurchases.push(
        creditPackPurchase({
          providerPaymentId: "pay_pack_1",
          status: "RECONCILIATION_REQUIRED",
        }),
      );
      await apply(
        state,
        "whk_pack_original_success",
        creditPackPaymentEvent(
          "payment.succeeded",
          "2026-12-23T12:00:00.000Z",
        ),
      );
      await apply(
        state,
        `whk_pack_${disputeType.replace(".", "_")}`,
        disputeEvent(disputeType, "2026-12-23T12:10:00.000Z"),
      );
      const result = await processor.recoverCreditPackPurchase(
        makeTransaction(state),
        "pack-purchase-1",
        payment,
      );
      assert.equal(result, "RECONCILIATION_REQUIRED");
    }

    const wonState = makeState();
    wonState.creditPackPurchases.push(
      creditPackPurchase({
        providerPaymentId: "pay_pack_1",
        status: "RECONCILIATION_REQUIRED",
      }),
    );
    await apply(
      wonState,
      "whk_pack_original_success",
      creditPackPaymentEvent(
        "payment.succeeded",
        "2026-12-23T12:00:00.000Z",
      ),
    );
    await apply(
      wonState,
      "whk_pack_won",
      disputeEvent("dispute.won", "2026-12-23T12:10:00.000Z"),
    );
    const wonResult = await processor.recoverCreditPackPurchase(
      makeTransaction(wonState),
      "pack-purchase-1",
      payment,
    );
    assert.equal(wonResult, "PAID");
    assert.equal(wonState.creditPackPurchases[0].status, "PAID");

    const supersededState = makeState();
    supersededState.creditPackPurchases.push(
      creditPackPurchase({
        providerPaymentId: "pay_pack_1",
        status: "RECONCILIATION_REQUIRED",
      }),
    );
    await apply(
      supersededState,
      "whk_pack_original_success",
      creditPackPaymentEvent(
        "payment.succeeded",
        "2026-12-23T12:00:00.000Z",
      ),
    );
    await apply(
      supersededState,
      "whk_pack_won_first",
      disputeEvent("dispute.won", "2026-12-23T12:10:00.000Z"),
    );
    await apply(
      supersededState,
      "whk_pack_lost_later",
      disputeEvent("dispute.lost", "2026-12-23T12:20:00.000Z"),
    );
    const supersededResult = await processor.recoverCreditPackPurchase(
      makeTransaction(supersededState),
      "pack-purchase-1",
      payment,
    );
    assert.equal(supersededResult, "RECONCILIATION_REQUIRED");
  });

  it("does not grant credits for failed, canceled, or mismatched payments", async () => {
    const failedState = makeState();
    failedState.creditPackPurchases.push(creditPackPurchase());
    await apply(
      failedState,
      "whk_pack_failed",
      creditPackPaymentEvent("payment.failed", "2026-12-10T12:00:00.000Z"),
    );
    assert.equal(failedState.creditPackPurchases[0].status, "FAILED");

    const canceledState = makeState();
    canceledState.creditPackPurchases.push(creditPackPurchase());
    await apply(
      canceledState,
      "whk_pack_canceled",
      creditPackPaymentEvent("payment.cancelled", "2026-12-10T12:00:00.000Z"),
    );
    assert.equal(canceledState.creditPackPurchases[0].status, "CANCELED");

    const mismatchState = makeState();
    mismatchState.creditPackPurchases.push(creditPackPurchase());
    await apply(
      mismatchState,
      "whk_pack_mismatch",
      creditPackPaymentEvent("payment.succeeded", "2026-12-10T12:00:00.000Z", {
        total_amount: 500,
      }),
    );
    assert.equal(
      mismatchState.creditPackPurchases[0].status,
      "RECONCILIATION_REQUIRED",
    );
  });

  it("blocks refunded or disputed purchased credits and restores credits after a won dispute", async () => {
    const refundedState = makeState();
    refundedState.creditPackPurchases.push(
      creditPackPurchase({ providerPaymentId: "pay_pack_1", status: "PAID" }),
    );
    await apply(
      refundedState,
      "whk_pack_refund",
      refundEvent("2026-12-11T12:00:00.000Z", {
        payment_id: "pay_pack_1",
        amount: 399,
      }),
    );
    assert.equal(refundedState.creditPackPurchases[0].status, "REFUNDED");
    await apply(
      refundedState,
      "whk_pack_late_success",
      creditPackPaymentEvent("payment.succeeded", "2026-12-11T12:01:00.000Z"),
    );
    assert.equal(refundedState.creditPackPurchases[0].status, "REFUNDED");

    const spentRefundState = makeState();
    spentRefundState.creditPackPurchases.push(
      creditPackPurchase({
        providerPaymentId: "pay_pack_1",
        status: "PAID",
        creditsUsed: 2,
      }),
    );
    await apply(
      spentRefundState,
      "whk_pack_spent_refund",
      refundEvent("2026-12-11T12:00:00.000Z", {
        payment_id: "pay_pack_1",
        amount: 399,
      }),
    );
    assert.equal(
      spentRefundState.creditPackPurchases[0].status,
      "RECONCILIATION_REQUIRED",
    );

    const disputedState = makeState();
    disputedState.creditPackPurchases.push(
      creditPackPurchase({
        providerPaymentId: "pay_pack_1",
        status: "PAID",
        paidAt: new Date("2026-12-10T12:00:00.000Z"),
        refundedAt: null,
      }),
    );
    await apply(
      disputedState,
      "whk_pack_dispute",
      disputeEvent("dispute.opened", "2026-12-11T12:00:00.000Z"),
    );
    assert.equal(disputedState.creditPackPurchases[0].status, "DISPUTED");
    await apply(
      disputedState,
      "whk_pack_dispute_won",
      disputeEvent("dispute.won", "2026-12-12T12:00:00.000Z"),
    );
    assert.equal(disputedState.creditPackPurchases[0].status, "PAID");
    await apply(
      disputedState,
      "whk_pack_dispute_lost",
      disputeEvent("dispute.lost", "2026-12-13T12:00:00.000Z"),
    );
    assert.equal(
      disputedState.creditPackPurchases[0].status,
      "RECONCILIATION_REQUIRED",
    );
  });

  it("acknowledges a duplicate verified delivery only after the first transaction succeeded", async () => {
    const state = makeState();
    const tx = makeTransaction(state);
    const event = subscriptionEvent(
      "subscription.active",
      "2026-12-01T12:00:00.000Z",
    );
    const handler = webhookHandler.createDodoWebhookHandler({
      verify() {
        return event;
      },
      async process(eventId, verifiedEvent) {
        await processor.processDodoWebhookEvent(
          tx,
          eventId,
          verifiedEvent,
          PRODUCT_IDS,
        );
      },
      async isProcessedDuplicate(eventId) {
        return state.billingEvents.some(
          (row) =>
            row.providerEventId === eventId && row.status === "PROCESSED",
        );
      },
    });

    assert.equal((await handler(webhookRequest("whk_duplicate"))).status, 200);
    const retry = await handler(webhookRequest("whk_duplicate"));
    assert.equal(retry.status, 200);
    assert.equal(state.subscriptions.length, 1);
    assert.equal(state.billingEvents.length, 1);
  });

  it("does not acknowledge processing failures as successful webhooks", async () => {
    const handler = webhookHandler.createDodoWebhookHandler({
      verify() {
        return { type: "subscription.active" };
      },
      async process() {
        throw new Error("Database unavailable.");
      },
      async isProcessedDuplicate() {
        return false;
      },
    });

    const response = await handler(webhookRequest("whk_db_failure"));
    assert.equal(response.status, 500);
  });
});
