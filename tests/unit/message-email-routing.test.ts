import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const mocks = vi.hoisted(() => ({
  user: vi.fn(),
  sendEmail: vi.fn(),
  assignment: vi.fn(),
  recipient: vi.fn(),
  message: vi.fn(),
}));
vi.mock("@/lib/auth/roles", () => ({ getCurrentDbUser: mocks.user }));
vi.mock("@/lib/db", () => ({
  db: {
    coachClient: { findFirst: mocks.assignment, findUnique: mocks.assignment },
    user: { findUnique: mocks.recipient },
    message: { create: mocks.message },
  },
}));
vi.mock("@/lib/messages/permissions", () => ({ assertMessagingAllowed: vi.fn() }));
vi.mock("@/lib/email/sendEmail", () => ({ sendEmail: mocks.sendEmail }));
vi.mock("@/lib/sms/notify", () => ({
  notifyCoachMessage: vi.fn().mockResolvedValue(undefined),
  notifyClientMessage: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/notifications/push", () => ({
  pushNewMessage: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/observability/report", () => ({ reportServerError: vi.fn() }));
import { sendMessage } from "@/app/actions/messages";
import { POST } from "@/app/api/messages/route";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("APP_URL", "https://app.example.test/");
  mocks.assignment.mockResolvedValue({ id: "synthetic-assignment", coachId: "synthetic-coach" });
  mocks.recipient.mockResolvedValue({
    email: "recipient@example.test",
    firstName: "Recipient",
    emailClientMessages: true,
    emailCoachMessages: true,
    pushClientMessages: false,
    pushCoachMessages: false,
  });
  mocks.message.mockResolvedValue({
    id: "message",
    body: "Synthetic message",
    senderId: "synthetic-client",
    createdAt: new Date("2026-12-11"),
    weekOf: new Date("2026-12-07"),
  });
  mocks.sendEmail.mockResolvedValue({ success: true });
});
afterEach(() => vi.unstubAllEnvs());

function emailDestination(index: number): string | null {
  const content = mocks.sendEmail.mock.calls[index][0] as { text: string };
  const href = content.text.match(/https:\/\/[^\s]+/)?.[0];
  return new URL(href!).searchParams.get("redirect_url");
}

describe("web and REST notification routing", () => {
  it.each([
    ["CLIENT", "synthetic-client", "/coach/clients/synthetic-client/messages"],
    ["COACH", "synthetic-coach", "/client/messages"],
  ])("sends %s notifications to the same existing destination", async (role, userId, expected) => {
    mocks.user.mockResolvedValue({
      id: userId,
      activeRole: role,
      isClient: role === "CLIENT",
      isCoach: role === "COACH",
      firstName: "Sender",
    });
    await sendMessage({
      clientId: "synthetic-client",
      body: "Synthetic message",
      weekStartDate: "2026-12-07",
    });
    await vi.waitFor(() => expect(mocks.sendEmail).toHaveBeenCalledTimes(1));
    const response = await POST(
      new NextRequest("https://app.example.test/api/messages", {
        method: "POST",
        body: JSON.stringify({ clientId: "synthetic-client", content: "Synthetic message" }),
      })
    );
    expect(response.status).toBe(201);
    await vi.waitFor(() => expect(mocks.sendEmail).toHaveBeenCalledTimes(2));
    expect(emailDestination(0)).toBe(expected);
    expect(emailDestination(1)).toBe(expected);
  });
  it("retains email preference gating", async () => {
    mocks.user.mockResolvedValue({
      id: "synthetic-client",
      activeRole: "CLIENT",
      isClient: true,
      isCoach: false,
      firstName: "Client",
    });
    mocks.recipient.mockResolvedValue({
      email: "recipient@example.test",
      emailClientMessages: false,
    });
    await sendMessage({
      clientId: "synthetic-client",
      body: "Synthetic message",
      weekStartDate: "2026-12-07",
    });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });
});
