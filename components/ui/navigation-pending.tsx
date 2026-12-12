"use client";

import { useLinkStatus } from "next/link";

/** Must be rendered inside Link so navigation feedback follows its own request. */
export function NavigationPending() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span
      role="status"
      className="pointer-events-none absolute inset-x-2 bottom-0 h-1 rounded-full bg-blue-300 motion-safe:animate-pulse"
    >
      <span className="sr-only">Opening…</span>
    </span>
  );
}
