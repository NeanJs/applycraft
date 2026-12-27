import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("./pricing-flow.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ES2022,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const flow = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`
);

describe("pricing subscription journey", () => {
  it("preserves the selected plan through both Clerk auth pages", () => {
    for (const page of ["sign-up", "sign-in"]) {
      for (const planKey of ["PRO_MONTHLY", "PRO_ANNUAL"]) {
        const returnPath = flow.getCheckoutConfirmationPath(planKey);
        const absoluteReturnUrl = `http://localhost:3000${returnPath}`;
        const safeReturnPath = flow.getSafeReturnPath(
          absoluteReturnUrl,
          flow.getRequestOrigin("localhost:3000", "http"),
        );
        const authUrl = new URL(
          flow.getAuthPageHref(page, safeReturnPath),
          "https://applycraft.test",
        );

        assert.equal(authUrl.pathname, `/${page}`);
        assert.equal(authUrl.searchParams.get("redirect_url"), returnPath);
      }
    }
  });

  it("rejects unsafe and malformed return destinations", () => {
    for (const value of [
      "https://attacker.test/",
      "//attacker.test/",
      "/\\attacker.test/",
      "https://attacker.test/pricing/checkout?plan=PRO_ANNUAL",
      ["/pricing/checkout?plan=PRO_MONTHLY"],
    ]) {
      assert.equal(
        flow.getSafeReturnPath(value, "http://localhost:3000"),
        "/dashboard",
      );
    }
  });

  it("preserves existing internal workspace redirects", () => {
    assert.equal(flow.getSafeReturnPath("/tracker"), "/tracker");
    const signUpUrl = new URL(
      flow.getAuthPageHref("sign-up", "/tracker"),
      "https://applycraft.test",
    );
    assert.equal(signUpUrl.searchParams.get("redirect_url"), "/tracker");
  });

  it("rejects invalid plan keys and only creates confirmation paths for Pro plans", () => {
    assert.equal(flow.getCheckoutPlanKey("FREE"), null);
    assert.equal(flow.getCheckoutPlanKey("PRO_MONTHLY"), "PRO_MONTHLY");
    assert.equal(
      flow.getCheckoutConfirmationPath("PRO_MONTHLY"),
      "/pricing/checkout?plan=PRO_MONTHLY",
    );
  });

  it("returns cancelled authentication to pricing with the selected plan", () => {
    assert.equal(
      flow.getAuthCancellationHref(
        "/pricing/checkout?plan=PRO_ANNUAL",
      ),
      "/pricing?plan=PRO_ANNUAL",
    );
    assert.equal(flow.getAuthCancellationHref("/tracker"), null);
  });

  it("returns cancelled Dodo checkout to a restartable confirmation", () => {
    const cancellationUrl = new URL(
      flow.getCheckoutCancellationUrl(
        "https://applycraft.test/billing/return",
        "PRO_MONTHLY",
      ),
    );

    assert.equal(cancellationUrl.origin, "https://applycraft.test");
    assert.equal(cancellationUrl.pathname, "/pricing/checkout");
    assert.equal(cancellationUrl.searchParams.get("plan"), "PRO_MONTHLY");
    assert.equal(cancellationUrl.searchParams.get("checkout"), "cancelled");
  });
});
