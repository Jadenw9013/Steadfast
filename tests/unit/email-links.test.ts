import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync } from "node:fs";
import path from "node:path";
import {
  applicationEmailOrigin,
  emailLink,
  internalEmailPath,
  messageEmailDestination,
  notificationDestination,
} from "@/lib/email/urls";
import { notificationEntry } from "@/lib/notifications/email-destination";
import { accountReturnTo, authEntryUrl } from "@/lib/auth/entry";
import * as templates from "@/lib/email/templates";

beforeEach(() => {
  vi.stubEnv("APP_URL", "https://app.example.test/");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
});
afterEach(() => vi.unstubAllEnvs());

const target = (href: string) => new URL(href).searchParams.get("redirect_url");

describe("email origin and destination safety", () => {
  it.each([
    "",
    "   ",
    "javascript:alert(1)",
    "https://name:password@example.test",
    "https://example.test/path",
    "http://remote.test",
  ])("uses a safe origin for invalid/empty APP_URL %s", (candidate) => {
    vi.stubEnv("APP_URL", candidate);
    expect(applicationEmailOrigin()).toBe("https://steadfast-coaching.com");
    expect(emailLink("/invite/synthetic-token")).toBe(
      "https://steadfast-coaching.com/invite/synthetic-token"
    );
  });
  it("normalizes trailing slashes and keeps the approved origin", () => {
    expect(applicationEmailOrigin()).toBe("https://app.example.test");
    expect(target(emailLink("https://app.example.test//coach/leads"))).toBe("/coach/leads");
  });
  it.each([
    "https://evil.test/client",
    "https://app.example.test.evil.test/client",
    "https://app.example.test@evil.test/client",
    "//evil.test/client",
    "/\\evil.test",
    "javascript:alert(1)",
    "/client/%255cevil",
    "/client/%2f%2fevil",
    "/client/\n",
    "/api/private",
    "/client/../coach",
    "/client/%2e%2e/coach",
    "/sign-up",
  ])("rejects unsafe URL %s", (value) => {
    expect(() => emailLink(value)).toThrow();
  });
  it("does not treat attacker redirect parameters as authorization", () => {
    expect(notificationDestination("https://evil.test/client")).toBeNull();
    expect(notificationDestination("/account?redirect_url=https://evil.test")).toBeNull();
    expect(notificationDestination(["/coach", "/client"])).toBeNull();
  });
  it("retains signed-out authentication return paths without another redirect allowlist", () => {
    const gateway = new URL(emailLink("/coach/clients/synthetic-client/messages"));
    const destination = gateway.pathname + gateway.search;
    expect(accountReturnTo(destination)).toBe(destination);
    const signIn = new URL(authEntryUrl(destination), gateway.origin);
    expect(signIn.searchParams.get("redirect_url")).toBe(destination);
    expect(target(gateway.toString())).toBe("/coach/clients/synthetic-client/messages");
  });
  it.each([
    "/invite/synthetic-token?source=email",
    "/invite/team/synthetic-token",
    "/onboarding/intake/synthetic-token",
    "/onboarding/sign/synthetic-token?revision=2",
  ])("preserves token destination %s", (destination) => {
    const href = emailLink(destination);
    expect(href).toBe(`https://app.example.test${destination}`);
    expect(internalEmailPath(href)).toBe(destination);
  });
  it("uses the actual existing owned coach thread route", () => {
    const destination = messageEmailDestination("COACH", "synthetic-client");
    expect(destination).toBe("/coach/clients/synthetic-client/messages");
    expect(existsSync(path.resolve("app/coach/clients/[clientId]/messages/page.tsx"))).toBe(true);
    expect(messageEmailDestination("CLIENT", "synthetic-client")).toBe("/client/messages");
    expect(() => messageEmailDestination("COACH", "../foreign")).toThrow();
  });
});

describe("notification role selection", () => {
  const dual = { activeRole: "CLIENT", isCoach: true, isClient: true, isDeactivated: false };
  it("requires explicit role switching while retaining the thread", () => {
    expect(notificationEntry(dual, "/coach/clients/synthetic/messages")).toEqual({
      kind: "switch",
      role: "COACH",
      destination: "/coach/clients/synthetic/messages",
    });
    expect(
      notificationEntry({ ...dual, activeRole: "COACH" }, "/coach/clients/synthetic/messages")
    ).toEqual({ kind: "open", destination: "/coach/clients/synthetic/messages" });
  });
  it("keeps deactivation and missing role permission authoritative", () => {
    expect(notificationEntry({ ...dual, isDeactivated: true }, "/coach/dashboard")).toEqual({
      kind: "none",
    });
    expect(notificationEntry({ ...dual, isCoach: false }, "/coach/dashboard")).toEqual({
      kind: "unavailable",
    });
  });
  it("repairs old /coach destinations without discarding role handling", () => {
    expect(notificationEntry(dual, "/coach")).toEqual({
      kind: "switch",
      role: "COACH",
      destination: "/coach/dashboard",
    });
    expect(notificationEntry(dual, "/coach?from=email")).toEqual({
      kind: "switch",
      role: "COACH",
      destination: "/coach/dashboard?from=email",
    });
  });
});

describe.each([
  ["server origin only", "https://app.example.test/", "", "https://app.example.test"],
  ["public origin only", "", "https://public.example.test/", "https://public.example.test"],
  [
    "both configured",
    "https://app.example.test/",
    "https://public.example.test/",
    "https://app.example.test",
  ],
  ["blank server origin", "   ", "https://public.example.test/", "https://public.example.test"],
  ["padded server origin", " https://app.example.test/// ", "", "https://app.example.test"],
])("central email template CTAs with %s", (_configuration, appOrigin, publicOrigin, origin) => {
  beforeEach(() => {
    vi.stubEnv("APP_URL", appOrigin);
    vi.stubEnv("NEXT_PUBLIC_APP_URL", publicOrigin);
  });
  const cases: [string, () => { text: string }, string][] = [
    [
      "request",
      () => templates.newRequestNotificationEmail("Coach", "Client", "client@example.test"),
      "/coach/leads",
    ],
    ["approval", () => templates.requestApprovedEmail("Client", "Coach"), "/sign-in"],
    ["waitlist", () => templates.waitlistConfirmationEmail("Client", "Coach"), "/coaches"],
    ["connected", () => templates.coachConnectedEmail("Client", "Coach"), "/client"],
    ["reminder", () => templates.checkinReminderEmail("Client"), "/client/check-in"],
    ["overdue", () => templates.checkinOverdueEmail("Client"), "/client/check-in"],
    [
      "submitted",
      () => templates.clientCheckinSubmittedEmail("Coach", "Client"),
      "/coach/dashboard",
    ],
    ["reviewed", () => templates.checkinReviewedEmail("Client"), "/client"],
    ["plan", () => templates.mealPlanUpdatedEmail("Client", "Coach"), "/client/meal-plan"],
    [
      "message",
      () =>
        templates.newMessageEmail(
          "Coach",
          "Client",
          messageEmailDestination("COACH", "synthetic-client")
        ),
      "/coach/clients/synthetic-client/messages",
    ],
    ["welcome", () => templates.welcomeEmail("Client"), "/client"],
    ["declined", () => templates.requestDeclinedEmail("Client", "Coach"), "/coaches"],
    [
      "testimonial",
      () => templates.newTestimonialEmail("Coach", "Client"),
      "/coach/marketplace/profile",
    ],
    [
      "signature",
      () => templates.formsForSignatureEmail("Client", "Coach", "/onboarding/sign/synthetic"),
      "/onboarding/sign/synthetic",
    ],
    [
      "signed",
      () => templates.formsSignedNotificationEmail("Coach", "Client", "/coach/leads/synthetic"),
      "/coach/leads/synthetic",
    ],
    [
      "activated",
      () => templates.clientActivatedWelcomeEmail("Client", "Coach", "/client"),
      "/client",
    ],
    [
      "invite",
      () => templates.clientActivatedInviteEmail("Client", "Coach", "/invite/synthetic"),
      "/invite/synthetic",
    ],
    [
      "intake",
      () => templates.intakePacketSentEmail("Client", "Coach", "/onboarding/intake/synthetic", 2),
      "/onboarding/intake/synthetic",
    ],
    [
      "review",
      () => templates.intakeSubmittedNotificationEmail("Client", "/coach/leads/synthetic/review"),
      "/coach/leads/synthetic/review",
    ],
  ];
  it.each(cases)("renders an absolute, navigable %s CTA", (_name, render, expected) => {
    const href = render().text.match(/https:\/\/[^\s]+/)?.[0];
    expect(href).toBeTruthy();
    const url = new URL(href!);
    expect(url.origin).toBe(origin);
    expect(url.searchParams.get("redirect_url") ?? url.pathname).toBe(expected);
  });
});
