import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import ts from "typescript";

const source = readFileSync(
  new URL("./billing-return-state.ts", import.meta.url),
  "utf8",
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ES2022,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const { getBillingReturnContent } = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`
);

describe("billing return UI states", () => {
  it("shows a verified confirmation only for the confirmed state", () => {
    const confirmed = getBillingReturnContent("confirmed");

    assert.match(confirmed.title, /subscription is confirmed/);
    assert.equal(confirmed.showRetry, false);
    assert.match(confirmed.description, /received and verified/);
  });

  it("keeps checking, pending, and error states retryable without claiming activation", () => {
    for (const state of ["checking", "pending", "error"]) {
      const content = getBillingReturnContent(state);

      assert.equal(content.showRetry, true);
      assert.doesNotMatch(content.title, /subscription is confirmed/);
      assert.doesNotMatch(content.description, /plan and credits are now shown/);
      if (state === "checking") {
        assert.match(content.description, /waiting for the signed billing update/);
      } else if (state === "pending") {
        assert.match(content.description, /does not activate a plan by itself/);
      } else {
        assert.match(content.description, /only after the billing status is verified/);
      }
    }
  });
});
