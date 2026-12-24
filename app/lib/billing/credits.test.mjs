import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import ts from "typescript";

const allocatorSource = readFileSync(
  new URL("./credit-allocation.ts", import.meta.url),
  "utf8",
);
const allocatorCompiled = ts.transpileModule(allocatorSource, {
  compilerOptions: {
    module: ts.ModuleKind.ES2022,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const allocator = await import(
  `data:text/javascript;base64,${Buffer.from(allocatorCompiled).toString("base64")}`
);

let state;
let failPurchasedUpdate = false;

function clone(value) {
  return structuredClone(value);
}

function updateCounter(row, data) {
  for (const [key, operation] of Object.entries(data)) {
    if (operation && typeof operation === "object") {
      if ("increment" in operation) row[key] += operation.increment;
      else if ("decrement" in operation) row[key] -= operation.decrement;
    } else {
      row[key] = operation;
    }
  }
}

function matchesCounters(row, where) {
  for (const [key, value] of Object.entries(where)) {
    if (key === "id" || key === "userId" || key === "status") {
      if (row[key] !== value) return false;
    } else if (typeof value === "number" && row[key] !== value) {
      return false;
    } else if (
      value &&
      typeof value === "object" &&
      "gte" in value &&
      row[key] < value.gte
    ) {
      return false;
    }
  }
  return true;
}

function makeTransaction() {
  return {
    aiCreditPeriod: {
      async upsert({ where, create, update }) {
        const period = state.periods.find(
          (item) =>
            item.userId === where.userId_periodStart.userId &&
            item.periodStart.getTime() ===
              where.userId_periodStart.periodStart.getTime(),
        );
        if (period) Object.assign(period, update);
        else state.periods.push(create);
        return clone(period ?? create);
      },
      async updateMany({ where, data }) {
        const period = state.periods.find(
          (item) =>
            item.id === where.id &&
            (where.creditsUsed === undefined ||
              item.creditsUsed === where.creditsUsed) &&
            (typeof where.creditsReserved === "number"
              ? item.creditsReserved === where.creditsReserved
              : !where.creditsReserved?.gte ||
                item.creditsReserved >= where.creditsReserved.gte),
        );
        if (!period) return { count: 0 };
        updateCounter(period, data);
        return { count: 1 };
      },
      async findUniqueOrThrow({ where }) {
        const period = state.periods.find((item) => item.id === where.id);
        if (!period) throw new Error("Missing period.");
        return clone(period);
      },
    },
    aiCreditTransaction: {
      async findUnique({ where }) {
        const transaction = state.transactions.find(
          (item) =>
            item.userId === where.userId_idempotencyKey.userId &&
            item.idempotencyKey ===
              where.userId_idempotencyKey.idempotencyKey,
        );
        return transaction ? clone(transaction) : null;
      },
      async findFirst({ where }) {
        const transaction = state.transactions.find(
          (item) =>
            item.id === where.id &&
            item.userId === where.userId &&
            item.status === where.status,
        );
        return transaction ? clone(transaction) : null;
      },
      async create({ data }) {
        const transaction = { ...data, id: `tx-${state.transactions.length + 1}` };
        state.transactions.push(transaction);
        return clone(transaction);
      },
      async update({ where, data }) {
        const transaction = state.transactions.find(
          (item) => item.id === where.id,
        );
        Object.assign(transaction, data);
        return clone(transaction);
      },
      async updateMany({ where, data }) {
        const transaction = state.transactions.find(
          (item) =>
            item.id === where.id &&
            item.userId === where.userId &&
            item.status === where.status,
        );
        if (!transaction) return { count: 0 };
        Object.assign(transaction, data);
        return { count: 1 };
      },
    },
    creditPackPurchase: {
      async findMany({ where }) {
        return clone(
          state.purchases.filter(
            (item) =>
              item.userId === where.userId && item.status === where.status,
          ),
        );
      },
      async updateMany({ where, data }) {
        if (failPurchasedUpdate) return { count: 0 };
        const purchase = state.purchases.find((item) =>
          matchesCounters(item, where),
        );
        if (!purchase) return { count: 0 };
        updateCounter(purchase, data);
        return { count: 1 };
      },
    },
    aiCreditAllocation: {
      async createMany({ data }) {
        state.allocations.push(...clone(data));
        return { count: data.length };
      },
      async findMany({ where }) {
        return clone(
          state.allocations.filter(
            (item) => item.transactionId === where.transactionId,
          ),
        );
      },
      async deleteMany({ where }) {
        const priorLength = state.allocations.length;
        state.allocations = state.allocations.filter(
          (item) => item.transactionId !== where.transactionId,
        );
        return { count: priorLength - state.allocations.length };
      },
    },
  };
}

const fakePrisma = {
  billingPlan: {
    async findFirst() {
      return { monthlyAiCredits: 5 };
    },
  },
  async $transaction(callback) {
    const snapshot = clone(state);
    try {
      return await callback(makeTransaction());
    } catch (error) {
      state = snapshot;
      throw error;
    }
  },
};

globalThis.__creditsTestPrisma = fakePrisma;
const creditSource = readFileSync(new URL("./credits.ts", import.meta.url), "utf8")
  .replace('import "server-only";', "")
  .replace(
    'import { prisma } from "@/app/lib/prisma";',
    "const prisma = globalThis.__creditsTestPrisma;",
  )
  .replace(
    'import { getUtcCreditPeriod } from "./credit-period";',
    `const getUtcCreditPeriod = (now) => {
      const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      const periodEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
      return { periodStart, periodEnd };
    };`,
  )
  .replace(
    'import { getUserEntitlements } from "./entitlements";',
    'const getUserEntitlements = async () => ({ planKey: "FREE" });',
  )
  .replace(
    'import { CREDIT_COSTS, type CreditFeatureKey } from "./plans";',
    `const CREDIT_COSTS = {
      resumeTailoring: 3,
      atsAnalysis: 2,
      coverLetterGeneration: 2,
      bulletImprovement: 1,
      resumeSummaryGeneration: 1,
    };`,
  )
  .replace(
    'import { planCreditAllocations } from "./credit-allocation";',
    `const planCreditAllocations = ${allocator.planCreditAllocations.toString()};`,
  );
const creditCompiled = ts.transpileModule(creditSource, {
  compilerOptions: {
    module: ts.ModuleKind.ES2022,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const credits = await import(
  `data:text/javascript;base64,${Buffer.from(creditCompiled).toString("base64")}`
);

function makeState({ monthlyUsed = 4, purchasedCredits = 3 } = {}) {
  return {
    periods: [
      {
        id: "period-current",
        userId: "user-1",
        periodStart: new Date("2026-12-01T00:00:00.000Z"),
        periodEnd: new Date("2027-01-01T00:00:00.000Z"),
        planKey: "FREE",
        allowance: 5,
        creditsUsed: monthlyUsed,
        creditsReserved: 0,
      },
    ],
    purchases:
      purchasedCredits > 0
        ? [
            {
              id: "purchase-oldest",
              userId: "user-1",
              status: "PAID",
              creditsGranted: purchasedCredits,
              creditsUsed: 0,
              creditsReserved: 0,
            },
          ]
        : [],
    transactions: [],
    allocations: [],
  };
}

const now = new Date("2026-12-10T12:00:00.000Z");

describe("source-aware credit reservations", () => {
  it("reserves monthly credits first, then consumes each recorded source exactly once", async () => {
    state = makeState();
    failPurchasedUpdate = false;

    const reservation = await credits.reserveCredits(
      "user-1",
      "resumeTailoring",
      "tailor-1",
      now,
    );
    assert.deepEqual(state.allocations, [
      {
        transactionId: reservation.id,
        source: "MONTHLY",
        creditPeriodId: "period-current",
        creditPurchaseId: null,
        credits: 1,
      },
      {
        transactionId: reservation.id,
        source: "PURCHASED",
        creditPeriodId: null,
        creditPurchaseId: "purchase-oldest",
        credits: 2,
      },
    ]);
    assert.equal(state.periods[0].creditsReserved, 1);
    assert.equal(state.purchases[0].creditsReserved, 2);

    await credits.consumeReservedCredits("user-1", reservation.id);
    await credits.consumeReservedCredits("user-1", reservation.id);
    assert.equal(state.periods[0].creditsUsed, 5);
    assert.equal(state.periods[0].creditsReserved, 0);
    assert.equal(state.purchases[0].creditsUsed, 2);
    assert.equal(state.purchases[0].creditsReserved, 0);
    assert.equal(state.transactions[0].status, "CONSUMED");
  });

  it("restores the original monthly and purchased sources when a reservation is refunded", async () => {
    state = makeState();
    failPurchasedUpdate = false;
    const reservation = await credits.reserveCredits(
      "user-1",
      "resumeTailoring",
      "tailor-refund",
      now,
    );
    await credits.refundReservedCredits("user-1", reservation.id);
    await credits.refundReservedCredits("user-1", reservation.id);

    assert.equal(state.periods[0].creditsReserved, 0);
    assert.equal(state.purchases[0].creditsReserved, 0);
    assert.equal(state.periods[0].creditsUsed, 4);
    assert.equal(state.purchases[0].creditsUsed, 0);
    assert.equal(state.transactions[0].status, "REFUNDED");
  });

  it("returns an idempotent reservation without allocating or charging twice", async () => {
    state = makeState();
    failPurchasedUpdate = false;
    const first = await credits.reserveCredits(
      "user-1",
      "resumeTailoring",
      "tailor-idempotent",
      now,
    );
    const duplicate = await credits.reserveCredits(
      "user-1",
      "resumeTailoring",
      "tailor-idempotent",
      now,
    );

    assert.equal(duplicate.id, first.id);
    assert.equal(duplicate.duplicate, true);
    assert.equal(state.allocations.length, 2);
    assert.equal(state.periods[0].creditsReserved, 1);
    assert.equal(state.purchases[0].creditsReserved, 2);
    await assert.rejects(
      credits.reserveCredits(
        "user-1",
        "coverLetterGeneration",
        "tailor-idempotent",
        now,
      ),
      /already assigned/,
    );
  });

  it("rolls back a split reservation if a source balance changes concurrently", async () => {
    state = makeState();
    failPurchasedUpdate = true;

    await assert.rejects(
      credits.reserveCredits(
        "user-1",
        "resumeTailoring",
        "tailor-concurrent",
        now,
      ),
      /changed while reserving/,
    );
    assert.equal(state.periods[0].creditsReserved, 0);
    assert.equal(state.purchases[0].creditsReserved, 0);
    assert.equal(state.transactions.length, 0);
    assert.equal(state.allocations.length, 0);
  });
});
