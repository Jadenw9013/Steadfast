import { accountReturnTo } from "@/lib/auth/entry";

const DEFAULT_ORIGIN = "https://steadfast-coaching.com";

/** Only deployment-owned configuration determines email origin, never request headers/input. */
export function applicationEmailOrigin(): string {
  for (const candidate of [process.env.APP_URL, process.env.NEXT_PUBLIC_APP_URL]) {
    if (!candidate?.trim()) continue;
    try {
      const url = new URL(candidate.trim());
      const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
      if (
        (url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
        url.username ||
        url.password ||
        url.search ||
        url.hash ||
        !/^\/*$/.test(url.pathname)
      )
        continue;
      return url.origin;
    } catch {
      /* Try the next explicitly configured origin. */
    }
  }
  return DEFAULT_ORIGIN;
}

/** Normalize internal destinations; invite/signature tokens and their query strings stay intact. */
export function internalEmailPath(value: string): string {
  const origin = applicationEmailOrigin();
  if (
    !value ||
    value.length > 4096 ||
    /[\s\\\u0000-\u001f\u007f]/.test(value) ||
    value.startsWith("//") ||
    /(?:^|\/)(?:\.|%2e){1,2}(?:\/|$|[?#])/i.test(value)
  )
    throw new Error("Invalid email destination");
  const target = new URL(value, origin);
  if (target.origin !== origin || target.username || target.password)
    throw new Error("Invalid email destination");
  const decoded = decodeURIComponent(decodeURIComponent(target.pathname));
  if (decoded !== target.pathname || /[\\\u0000-\u001f\u007f]/.test(decoded))
    throw new Error("Invalid email destination");
  // Older callers concatenate a configured trailing slash and a leading path slash.
  const pathname = target.pathname.replace(/\/{2,}/g, "/");
  if (
    !/^\/(?:client(?:\/[^?#]*)?|coach(?:\/[^?#]*)?|account|coaches(?:\/[^?#]*)?|sign-in|invite\/(?:team\/)?[A-Za-z0-9_-]+|onboarding\/(?:intake|sign)\/[A-Za-z0-9_-]+)$/.test(
      pathname
    )
  )
    throw new Error("Invalid email destination");
  return `${pathname}${target.search}${target.hash}`;
}

export function notificationDestination(value: unknown): string | null {
  const destination = accountReturnTo(value, applicationEmailOrigin());
  if (!/^\/(client|coach)([/?#]|$)/.test(destination)) return null;
  return destination.replace(/^\/coach(?=[?#]|$)/, "/coach/dashboard");
}

export function emailLink(destination: string): string {
  const path = internalEmailPath(destination);
  const protectedPath = notificationDestination(path);
  const href = protectedPath ? `/account?redirect_url=${encodeURIComponent(protectedPath)}` : path;
  return new URL(href, applicationEmailOrigin()).toString();
}

export function messageEmailDestination(
  recipientRole: "COACH" | "CLIENT",
  clientId: string
): string {
  if (!/^[A-Za-z0-9_-]+$/.test(clientId)) throw new Error("Invalid client identifier");
  return recipientRole === "COACH" ? `/coach/clients/${clientId}/messages` : "/client/messages";
}
