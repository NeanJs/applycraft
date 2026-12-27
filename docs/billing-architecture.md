# Billing Architecture

## Plan catalog

`BillingPlan` is the database-backed plan catalog. It contains stable keys, display names, interval, CAD currency, integer minor-unit price, monthly AI allowance, feature configuration, active status, display order, and timestamps.

Seed records:

- `FREE`: CAD 0, 5 monthly AI credits.
- `PRO_MONTHLY`: CAD 1199 cents, 50 monthly AI credits.
- `PRO_ANNUAL`: CAD 9999 cents, 50 monthly AI credits.

At these prices, annual billing saves CAD 4389 cents compared with twelve monthly payments (CAD 1199 × 12 − CAD 9999).

## Entitlements

The existing subscription resolver remains authoritative for subscription access. `TRIALING` never grants Pro access. Active or valid scheduled-canceled subscriptions retain access through `currentPeriodEnd`; expired, incomplete, past-due, and invalid periods fail closed. Existing conflict precedence protects a valid older Pro grant from a newer incomplete or expired record.

## Credit accounting

AI credit periods are calendar months in UTC. Each period has an allowance, used credits, reserved credits, and unique user/period identity. Purchased credit grants are tracked separately and do not expire. Reservations spend monthly credits first, then purchased grants oldest-first; each transaction records its allocation sources so consumption and refunds settle the same counters.

AI transactions are unique per `(userId, idempotencyKey)`. A transaction starts `RESERVED`, moves to `CONSUMED` after a successful generation, or `REFUNDED` after a post-reservation failure. Monthly and purchased counters plus source allocations update in one transaction. Reservation uses guarded counter updates and the unique transaction key to prevent concurrent overspending and duplicate charges. Purchased pack records become spendable only after a verified Dodo payment webhook; refund/dispute outcomes can block remaining credits and flag already-used balances for reconciliation.

Credit weights:

- Resume tailoring: 3
- ATS analysis: 2
- Cover-letter generation: 2
- Bullet improvement: 1
- Resume summary: 1

Anonymous generation continues to use the existing IP rate limit and does not consume authenticated credit periods.

## Migration and deployment

The billing-schema migration is:

`prisma/migrations/20261130000000_add_billing_plans_and_ai_credits/migration.sql`

The additive purchased-credit ledger migration is:

`prisma/migrations/20261223000000_add_purchased_credit_ledger/migration.sql`

Local validation:

```bash
npx prisma format --schema prisma/schema.prisma
npx prisma validate --schema prisma/schema.prisma
npx prisma generate --schema prisma/schema.prisma
npm run db:seed
```

Deploy manually only after confirming Supabase connectivity:

```bash
npx prisma migrate deploy
npm run db:seed
```

Do not run production migration or seed commands from this environment until database reachability and deployment approval are confirmed.

## Payment readiness

ApplyCraft uses Dodo Payments hosted checkout. The server maps the allowlisted `PRO_MONTHLY` and `PRO_ANNUAL` keys to environment-configured product IDs; the client cannot provide a product ID or price. Checkout redirects do not grant access. A signed Dodo webhook must map to a locally stored billing customer and update a subscription record before the existing entitlement resolver can return Pro.

Subscription renewals update the existing subscription period and do not write AI credit allowances. The credit ledger continues to set one allowance for each UTC calendar month through its unique `(userId, periodStart)` key. Scheduled cancellations preserve access until `currentPeriodEnd`; past-due, expired, failed, and fully refunded current-period subscriptions follow the existing fail-closed entitlement policy. Webhook delivery IDs are stored in `BillingEvent`; event receipt and state changes commit in one serializable transaction.

See [Dodo Payments integration setup](./dodo-payments-integration.md) for environment variables, test/live configuration, webhook events, and dashboard setup. The purchased-credit ledger migration must be reviewed and verified against a reachable non-production database before release; it has not been applied by this integration work.
