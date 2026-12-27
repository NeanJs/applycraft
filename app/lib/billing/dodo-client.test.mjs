import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import ts from "typescript";

const nodeRequire = createRequire(import.meta.url);
const React = nodeRequire("react");
const { renderToStaticMarkup } = nodeRequire("react-dom/server");
const source = readFileSync(
  new URL("./dodo-client.ts", import.meta.url),
  "utf8",
);
const productRegistry = JSON.parse(
  readFileSync(new URL("../../config/dodo-products.json", import.meta.url), "utf8"),
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ES2022,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText
  .replace('import "server-only";', "")
  .replace(
    'import DodoPayments from "dodopayments";',
    `const DodoPayments = class {
      constructor(options) {
        this.options = options;
      }
    };`,
  )
  .replace(
    'import productRegistry from "@/app/config/dodo-products.json";',
    `const productRegistry = ${JSON.stringify(productRegistry)};`,
  );
const dodoClient = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`
);

const environmentKeys = [
  "DODO_PAYMENTS_ENVIRONMENT",
  "DODO_TEST_PAYMENTS_API_KEY",
  "DODO_LIVE_PAYMENTS_API_KEY",
  "DODO_TEST_PAYMENTS_WEBHOOK_KEY",
  "DODO_LIVE_PAYMENTS_WEBHOOK_KEY",
  "DODO_PAYMENTS_API_KEY",
  "DODO_PAYMENTS_WEBHOOK_KEY",
  "APP_BASE_URL",
  "DODO_PAYMENTS_RETURN_URL",
  "NODE_ENV",
];

function withEnvironment(values, callback) {
  const saved = new Map(
    environmentKeys.map((key) => [key, process.env[key]]),
  );
  for (const key of environmentKeys) delete process.env[key];
  Object.assign(process.env, values);

  try {
    return callback();
  } finally {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

describe("Dodo environment configuration", () => {
  it("renders only the available credit packs as current pricing offers", () => {
    const pricingSource = readFileSync(
      new URL(
        "../../(marketing)/(public)/pricing/PricingExperience.tsx",
        import.meta.url,
      ),
      "utf8",
    );
    const compiledPricing = ts.transpileModule(pricingSource, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
      },
    }).outputText;
    const asDefaultModule = (value) => ({ __esModule: true, default: value });
    const localRequire = (specifier) => {
      if (specifier === "next/link") {
        return asDefaultModule(({ href, children, ...props }) =>
          React.createElement("a", { href, ...props }, children),
        );
      }
      if (
        specifier === "@/app/components/billing/CreditPackPurchaseButtons"
      ) {
        return asDefaultModule(({ packs }) =>
          React.createElement(
            "div",
            { "data-credit-pack-keys": packs.map((pack) => pack.key).join(",") },
            "Existing credit-pack checkout",
          ),
        );
      }
      if (specifier === "@/app/lib/billing/pricing-flow") {
        return {
          getAuthPageHref: (page, path) =>
            `/${page}?redirect_url=${encodeURIComponent(path)}`,
        };
      }
      return nodeRequire(specifier);
    };
    const pricingModule = { exports: {} };
    new Function("require", "module", "exports", compiledPricing)(
      localRequire,
      pricingModule,
      pricingModule.exports,
    );
    const PricingExperience = pricingModule.exports.default;
    const packs = [
      { key: "starter", name: "Starter", credits: 10, priceMinor: 399, currency: "CAD" },
      { key: "plus", name: "Plus", credits: 30, priceMinor: 999, currency: "CAD" },
      { key: "pro", name: "Pro", credits: 75, priceMinor: 1999, currency: "CAD" },
    ];

    const guestMarkup = renderToStaticMarkup(
      React.createElement(PricingExperience, { packs, isSignedIn: false }),
    );
    const accountMarkup = renderToStaticMarkup(
      React.createElement(PricingExperience, { packs, isSignedIn: true }),
    );

    for (const pack of packs) {
      assert.match(guestMarkup, new RegExp(pack.name));
      assert.match(guestMarkup, new RegExp(`${pack.credits} non-expiring credits`));
      assert.match(guestMarkup, new RegExp(`${(pack.priceMinor / 100).toFixed(2)}`));
    }
    assert.doesNotMatch(guestMarkup, /PRO_MONTHLY|PRO_ANNUAL|Choose this Pro plan/);
    assert.match(guestMarkup, /Coming in a future update/);
    assert.match(accountMarkup, /data-credit-pack-keys="starter,plus,pro"/);
  });

  it("uses test-mode-specific credentials and product mapping", () =>
    withEnvironment(
      {
        DODO_PAYMENTS_ENVIRONMENT: "test_mode",
        DODO_TEST_PAYMENTS_API_KEY: "test-api",
        DODO_TEST_PAYMENTS_WEBHOOK_KEY: "test-webhook",
      },
      () => {
        assert.equal(dodoClient.getDodoEnvironment(), "test_mode");
        assert.equal(
          dodoClient.getDodoClient().options.environment,
          "test_mode",
        );
        assert.equal(
          dodoClient.getDodoClient().options.bearerToken,
          "test-api",
        );
        assert.equal(dodoClient.getDodoWebhookKey(), "test-webhook");
        assert.equal(
          dodoClient.getDodoProductId("PRO_MONTHLY"),
          productRegistry.products.subscriptions.pro_monthly.test,
        );
        assert.equal(
          dodoClient.getDodoProductId("PRO_ANNUAL"),
          productRegistry.products.subscriptions.pro_annual.test,
        );
        assert.equal(
          dodoClient.getDodoCreditPack("starter").productId,
          productRegistry.products.credit_packs.starter.test,
        );
        assert.deepEqual(
          ["starter", "plus", "pro"].map((key) => {
            const pack = dodoClient.getDodoCreditPackDetails(key);
            return {
              key: pack.key,
              credits: pack.credits,
              priceMinor: pack.priceMinor,
              productId: dodoClient.getDodoCreditPack(key).productId,
            };
          }),
          [
            {
              key: "starter",
              credits: 10,
              priceMinor: 399,
              productId: productRegistry.products.credit_packs.starter.test,
            },
            {
              key: "plus",
              credits: 30,
              priceMinor: 999,
              productId: productRegistry.products.credit_packs.plus.test,
            },
            {
              key: "pro",
              credits: 75,
              priceMinor: 1999,
              productId: productRegistry.products.credit_packs.pro.test,
            },
          ],
        );
      },
    ));

  it("allows legacy credential variables only as test-mode fallbacks", () =>
    withEnvironment(
      {
        DODO_PAYMENTS_ENVIRONMENT: "test_mode",
        DODO_PAYMENTS_API_KEY: "legacy-test-api",
        DODO_PAYMENTS_WEBHOOK_KEY: "legacy-test-webhook",
      },
      () => {
        assert.equal(
          dodoClient.getDodoClient().options.bearerToken,
          "legacy-test-api",
        );
        assert.equal(dodoClient.getDodoWebhookKey(), "legacy-test-webhook");
        assert.equal(
          dodoClient.getDodoProductId("PRO_MONTHLY"),
          productRegistry.products.subscriptions.pro_monthly.test,
        );
      },
    ));

  it("requires live-only credentials and selects live catalog IDs", () =>
    withEnvironment(
      {
        DODO_PAYMENTS_ENVIRONMENT: "live_mode",
        DODO_PAYMENTS_API_KEY: "legacy-test-api",
        DODO_PAYMENTS_WEBHOOK_KEY: "legacy-test-webhook",
      },
      () => {
        assert.throws(
          () => dodoClient.getDodoClient(),
          /DODO_LIVE_PAYMENTS_API_KEY is required/,
        );
        assert.throws(
          () => dodoClient.getDodoWebhookKey(),
          /DODO_LIVE_PAYMENTS_WEBHOOK_KEY is required/,
        );
        assert.equal(
          dodoClient.getDodoProductId("PRO_MONTHLY"),
          productRegistry.products.subscriptions.pro_monthly.live,
        );
        assert.equal(
          dodoClient.getDodoCreditPack("starter").productId,
          productRegistry.products.credit_packs.starter.live,
        );
        assert.deepEqual(
          ["starter", "plus", "pro"].map((key) =>
            dodoClient.getDodoCreditPack(key).productId,
          ),
          [
            productRegistry.products.credit_packs.starter.live,
            productRegistry.products.credit_packs.plus.live,
            productRegistry.products.credit_packs.pro.live,
          ],
        );
      },
    ));

  it("fails closed when the environment is not explicitly configured", () =>
    withEnvironment({}, () => {
      assert.throws(
        () => dodoClient.getDodoEnvironment(),
        /must be explicitly set/,
      );
      assert.throws(
        () => dodoClient.getDodoCreditPack("starter"),
        /must be explicitly set/,
      );
      assert.deepEqual(dodoClient.getDodoCreditPackDetails("starter"), {
        key: "starter",
        name: productRegistry.products.credit_packs.starter.name,
        credits: productRegistry.products.credit_packs.starter.credits,
        priceMinor: 399,
        currency: productRegistry.currency,
      });
    }));

  it("prefers secure app origin for the return URL and rejects invalid mode", () =>
    withEnvironment(
      {
        DODO_PAYMENTS_ENVIRONMENT: "test_mode",
        APP_BASE_URL: "https://applycraft.example",
      },
      () => {
        assert.equal(
          dodoClient.getDodoReturnUrl(),
          "https://applycraft.example/billing/return",
        );
        process.env.DODO_PAYMENTS_ENVIRONMENT = "production";
        assert.throws(
          () => dodoClient.getDodoEnvironment(),
          /must be explicitly set to test_mode or live_mode/,
        );
      },
    ));
});
