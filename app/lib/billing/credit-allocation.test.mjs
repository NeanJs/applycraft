import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("./credit-allocation.ts", import.meta.url), "utf8");
const output = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ES2022,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const allocation = await import(
  `data:text/javascript;base64,${Buffer.from(output).toString("base64")}`
);

describe("monthly-first credit allocation", () => {
  it("uses monthly allowance before purchased credits", () => {
    assert.deepEqual(
      allocation.planCreditAllocations(7, 5, "period-current", [
        { id: "pack-1", available: 20 },
      ]),
      [
        { source: "MONTHLY", creditPeriodId: "period-current", credits: 5 },
        { source: "PURCHASED", creditPurchaseId: "pack-1", credits: 2 },
      ],
    );
  });

  it("splits purchased allocation across oldest supplied grants", () => {
    assert.deepEqual(
      allocation.planCreditAllocations(
        5,
        0,
        "period-current",
        [
          { id: "oldest", available: 2 },
          { id: "next", available: 4 },
        ],
      ),
      [
        { source: "PURCHASED", creditPurchaseId: "oldest", credits: 2 },
        { source: "PURCHASED", creditPurchaseId: "next", credits: 3 },
      ],
    );
  });

  it("returns no allocation for insufficient or invalid balances", () => {
    assert.equal(
      allocation.planCreditAllocations(6, 2, "period-current", [
        { id: "pack-1", available: 3 },
      ]),
      null,
    );
    assert.equal(
      allocation.planCreditAllocations(0, 5, "period-current", []),
      null,
    );
    assert.equal(
      allocation.planCreditAllocations(1, -1, "period-current", []),
      null,
    );
  });
});
