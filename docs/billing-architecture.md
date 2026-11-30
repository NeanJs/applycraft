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

AI credit periods are calendar months in UTC. Each period has an allowance, used credits, reserved credits, and unique user/period identity.

AI transactions are unique per `(userId, idempotencyKey)`. A transaction starts `RESERVED`, moves to `CONSUMED` after a successful generation, or `REFUNDED` after a post-reservation failure. The period counters are updated transactionally. Reservation uses an update guard and unique transaction key to prevent concurrent overspending and duplicate charges.

Credit weights:

- Resume tailoring: 3
- ATS analysis: 2
- Cover-letter generation: 2
- Bullet improvement: 1
- Resume summary: 1

Anonymous generation continues to use the existing IP rate limit and does not consume authenticated credit periods.

## Migration and deployment

The migration is:

`prisma/migrations/20261130000000_add_billing_plans_and_ai_credits/migration.sql`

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

The repository contains provider-independent subscription, customer, invoice, and billing-event schema fields. No provider adapter, checkout, webhook secret, fake success flow, card collection, or provider checkout is implemented. Only a valid server-verified provider subscription may later grant Pro entitlement.
