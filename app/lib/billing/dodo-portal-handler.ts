export interface PortalUser {
  id: string;
}

interface PortalHandlerDependencies {
  getAuthenticatedUser(): Promise<PortalUser | null>;
  getOwnedCustomerId(userId: string): Promise<string | null>;
  createPortalUrl(customerId: string): Promise<string>;
}

export function createDodoPortalHandler(
  dependencies: PortalHandlerDependencies,
) {
  return async function POST(): Promise<Response> {
    const user = await dependencies.getAuthenticatedUser();
    if (!user) {
      return Response.json({ error: "Unauthorized." }, { status: 401 });
    }

    const customerId = await dependencies.getOwnedCustomerId(user.id);
    if (!customerId) {
      return Response.json(
        { error: "No Dodo Payments customer is linked to this account." },
        { status: 404 },
      );
    }

    try {
      const portalUrl = await dependencies.createPortalUrl(customerId);
      return Response.json({ portalUrl });
    } catch {
      return Response.json(
        { error: "Unable to open billing management. Please try again." },
        { status: 502 },
      );
    }
  };
}
