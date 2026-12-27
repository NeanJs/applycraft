export type CheckoutPlanKey = "PRO_MONTHLY" | "PRO_ANNUAL";
export type AuthPage = "sign-in" | "sign-up";

const APP_ORIGIN = "https://applycraft.invalid";
const DEFAULT_AUTH_REDIRECT = "/dashboard";

export function getCheckoutPlanKey(value: unknown): CheckoutPlanKey | null {
  return value === "PRO_MONTHLY" || value === "PRO_ANNUAL" ? value : null;
}

export function getCheckoutConfirmationPath(planKey: CheckoutPlanKey): string {
  return `/pricing/checkout?plan=${planKey}`;
}

export function getPricingPlanPath(planKey: CheckoutPlanKey): string {
  return `/pricing?plan=${planKey}`;
}

export function getRequestOrigin(
  host: string | null,
  forwardedProtocol: string | null,
): string | null {
  const normalizedHost = host?.trim();
  if (
    !normalizedHost ||
    normalizedHost.includes(",") ||
    /[\s/\\@?#]/.test(normalizedHost)
  ) {
    return null;
  }

  const protocol = forwardedProtocol?.split(",")[0]?.trim().toLowerCase();
  const isLocalHost = /^(localhost|127(?:\.\d{1,3}){3}|\[::1\])(?::\d+)?$/i.test(
    normalizedHost,
  );
  const scheme = protocol || (isLocalHost ? "http" : "https");
  if (scheme !== "http" && scheme !== "https") return null;

  try {
    const origin = new URL(`${scheme}://${normalizedHost}`);
    if (
      origin.username ||
      origin.password ||
      origin.pathname !== "/" ||
      origin.search ||
      origin.hash
    ) {
      return null;
    }
    return origin.origin;
  } catch {
    return null;
  }
}

export function getSafeReturnPath(
  value: unknown,
  requestOrigin?: string | null,
): string {
  if (
    typeof value !== "string" ||
    value.includes("\\") ||
    value.trim() !== value ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    return DEFAULT_AUTH_REDIRECT;
  }

  try {
    const isRelativePath = value.startsWith("/") && !value.startsWith("//");
    const destination = isRelativePath
      ? new URL(value, APP_ORIGIN)
      : requestOrigin
        ? new URL(value)
        : null;
    if (!destination) return DEFAULT_AUTH_REDIRECT;
    const expectedOrigin = isRelativePath
      ? APP_ORIGIN
      : requestOrigin
        ? new URL(requestOrigin).origin
        : null;
    if (!expectedOrigin || destination.origin !== expectedOrigin) {
      return DEFAULT_AUTH_REDIRECT;
    }
    return `${destination.pathname}${destination.search}${destination.hash}`;
  } catch {
    return DEFAULT_AUTH_REDIRECT;
  }
}

export function getAuthPageHref(page: AuthPage, returnPath: unknown): string {
  return `/${page}?redirect_url=${encodeURIComponent(getSafeReturnPath(returnPath))}`;
}

export function getAuthCancellationHref(returnPath: unknown): string | null {
  const safePath = getSafeReturnPath(returnPath);
  const destination = new URL(safePath, APP_ORIGIN);
  if (destination.pathname !== "/pricing/checkout") return null;

  const planKeys = destination.searchParams.getAll("plan");
  const planKey =
    planKeys.length === 1 ? getCheckoutPlanKey(planKeys[0]) : null;
  return planKey ? getPricingPlanPath(planKey) : "/pricing";
}

export function getCheckoutCancellationUrl(
  returnUrl: string,
  planKey: CheckoutPlanKey,
): string {
  const cancellation = new URL("/pricing/checkout", returnUrl);
  cancellation.searchParams.set("plan", planKey);
  cancellation.searchParams.set("checkout", "cancelled");
  return cancellation.toString();
}
