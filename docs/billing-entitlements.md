# Billing Entitlements

## Approved commercial configuration

The approved launch configuration is:

- Free: CAD $0, 5 AI credits per calendar-month allowance period.
- Pro Monthly: CAD $11.99/month, 50 AI credits per calendar-month allowance period.
- Pro Annual: CAD $99.99/year, 50 AI credits per calendar-month allowance period.
- Annual billing saves CAD $43.89 compared with twelve monthly payments at these prices.
- Annual subscriptions do not receive 360 credits upfront.
- No free trial.
- Job Tracker remains available to Free and Pro users.
- Dodo Payments hosted checkout requires an explicit environment selection; use test mode until end-to-end verification and explicit launch approval.
- Optional one-time credit packs supplement monthly allowances; monthly credits are spent first, and purchased credits do not expire.

Catalog data is stored in the `BillingPlan` Prisma model and queried server-side for the pricing page and credit allowance resolution. The frontend must not duplicate prices or allowances.

## Scope and current plan configuration

`app/lib/billing/plans.ts` is the single source for the `FREE` and `PRO` plan keys and feature entitlements. It intentionally defines no prices or trial duration. Dodo subscription state is written to the existing billing models; this integration does not add a separate entitlement system or organization/team billing.

The repository currently has no authenticated-user usage counter and no identified premium-only product features. Authenticated users can use the existing resume tools and job tracker without a per-user quota; resume storage has no write cap. Accordingly, the current FREE and PRO definitions both preserve those existing features as enabled and unlimited. This is a compatibility baseline, not a finalized commercial plan. Change these definitions only after product access and limits are decided.

The API's `AnonUsage` counter is separate: it uses the client IP for the existing anonymous tailoring rate limit and is incremented transactionally. It is not an authenticated-user quota and must not be repurposed as one.

## Subscription resolution policy

`getUserEntitlements(internalUserId)` reads subscriptions by the internal Prisma `User.id`; it does not use email or accept a client timestamp. Server routes must authenticate with Clerk, resolve/synchronize the internal user on the server, and pass that internal ID. Do not send subscription records, provider IDs, or this internal ID back to the browser as an entitlement source.

- No subscription, `INCOMPLETE`, `CANCELED`, or `EXPIRED` resolves to FREE unless another valid access-granting subscription exists.
- A known `PRO` `ACTIVE` subscription grants access only when `currentPeriodEnd` is a valid future date. A missing or invalid period end fails closed to FREE/INVALID; an elapsed period end resolves FREE/EXPIRED.
- Dodo checkout explicitly requests zero trial days. The shared resolver's handling of any pre-existing `TRIALING` records remains unchanged.
- `cancelAtPeriodEnd` does not remove access early. An active or scheduled-canceled PRO record remains entitled through its valid future current-period end; a scheduled cancellation without a valid end date fails closed.
- The resolver evaluates all records and chooses the newest valid access-granting record (`ACTIVE` or scheduled `CANCELED`) by `createdAt` descending and then ID descending. A newer `INCOMPLETE`, expired, invalid, or `PAST_DUE` record does not revoke a separate still-valid access grant. This precedence is deliberate for individual accounts with subscription history. The server-side result sets `hasSubscriptionConflicts` when newer non-access records were ignored or multiple grants coexist, so callers can surface or log the conflict rather than silently treating it as an ordinary single-subscription state.
- When no valid grant exists, the newest meaningful non-access state by `createdAt` and ID determines the returned FREE state. Thus `PAST_DUE` resolves to FREE immediately only when no other valid subscription grants access; no grace period is configured or implied. Invalid plan keys and inconsistent date windows fail closed.

## Usage checks and concurrency

Use `getUserEntitlements` once per server request and pass its result to `canUseEntitlementFeature`, `getEntitlementFeatureLimit`, or the assertion helpers when checking multiple features. The convenience functions `canUseFeature`, `getFeatureLimit`, and `assertFeatureAccess` each load the subscription records themselves.

`assertUsageWithinLimit` compares a server-obtained usage value with a configured numeric limit and throws `UsageLimitExceededError`; `assertEntitlementFeatureAccess` throws `FeatureAccessDeniedError`. These are policy helpers, not atomic quota reservations. No authenticated quota is currently configured or enforced. Before adding numeric limits, introduce a user-scoped usage source and enforce consumption with an atomic database update/transaction (including concurrent requests); do not rely on a read-then-write count. Existing anonymous rate limiting remains unchanged.

## Dodo payment lifecycle

The authenticated subscription checkout endpoint accepts only `PRO_MONTHLY` or `PRO_ANNUAL`. It resolves the Clerk identity to an internal Prisma user, reuses that user's Dodo customer mapping, and refuses checkout when the entitlement resolver already grants Pro. A checkout return only displays status; the page polls the authenticated status endpoint and shows confirmation only after the database contains a verified, current Dodo subscription.

Credit-pack checkout accepts only catalog keys and creates a pending, user-owned purchase record. A verified payment webhook must match the pending purchase, mapped Dodo customer, payment metadata, product cart, amount, and currency before its pack becomes spendable. Failed/canceled payments do not grant credits. Refunds and disputes remove remaining credit availability; if credits have already been spent or reserved, the purchase is flagged for reconciliation rather than silently making a balance negative.

An authenticated purchase owner may request controlled recovery for an already-processed purchase that is `RECONCILIATION_REQUIRED`. Recovery re-fetches the payment from Dodo and revalidates ownership, metadata, cart, currency, pre-tax amount, tax, and discounts. It is transactional and remains blocked by later processed refund or dispute events. It does not grant credits for missing tax or discounted payments.

The webhook verifies the unmodified request body with the official Dodo adapter, keys idempotency by Dodo's `webhook-id`, and updates billing records transactionally. Customer ownership comes from `BillingCustomer` provider IDs, not browser input alone. Full refunds revoke access only when the refunded invoice covers the subscription's current period; partial refunds do not remove an otherwise valid entitlement. Dodo subscription renewals do not directly create credit transactions or additional monthly allowances.
