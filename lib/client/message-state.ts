export type LocalDelivery = "sending" | "sent" | "failed";

/** Keep unacknowledged local rows through polls, without duplicating acknowledged ids. */
export function reconcileMessages<T extends { id: string; delivery?: LocalDelivery }>(
  incoming: T[],
  current: T[],
  removed: ReadonlySet<string>
): T[] {
  const visible = incoming.filter((message) => !removed.has(message.id));
  const ids = new Set(visible.map((message) => message.id));
  return [
    ...visible,
    ...current.filter(
      (message) => message.delivery && !ids.has(message.id) && !removed.has(message.id)
    ),
  ];
}

export function acknowledgeMessage<T extends { id: string; delivery?: LocalDelivery }>(
  current: T[],
  localId: string,
  serverId: string
): T[] {
  const confirmed = current.some((message) => message.id === serverId);
  return current.flatMap((message) =>
    message.id !== localId
      ? [message]
      : confirmed
        ? []
        : [{ ...message, id: serverId, delivery: "sent" as const }]
  );
}
