import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import ts from "typescript";

function toDataUrl(source) {
  return `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
}

function compile(source) {
  return ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ES2022,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
}

const plansSource = readFileSync(new URL("./plans.ts", import.meta.url), "utf8");
const plansUrl = toDataUrl(compile(plansSource));
const policySource = readFileSync(
  new URL("./entitlement-policy.ts", import.meta.url),
  "utf8",
);
const policyModule = compile(policySource).replaceAll(
  '"./plans"',
  JSON.stringify(plansUrl),
);
const policy = await import(toDataUrl(policyModule));
const plans = await import(plansUrl);

const NOW = new Date("2026-11-22T12:00:00.000Z");
const date = (value) => new Date(value);

function subscription(overrides = {}) {
  return {
    id: "sub-default",
    planKey: "PRO",
    status: "ACTIVE",
    trialStart: null,
    trialEnd: null,
    currentPeriodStart: date("2026-11-01T00:00:00.000Z"),
    currentPeriodEnd: date("2026-12-01T00:00:00.000Z"),
    cancelAtPeriodEnd: false,
    endedAt: null,
    createdAt: date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

function resolve(...subscriptions) {
  return policy.resolveUserEntitlements(subscriptions, NOW);
}

describe("subscription entitlement resolution", () => {
  it("uses FREE when the user has no subscription", () => {
    const result = resolve();
    assert.equal(result.planKey, "FREE");
    assert.equal(result.state, "NO_SUBSCRIPTION");
    assert.equal(result.subscriptionStatus, null);
  });

  describe("AI credit configuration", () => {
    it("maps generation features to the approved starting weights", () => {
      assert.deepEqual(plans.CREDIT_COSTS, {
        resumeTailoring: 3,
        atsAnalysis: 2,
        coverLetterGeneration: 2,
        bulletImprovement: 1,
        resumeSummaryGeneration: 1,
      });
    });
  });

  it("grants PRO for an active subscription", () => {
    const result = resolve(subscription());
    assert.equal(result.planKey, "PRO");
    assert.equal(result.state, "ACTIVE");
  });

  it("does not grant PRO for trial status because trials are disabled", () => {
    const result = resolve(
      subscription({
        status: "TRIALING",
        trialStart: date("2026-11-01T00:00:00.000Z"),
        trialEnd: date("2026-11-25T00:00:00.000Z"),
      }),
    );
    assert.equal(result.planKey, "FREE");
    assert.equal(result.state, "INCOMPLETE");
  });

  it("does not grant PRO for a trial that has not started or has expired", () => {
    const futureTrial = subscription({
      status: "TRIALING",
      trialStart: date("2026-11-23T00:00:00.000Z"),
      trialEnd: date("2026-11-30T00:00:00.000Z"),
    });
    const expiredTrial = subscription({
      status: "TRIALING",
      trialStart: date("2026-10-01T00:00:00.000Z"),
      trialEnd: date("2026-11-01T00:00:00.000Z"),
    });

    assert.equal(resolve(futureTrial).planKey, "FREE");
    assert.equal(resolve(expiredTrial).planKey, "FREE");
    assert.equal(resolve(expiredTrial).state, "INCOMPLETE");
  });

  it("requires a valid future period end for active subscriptions", () => {
    const missingEnd = subscription({ currentPeriodEnd: null });
    const invalidEnd = subscription({
      currentPeriodEnd: new Date(Number.NaN),
    });
    const periodExpired = subscription({
      currentPeriodEnd: date("2026-11-21T00:00:00.000Z"),
    });
    const active = subscription({
      currentPeriodEnd: date("2026-12-01T00:00:00.000Z"),
    });
    const ended = subscription({
      endedAt: date("2026-11-21T00:00:00.000Z"),
    });

    assert.equal(resolve(missingEnd).planKey, "FREE");
    assert.equal(resolve(missingEnd).state, "INVALID");
    assert.equal(resolve(invalidEnd).planKey, "FREE");
    assert.equal(resolve(invalidEnd).state, "INVALID");
    assert.equal(resolve(periodExpired).planKey, "FREE");
    assert.equal(resolve(periodExpired).state, "EXPIRED");
    assert.equal(resolve(active).planKey, "PRO");
    assert.equal(resolve(ended).planKey, "FREE");
  });

  it("preserves access until the end of a scheduled cancellation period", () => {
    const scheduled = subscription({ cancelAtPeriodEnd: true });
    const ended = subscription({
      cancelAtPeriodEnd: true,
      currentPeriodEnd: date("2026-11-21T00:00:00.000Z"),
    });
    const invalidEnd = subscription({
      status: "CANCELED",
      cancelAtPeriodEnd: true,
      currentPeriodEnd: new Date(Number.NaN),
    });
    const canceledScheduled = subscription({
      status: "CANCELED",
      cancelAtPeriodEnd: true,
    });
    const missingEnd = subscription({
      status: "CANCELED",
      cancelAtPeriodEnd: true,
      currentPeriodEnd: null,
    });
    const expiredEnd = subscription({
      status: "CANCELED",
      cancelAtPeriodEnd: true,
      currentPeriodEnd: date("2026-11-21T00:00:00.000Z"),
    });

    assert.equal(resolve(scheduled).planKey, "PRO");
    assert.equal(resolve(canceledScheduled).planKey, "PRO");
    assert.equal(resolve(ended).planKey, "FREE");
    assert.equal(resolve(missingEnd).planKey, "FREE");
    assert.equal(resolve(missingEnd).state, "INVALID");
    assert.equal(resolve(expiredEnd).planKey, "FREE");
    assert.equal(resolve(invalidEnd).planKey, "FREE");
    assert.equal(resolve(invalidEnd).state, "INVALID");
  });

  it("denies PAST_DUE access immediately because no grace period is configured", () => {
    const result = resolve(subscription({ status: "PAST_DUE" }));
    assert.equal(result.planKey, "FREE");
    assert.equal(result.state, "PAST_DUE");
  });

  it("does not let a newer incomplete checkout revoke existing access", () => {
    const active = subscription({
      id: "active",
      createdAt: date("2026-01-01T00:00:00.000Z"),
    });
    const incomplete = subscription({
      id: "incomplete",
      status: "INCOMPLETE",
      createdAt: date("2026-10-01T00:00:00.000Z"),
    });

    const result = resolve(active, incomplete);
    assert.equal(result.planKey, "PRO");
    assert.equal(result.state, "ACTIVE");
    assert.equal(result.hasSubscriptionConflicts, true);
  });

  it("keeps a still-valid grant when a newer subscription is expired", () => {
    const olderActive = subscription({
      id: "old-active",
      createdAt: date("2026-01-01T00:00:00.000Z"),
    });
    const newerExpired = subscription({
      id: "new-expired",
      status: "EXPIRED",
      createdAt: date("2026-10-01T00:00:00.000Z"),
    });
    const olderExpired = subscription({
      id: "old-expired",
      status: "EXPIRED",
      createdAt: date("2026-01-01T00:00:00.000Z"),
    });
    const newerActive = subscription({
      id: "new-active",
      createdAt: date("2026-10-01T00:00:00.000Z"),
    });

    const existingActiveResult = resolve(olderActive, newerExpired);
    assert.equal(existingActiveResult.planKey, "PRO");
    assert.equal(existingActiveResult.subscriptionStatus, "ACTIVE");
    assert.equal(existingActiveResult.hasSubscriptionConflicts, true);
    assert.equal(resolve(olderExpired, newerActive).planKey, "PRO");
  });

  it("keeps valid access when a newer record is past due, but uses PAST_DUE if no grant remains", () => {
    const active = subscription({
      id: "active",
      createdAt: date("2026-01-01T00:00:00.000Z"),
    });
    const pastDue = subscription({
      id: "past-due",
      status: "PAST_DUE",
      createdAt: date("2026-10-01T00:00:00.000Z"),
    });
    const expired = subscription({
      id: "expired",
      status: "EXPIRED",
      createdAt: date("2025-12-01T00:00:00.000Z"),
    });

    const withGrant = resolve(active, pastDue);
    assert.equal(withGrant.planKey, "PRO");
    assert.equal(withGrant.subscriptionStatus, "ACTIVE");
    assert.equal(withGrant.hasSubscriptionConflicts, true);

    const withoutGrant = resolve(expired, pastDue);
    assert.equal(withoutGrant.planKey, "FREE");
    assert.equal(withoutGrant.state, "PAST_DUE");
  });

  it("chooses the newest valid grant deterministically by creation date and ID", () => {
    const earlierTrial = subscription({
      id: "trial-early",
      status: "TRIALING",
      trialStart: date("2026-11-01T00:00:00.000Z"),
      trialEnd: date("2026-11-27T00:00:00.000Z"),
      createdAt: date("2026-01-01T00:00:00.000Z"),
    });
    const newerActive = subscription({
      id: "active-new",
      createdAt: date("2026-10-01T00:00:00.000Z"),
    });
    const tiedLaterId = subscription({
      id: "z-active",
      currentPeriodEnd: date("2026-12-15T00:00:00.000Z"),
      createdAt: date("2026-10-01T00:00:00.000Z"),
    });

    const result = resolve(earlierTrial, newerActive, tiedLaterId);
    assert.equal(result.planKey, "PRO");
    assert.equal(result.state, "ACTIVE");
    assert.equal(result.hasSubscriptionConflicts, true);
    assert.equal(
      result.accessEndsAt?.toISOString(),
      "2026-12-15T00:00:00.000Z",
    );
  });

  it("fails closed for unknown plans, invalid windows, and inconsistent states", () => {
    const cases = [
      subscription({ planKey: "ENTERPRISE" }),
      subscription({
        status: "TRIALING",
        trialStart: null,
        trialEnd: date("2026-11-30T00:00:00.000Z"),
      }),
      subscription({
        currentPeriodStart: date("2026-12-02T00:00:00.000Z"),
      }),
      subscription({
        currentPeriodStart: date("2026-11-30T00:00:00.000Z"),
        currentPeriodEnd: date("2026-11-25T00:00:00.000Z"),
      }),
      subscription({ endedAt: new Date(Number.NaN) }),
      subscription({ planKey: "FREE", status: "ACTIVE" }),
      subscription({ status: "UNKNOWN" }),
    ];

    for (const candidate of cases) {
      assert.equal(resolve(candidate).planKey, "FREE");
    }
  });

  it("uses unlimited limits unless an explicit numeric limit is configured", () => {
    const result = resolve();
    assert.deepEqual(
      result.features.jobApplications.limit,
      { kind: "unlimited" },
    );
    assert.equal(
      plans.PLAN_DEFINITIONS.FREE.entitlements.resumeStorage.limit.kind,
      "unlimited",
    );
  });

  it("throws typed errors for disabled features and exceeded numeric limits", () => {
    const base = resolve();
    const restricted = {
      ...base,
      features: {
        ...base.features,
        jobTrackerAccess: { enabled: false, limit: { kind: "unlimited" } },
        jobApplications: {
          enabled: true,
          limit: { kind: "limited", value: 2 },
        },
      },
    };

    assert.equal(
      policy.canUseEntitlementFeature(restricted, "jobTrackerAccess"),
      false,
    );
    assert.throws(
      () =>
        policy.assertEntitlementFeatureAccess(
          restricted,
          "jobTrackerAccess",
        ),
      policy.FeatureAccessDeniedError,
    );
    assert.doesNotThrow(() =>
      policy.assertUsageWithinLimit(restricted, "jobApplications", 1),
    );
    assert.throws(
      () =>
        policy.assertUsageWithinLimit(restricted, "jobApplications", 2),
      (error) =>
        error instanceof policy.UsageLimitExceededError &&
        error.limit === 2,
    );
  });
});
