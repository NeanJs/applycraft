import type { DodoCreditPackKey } from "./dodo-client";

export interface CreditPackCheckoutUser {
  id: string;
  email: string;
}

interface CreditPackCheckoutDependencies {
  getAuthenticatedUser(): Promise<CreditPackCheckoutUser | null>;
  createPurchase(
    user: CreditPackCheckoutUser,
    productKey: DodoCreditPackKey,
  ): Promise<{ id: string }>;
  createCheckoutUrl(
    user: CreditPackCheckoutUser,
    purchaseId: string,
    productKey: DodoCreditPackKey,
  ): Promise<string>;
  cancelPurchase(purchaseId: string): Promise<void>;
}

function isCreditPackKey(value: unknown): value is DodoCreditPackKey {
  return value === "starter" || value === "plus" || value === "pro";
}

type CheckoutFailureStage =
  | "createPurchase"
  | "createCheckoutUrl"
  | "cancellation after failure";

function logCheckoutFailure(
  request: Request,
  stage: CheckoutFailureStage,
  error: unknown,
) {
  const isError = error instanceof Error;
  console.error("[DODO CREDIT PACK CHECKOUT ERROR]", {
    stage,
    name: isError ? error.name : typeof error,
    message: isError ? error.message : "Non-Error thrown",
    stack: isError ? error.stack : undefined,
    requestId: request.headers.get("x-vercel-id") ?? undefined,
  });
}

export function createDodoCreditPackCheckoutHandler(
  dependencies: CreditPackCheckoutDependencies,
) {
  return async function POST(request: Request): Promise<Response> {
    let user: CreditPackCheckoutUser | null;
    try {
      user = await dependencies.getAuthenticatedUser();
    } catch {
      return Response.json(
        { error: "Unable to verify your account." },
        { status: 500 },
      );
    }
    if (!user) {
      return Response.json({ error: "Unauthorized." }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "Invalid request body." }, { status: 400 });
    }

    const productKey =
      typeof body === "object" && body !== null && "productKey" in body
        ? body.productKey
        : undefined;
    if (!isCreditPackKey(productKey)) {
      return Response.json({ error: "Invalid credit pack." }, { status: 400 });
    }

    let purchase: { id: string } | null = null;
    let stage: CheckoutFailureStage = "createPurchase";
    try {
      purchase = await dependencies.createPurchase(user, productKey);
      stage = "createCheckoutUrl";
      const checkoutUrl = await dependencies.createCheckoutUrl(
        user,
        purchase.id,
        productKey,
      );
      return Response.json({ checkoutUrl });
    } catch (error) {
      logCheckoutFailure(request, stage, error);
      if (purchase) {
        try {
          stage = "cancellation after failure";
          await dependencies.cancelPurchase(purchase.id);
        } catch (cancellationError) {
          logCheckoutFailure(request, stage, cancellationError);
          return Response.json(
            { error: "Checkout could not start and its pending purchase needs review." },
            { status: 500 },
          );
        }
      }
      return Response.json(
        { error: "Unable to start checkout. Please try again." },
        { status: 502 },
      );
    }
  };
}
