import "server-only";
import DodoPayments from "dodopayments";
import productRegistry from "@/app/config/dodo-products.json";

export type DodoPlanKey = "PRO_MONTHLY" | "PRO_ANNUAL";
export type DodoCreditPackKey = "starter" | "plus" | "pro";
export type DodoEnvironment = "test_mode" | "live_mode";

type CatalogProduct = {
  name: string;
  type: string;
  price: number;
  test: string;
  live: string;
  credits?: number;
  monthly_credits?: number;
  interval?: string;
};

export interface DodoCatalogProduct
  extends Omit<CatalogProduct, "type" | "interval"> {
  type: "one_time" | "subscription";
  interval?: "month" | "year";
  key: DodoPlanKey | DodoCreditPackKey;
  productId: string;
  priceMinor: number;
  currency: string;
}

export interface DodoCreditPackDetails {
  key: DodoCreditPackKey;
  name: string;
  credits: number;
  priceMinor: number;
  currency: string;
}

export class DodoConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DodoConfigurationError";
  }
}

let client: DodoPayments | undefined;
let clientKey: string | undefined;

export function getDodoEnvironment(): DodoEnvironment {
  const environment = process.env.DODO_PAYMENTS_ENVIRONMENT;
  if (environment !== "test_mode" && environment !== "live_mode") {
    throw new DodoConfigurationError(
      "DODO_PAYMENTS_ENVIRONMENT must be explicitly set to test_mode or live_mode.",
    );
  }
  return environment;
}

function getCatalogProduct(
  key: DodoPlanKey | DodoCreditPackKey,
  product: CatalogProduct,
): DodoCatalogProduct {
  const environment = getDodoEnvironment();
  if (
    (product.type !== "one_time" && product.type !== "subscription") ||
    (product.interval !== undefined &&
      product.interval !== "month" &&
      product.interval !== "year")
  ) {
    throw new DodoConfigurationError("A Dodo catalog product is invalid.");
  }
  const priceMinor = Math.round(product.price * 100);
  if (!Number.isSafeInteger(priceMinor) || priceMinor <= 0) {
    throw new DodoConfigurationError("A Dodo catalog price is invalid.");
  }
  return {
    ...product,
    type: product.type,
    interval: product.interval,
    key,
    productId: environment === "live_mode" ? product.live : product.test,
    priceMinor,
    currency: productRegistry.currency,
  };
}

export function getDodoCreditPack(
  key: DodoCreditPackKey,
): DodoCatalogProduct {
  const product = productRegistry.products.credit_packs[key];
  if (!product) {
    throw new DodoConfigurationError("The requested Dodo credit pack is missing.");
  }
  getDodoCreditPackDetails(key);
  return getCatalogProduct(key, product);
}

export function getDodoCreditPackDetails(
  key: DodoCreditPackKey,
): DodoCreditPackDetails {
  const product = productRegistry.products.credit_packs[key];
  if (
    !product ||
    product.type !== "one_time" ||
    !Number.isSafeInteger(product.credits) ||
    product.credits <= 0 ||
    !Number.isFinite(product.price) ||
    product.price <= 0
  ) {
    throw new DodoConfigurationError("The requested Dodo credit pack is invalid.");
  }
  const priceMinor = Math.round(product.price * 100);
  if (!Number.isSafeInteger(priceMinor) || priceMinor <= 0) {
    throw new DodoConfigurationError("A Dodo catalog price is invalid.");
  }
  return {
    key,
    name: product.name,
    credits: product.credits,
    priceMinor,
    currency: productRegistry.currency,
  };
}

export function getDodoSubscriptionProduct(
  key: DodoPlanKey,
): DodoCatalogProduct {
  const catalogKey =
    key === "PRO_MONTHLY" ? "pro_monthly" : "pro_annual";
  const product = productRegistry.products.subscriptions[catalogKey];
  if (!product) {
    throw new DodoConfigurationError("The requested Dodo subscription product is missing.");
  }
  return getCatalogProduct(key, product);
}

export function getDodoClient(): DodoPayments {
  const environment = getDodoEnvironment();
  const modeKey =
    environment === "live_mode"
      ? "DODO_LIVE_PAYMENTS_API_KEY"
      : "DODO_TEST_PAYMENTS_API_KEY";
  const bearerToken =
    process.env[modeKey]?.trim() ||
    (environment === "test_mode"
      ? process.env.DODO_PAYMENTS_API_KEY?.trim()
      : undefined);
  if (!bearerToken) {
    throw new DodoConfigurationError(
      environment === "live_mode"
        ? "DODO_LIVE_PAYMENTS_API_KEY is required in live mode."
        : "DODO_TEST_PAYMENTS_API_KEY or DODO_PAYMENTS_API_KEY is required in test mode.",
    );
  }

  const nextClientKey = `${environment}:${bearerToken}`;
  if (client && clientKey === nextClientKey) return client;

  client = new DodoPayments({
    bearerToken,
    environment,
  });
  clientKey = nextClientKey;
  return client;
}

export function getDodoWebhookKey(): string {
  const environment = getDodoEnvironment();
  const modeKey =
    environment === "live_mode"
      ? "DODO_LIVE_PAYMENTS_WEBHOOK_KEY"
      : "DODO_TEST_PAYMENTS_WEBHOOK_KEY";
  const webhookKey =
    process.env[modeKey]?.trim() ||
    (environment === "test_mode"
      ? process.env.DODO_PAYMENTS_WEBHOOK_KEY?.trim()
      : undefined);
  if (!webhookKey) {
    throw new DodoConfigurationError(
      environment === "live_mode"
        ? "DODO_LIVE_PAYMENTS_WEBHOOK_KEY is required in live mode."
        : "DODO_TEST_PAYMENTS_WEBHOOK_KEY or DODO_PAYMENTS_WEBHOOK_KEY is required in test mode.",
    );
  }
  return webhookKey;
}

export function getDodoProductId(planKey: DodoPlanKey): string {
  return getDodoSubscriptionProduct(planKey).productId;
}

export function getDodoReturnUrl(): string {
  const appBaseUrl = process.env.APP_BASE_URL?.trim();
  const legacyReturnUrl = process.env.DODO_PAYMENTS_RETURN_URL?.trim();
  const configuredUrl = appBaseUrl ?? legacyReturnUrl;
  if (!configuredUrl) {
    throw new DodoConfigurationError("APP_BASE_URL is required.");
  }

  let parsed: URL;
  try {
    parsed = new URL(configuredUrl);
  } catch {
    throw new DodoConfigurationError("APP_BASE_URL must be an absolute URL.");
  }

  const isLocalHttp =
    process.env.NODE_ENV !== "production" &&
    parsed.protocol === "http:" &&
    ["localhost", "127.0.0.1"].includes(parsed.hostname);
  if (
    (parsed.protocol !== "https:" && !isLocalHttp) ||
    parsed.username ||
    parsed.password
  ) {
    throw new DodoConfigurationError(
      "APP_BASE_URL must use HTTPS and cannot include credentials.",
    );
  }

  return appBaseUrl
    ? new URL("/billing/return", parsed).toString()
    : parsed.toString();
}
