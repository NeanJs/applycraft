interface WebhookHandlerDependencies<TEvent> {
  verify(
    rawBody: string,
    headers: Record<string, string>,
  ): TEvent;
  isConfigurationError?(error: unknown): boolean;
  process(eventId: string, event: TEvent): Promise<void>;
  isProcessedDuplicate(eventId: string): Promise<boolean>;
}

export function createDodoWebhookHandler<TEvent>(
  dependencies: WebhookHandlerDependencies<TEvent>,
) {
  return async function POST(request: Request): Promise<Response> {
    const eventId = request.headers.get("webhook-id");
    const signature = request.headers.get("webhook-signature");
    const timestamp = request.headers.get("webhook-timestamp");

    if (!eventId || !signature || !timestamp) {
      return Response.json(
        { error: "Missing webhook signature headers." },
        { status: 400 },
      );
    }

    let rawBody: string;
    try {
      rawBody = await request.text();
    } catch {
      return Response.json({ error: "Invalid webhook body." }, { status: 400 });
    }

    let event: TEvent;
    try {
      event = dependencies.verify(rawBody, {
        "webhook-id": eventId,
        "webhook-signature": signature,
        "webhook-timestamp": timestamp,
      });
    } catch (error) {
      if (dependencies.isConfigurationError?.(error)) {
        return Response.json(
          { error: "Webhook verification is not configured." },
          { status: 503 },
        );
      }
      return Response.json({ error: "Invalid webhook signature." }, { status: 401 });
    }

    try {
      await dependencies.process(eventId, event);
      return Response.json({ received: true });
    } catch {
      try {
        if (await dependencies.isProcessedDuplicate(eventId)) {
          return Response.json({ received: true, duplicate: true });
        }
      } catch {
        return Response.json(
          { error: "Webhook processing failed." },
          { status: 500 },
        );
      }
      return Response.json(
        { error: "Webhook processing failed." },
        { status: 500 },
      );
    }
  };
}
