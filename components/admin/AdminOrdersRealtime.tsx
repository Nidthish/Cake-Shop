"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@ably/pubsub-device";
import type { PubSubClient } from "@ably/pubsub-core/device";
import { ChannelProvider, PubSubClientProvider, useChannel } from "@ably/pubsub-device/react";

function OrderChannelListener({ onOrderEvent }: { onOrderEvent: () => void }) {
  const latestHandler = useRef(onOrderEvent);
  latestHandler.current = onOrderEvent;

  const { connectionError, channelError } = useChannel("admin-orders", () => {
    latestHandler.current();
  });

  useEffect(() => {
    if (connectionError) {
      console.warn("[Ably Admin] connectionError:", connectionError);
    }
    if (channelError) {
      console.warn("[Ably Admin] channelError:", channelError);
    }
  }, [connectionError, channelError]);

  return null;
}

export default function AdminOrdersRealtime({
  onOrderEvent,
}: {
  onOrderEvent: () => void;
}) {
  const [client, setClient] = useState<PubSubClient | null>(null);

  useEffect(() => {
    const c = createClient({
      authUrl: "/api/ably/auth",
      authMethod: "GET",
    });
    setClient(c);
    return () => {
      c.close();
      setClient(null);
    };
  }, []);

  if (!client) return null;

  return (
    <PubSubClientProvider client={client}>
      <ChannelProvider channelName="admin-orders">
        <OrderChannelListener onOrderEvent={onOrderEvent} />
      </ChannelProvider>
    </PubSubClientProvider>
  );
}
