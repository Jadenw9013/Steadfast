import { notificationDestination } from "@/lib/email/urls";

export function notificationEntry(
  user: { activeRole: string; isCoach?: boolean; isClient?: boolean; isDeactivated: boolean },
  requested: unknown
):
  | { kind: "none" }
  | { kind: "open"; destination: string }
  | { kind: "switch"; destination: string; role: "COACH" | "CLIENT" }
  | { kind: "unavailable" } {
  const destination = notificationDestination(requested);
  if (!destination || user.isDeactivated) return { kind: "none" };
  const role = destination.startsWith("/coach/") ? "COACH" : "CLIENT";
  if (user.activeRole === role) return { kind: "open", destination };
  if (role === "COACH" ? !user.isCoach : !user.isClient) return { kind: "unavailable" };
  return { kind: "switch", destination, role };
}
