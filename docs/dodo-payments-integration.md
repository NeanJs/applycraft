# Dodo Payments integration setup

ApplyCraft uses the official [`@dodopayments/nextjs` adapter](https://docs.dodopayments.com/developer-resources/nextjs-adaptor) for signed, schema-validated webhook requests and the official [`dodopayments` TypeScript SDK](https://github.com/dodopayments/dodopayments-typescript) for authenticated checkout-session and customer-portal API calls. Checkout is created server-side so browser input cannot select a product ID or another user's identity. The installed adapter version supports this repository's Next.js 16.2.6; the SDK's `environment` option accepts `test_mode` or `live_mode`. ApplyCraft requires `DODO_PAYMENTS_ENVIRONMENT` to be explicitly configured and fails closed if it is missing or invalid.

## Environment variables

Set these only in the server environment or a local ignored `.env` file. Never prefix credentials with `NEXT_PUBLIC_`.

| Variable | Purpose |
| --- | --- |
| `DODO_PAYMENTS_API_KEY` | SDK `bearerToken`; use a test-mode API key until launch approval. |
| `DODO_PAYMENTS_WEBHOOK_KEY` | Dodo webhook signing secret; passed to the official Next.js adapter for raw-body signature verification. |
| `DODO_PAYMENTS_ENVIRONMENT` | Required SDK environment: `test_mode` or `live_mode`; there is no implicit default. |
| `DODO_TEST_PAYMENTS_API_KEY` | Preferred test-mode SDK API key. |
| `DODO_LIVE_PAYMENTS_API_KEY` | Required live-mode SDK API key. It is never used as a test credential fallback. |
| `DODO_TEST_PAYMENTS_WEBHOOK_KEY` | Preferred test-mode webhook signing secret. |
| `DODO_LIVE_PAYMENTS_WEBHOOK_KEY` | Required live-mode webhook signing secret. |
| `APP_BASE_URL` | Required absolute origin of the ApplyCraft app, such as `https://<app-host>`; the billing return URL is derived as `/billing/return` and server-side PDF export uses this origin. Localhost HTTP is allowed outside production. |
| `DODO_PAYMENTS_RETURN_URL` | Optional legacy fallback for an existing deployment. Use `APP_BASE_URL` for new deployments. |

Product IDs and public catalog values are maintained in `app/config/dodo-products.json`; use IDs from the same Dodo environment as the API key. The catalog contains subscription products and one-time credit packs. Configure subscription prices to match the existing `BillingPlan` catalog: Pro Monthly CAD $11.99 and Pro Annual CAD $99.99. The current allowance is 50 AI credits per month for either Pro interval. Credit-pack checkout uses the catalog's one-time products and credits; the server does not accept a browser-supplied product ID or price.

## Dodo dashboard setup

1. Create monthly and annual subscription products and one-time credit-pack products in Dodo test mode, with the intervals, prices, and amounts represented in `app/config/dodo-products.json`.
2. Set the test API key, test product IDs, and `DODO_PAYMENTS_ENVIRONMENT=test_mode`.
3. Configure the webhook endpoint as `https://<app-host>/api/billing/dodo-webhook`.
4. Subscribe to the subscription lifecycle events, `payment.processing`, `payment.succeeded`, `payment.failed`, `payment.cancelled`, `refund.succeeded`, and the applicable dispute events (`dispute.opened`, `dispute.won`, `dispute.lost`, `dispute.expired`, `dispute.accepted`, `dispute.cancelled`, and `dispute.challenged`).
5. Copy the endpoint's signing secret to `DODO_PAYMENTS_WEBHOOK_KEY`. Keep it server-only.
6. Configure the Dodo customer portal for the test account. Customer portal sessions are created on demand by ApplyCraft.

The webhook uses the official Next.js adapter to verify the raw request body and validate its event schema, and uses Dodo's `webhook-id` delivery header for `BillingEvent` idempotency. Missing verification configuration returns `503` so Dodo can retry after it is corrected; invalid signatures return `401`. Database errors return a non-2xx response so Dodo can retry; duplicate successfully processed delivery IDs are acknowledged without applying changes again.

Visitors select a Pro plan on `/pricing`, then review the active database plan details at `/pricing/checkout` before a checkout session is created. Sign-up and sign-in preserve the validated internal confirmation URL. The subscription checkout session's `cancel_url` returns to that confirmation page with the selected plan. Credit packs are purchased from `/billing`; only the verified payment webhook changes a pending purchase to `PAID` and makes credits available. Refunds, disputes, failed payments, and canceled checkouts do not silently grant credits. Monthly credits are spent first, then purchased credits in oldest-purchase order.

## Before live mode

Keep `DODO_PAYMENTS_ENVIRONMENT=test_mode` until the full end-to-end flow has been verified: monthly and annual subscriptions, one-time credit packs, return status, renewal, scheduled cancellation, expiry, failed renewal/payment, refund and dispute handling, portal ownership, and webhook retries/out-of-order delivery. Confirm production product IDs and webhook signing keys independently before setting `live_mode`. The purchased-credit ledger requires the additive Prisma migration in `prisma/migrations/20261223000000_add_purchased_credit_ledger`; review and validate it against a reachable non-production database before any production migration. No migration has been applied by this integration work.

Official references:

- [Dodo checkout sessions](https://docs.dodopayments.com/developer-resources/checkout-session.md)
- [Dodo subscription integration](https://docs.dodopayments.com/developer-resources/subscription-integration-guide.md)
- [Dodo webhooks and signature verification](https://docs.dodopayments.com/developer-resources/webhooks)
- [Dodo customer portal](https://docs.dodopayments.com/features/customer-portal.md)
