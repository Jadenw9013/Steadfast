"use client";

import { RouteRecovery } from "@/components/ui/route-recovery";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <RouteRecovery reset={reset} home="/coach/dashboard" />;
}
