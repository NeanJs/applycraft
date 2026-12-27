export type CheckoutPlanKey = "PRO_MONTHLY" | "PRO_ANNUAL";

export interface CheckoutUser {
  id: string;
  email: string;
}

interface CheckoutDependencies {
  getAuthenticatedUser(): Promise<CheckoutUser | null>;
  hasActiveProSubscription(userId: string): Promise<boolean>;
  createCheckoutUrl(
    user: CheckoutUser,
    planKey: CheckoutPlanKey,
  ): Promise<string>;
}

function isCheckoutPlanKey(value: unknown): value is CheckoutPlanKey {
  return value === "PRO_MONTHLY" || value === "PRO_ANNUAL";
}

export function createDodoCheckoutHandler(dependencies: CheckoutDependencies) {
  return async function POST(request: Request): Promise<Response> {
    let user: CheckoutUser | null;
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

    const planKey =
      typeof body === "object" && body !== null && "planKey" in body
        ? body.planKey
        : undefined;
    if (!isCheckoutPlanKey(planKey)) {
      return Response.json({ error: "Invalid plan." }, { status: 400 });
    }

    try {
      if (await dependencies.hasActiveProSubscription(user.id)) {
        return Response.json(
          { error: "An active Pro subscription already exists." },
          { status: 409 },
        );
      }

      const checkoutUrl = await dependencies.createCheckoutUrl(user, planKey);
      return Response.json({ checkoutUrl });
    } catch {
      return Response.json(
        { error: "Unable to start checkout. Please try again." },
        { status: 502 },
      );
    }
  };
}
