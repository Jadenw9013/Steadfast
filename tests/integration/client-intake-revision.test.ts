import { afterAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { requireLocalTestDb } from "../helpers/require-local-test-db";
const mocks = vi.hoisted(() => ({ authUserId: "" }));
vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({ userId: mocks.authUserId }),
  currentUser: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/email/sendEmail", () => ({
  sendEmail: vi.fn().mockResolvedValue({ success: true }),
}));
vi.mock("@/lib/email/templates", () => ({
  formsForSignatureEmail: vi.fn(() => ({ subject: "Synthetic", html: "Synthetic" })),
}));
import { sendEmail } from "@/lib/email/sendEmail";
import { db } from "@/lib/db";
import { getCurrentDbUser } from "@/lib/auth/roles";
import {
  saveClientIntakeDraft,
  saveIntakeDraft,
  markIntakeReadyToSend,
  sendFormsForSignature,
} from "@/app/actions/intake";
import { intakeAnswerRevision } from "@/lib/intake/answer-revision";
const enabled = process.env.SECURITY_INTEGRATION === "1";
if (enabled) requireLocalTestDb();
const suite = enabled ? describe : describe.skip;
suite("intake content revision with real PostgreSQL row locks", () => {
  const users: string[] = [];
  const requests: string[] = [];
  afterAll(async () => {
    await db.coachingRequest.deleteMany({ where: { id: { in: requests } } });
    await db.coachProfile.deleteMany({ where: { userId: { in: users } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.$disconnect();
  });
  async function fixture() {
    const id = randomUUID();
    const owner = await db.user.create({
      data: {
        clerkId: `mobile-${id}`,
        email: `mobile-${id}@example.test`,
        isClient: true,
        isCoach: true,
      },
    });
    users.push(owner.id);
    mocks.authUserId = owner.clerkId;
    // Resolve the real role service before concurrent dynamic action imports.
    // Only Clerk identity is mocked; account lookup and ownership stay real.
    expect((await getCurrentDbUser()).id).toBe(owner.id);
    const profile = await db.coachProfile.create({
      data: { userId: owner.id, slug: `mobile-${id}` },
    });
    const request = await db.coachingRequest.create({
      data: {
        coachProfileId: profile.id,
        prospectId: owner.id,
        prospectName: "Synthetic revision test",
        prospectEmail: owner.email!,
        intakeAnswers: {},
      },
    });
    requests.push(request.id);
    return request.id;
  }
  it("only one concurrent writer can create from the missing-row revision", async () => {
    const requestId = await fixture();
    const expectedRevision = intakeAnswerRevision(null);
    const results = await Promise.all([
      saveClientIntakeDraft({ requestId, answers: { answer: "one" }, expectedRevision }),
      saveClientIntakeDraft({ requestId, answers: { answer: "two" }, expectedRevision }),
    ]);
    expect(results.filter((result) => result.success)).toHaveLength(1);
    expect(results.filter((result) => !result.success)).toEqual([
      { success: false, code: "STALE_DRAFT" },
    ]);
    expect(await db.clientFormSubmission.count({ where: { coachingRequestId: requestId } })).toBe(
      1
    );
  });
  it("rejects a delayed stale update and serializes two concurrent updates", async () => {
    const requestId = await fixture();
    const first = await saveClientIntakeDraft({
      requestId,
      answers: { answer: "initial" },
      expectedRevision: intakeAnswerRevision(null),
    });
    if (!first.success) throw new Error("fixture save failed");
    const results = await Promise.all([
      saveClientIntakeDraft({
        requestId,
        answers: { answer: "new-a" },
        expectedRevision: first.revision,
      }),
      saveClientIntakeDraft({
        requestId,
        answers: { answer: "new-b" },
        expectedRevision: first.revision,
      }),
    ]);
    expect(results.filter((result) => result.success)).toHaveLength(1);
    const before = await db.clientFormSubmission.findUniqueOrThrow({
      where: { coachingRequestId: requestId },
    });
    await expect(
      saveClientIntakeDraft({
        requestId,
        answers: { answer: "stale" },
        expectedRevision: first.revision,
      })
    ).resolves.toEqual({ success: false, code: "STALE_DRAFT" });
    const after = await db.clientFormSubmission.findUniqueOrThrow({
      where: { coachingRequestId: requestId },
    });
    expect(after.answers).toEqual(before.answers);
  });
  it("a foreign account cannot write even with the exact current revision", async () => {
    const requestId = await fixture();
    const id = randomUUID();
    const stranger = await db.user.create({
      data: {
        clerkId: `mobile-stranger-${id}`,
        email: `stranger-${id}@example.test`,
        isClient: true,
      },
    });
    users.push(stranger.id);
    mocks.authUserId = stranger.clerkId;
    await expect(
      saveClientIntakeDraft({
        requestId,
        answers: { answer: "foreign" },
        expectedRevision: intakeAnswerRevision(null),
      })
    ).rejects.toThrow("Unauthorized");
    expect(await db.clientFormSubmission.count({ where: { coachingRequestId: requestId } })).toBe(
      0
    );
  });
  it("coach and client creation compete against the same missing-row revision", async () => {
    const requestId = await fixture();
    const expectedRevision = intakeAnswerRevision(null);
    const results = await Promise.all([
      saveIntakeDraft({ requestId, answers: { answer: "coach" }, expectedRevision }),
      saveClientIntakeDraft({ requestId, answers: { answer: "client" }, expectedRevision }),
    ]);
    expect(results.filter((result) => result.success)).toHaveLength(1);
    expect(results.filter((result) => !result.success)).toEqual([
      { success: false, code: "STALE_DRAFT" },
    ]);
    expect(await db.clientFormSubmission.count({ where: { coachingRequestId: requestId } })).toBe(
      1
    );
  });
  it("a stale coach save and ready action cannot overwrite a newer client answer", async () => {
    const requestId = await fixture();
    const original = await saveIntakeDraft({
      requestId,
      answers: { answer: "original", _coachNotes: "private" },
      expectedRevision: intakeAnswerRevision(null),
    });
    if (!original.success) throw new Error("fixture failed");
    const client = await saveClientIntakeDraft({
      requestId,
      answers: { answer: "latest", _coachNotes: "forged" },
      expectedRevision: original.revision,
    });
    expect(client.success).toBe(true);
    await expect(
      saveIntakeDraft({
        requestId,
        answers: { answer: "stale" },
        expectedRevision: original.revision,
      })
    ).resolves.toEqual({ success: false, code: "STALE_DRAFT" });
    await expect(
      markIntakeReadyToSend({ requestId, expectedRevision: original.revision })
    ).resolves.toEqual({ success: false, code: "STALE_DRAFT" });
    const stored = await db.clientFormSubmission.findUniqueOrThrow({
      where: { coachingRequestId: requestId },
    });
    expect(stored.answers).toEqual({ answer: "latest", _coachNotes: "private" });
    expect(stored.status).toBe("DRAFT");
  });
  it("a client change racing ready always invalidates the old reviewed snapshot", async () => {
    const requestId = await fixture();
    const first = await saveIntakeDraft({
      requestId,
      answers: { answer: "reviewed" },
      expectedRevision: intakeAnswerRevision(null),
    });
    if (!first.success) throw new Error("fixture failed");
    const [, changed] = await Promise.all([
      markIntakeReadyToSend({ requestId, expectedRevision: first.revision }),
      saveClientIntakeDraft({
        requestId,
        answers: { answer: "edited" },
        expectedRevision: first.revision,
      }),
    ]);
    expect(changed.success).toBe(true);
    const stored = await db.clientFormSubmission.findUniqueOrThrow({
      where: { coachingRequestId: requestId },
    });
    expect(stored.answers).toEqual({ answer: "edited" });
    expect(stored.status).toBe("DRAFT");
  });
  it("a change after ready prevents sending any old revision or an unreviewed new revision", async () => {
    const requestId = await fixture();
    const first = await saveIntakeDraft({
      requestId,
      answers: { answer: "reviewed" },
      expectedRevision: intakeAnswerRevision(null),
    });
    if (!first.success) throw new Error("fixture failed");
    expect(
      (await markIntakeReadyToSend({ requestId, expectedRevision: first.revision })).success
    ).toBe(true);
    const changed = await saveClientIntakeDraft({
      requestId,
      answers: { answer: "edited" },
      expectedRevision: first.revision,
    });
    if (!changed.success) throw new Error("fixture update failed");
    vi.mocked(sendEmail).mockClear();
    expect(
      (await sendFormsForSignature({ requestId, expectedRevision: first.revision })).success
    ).toBe(false);
    expect(
      (await sendFormsForSignature({ requestId, expectedRevision: changed.revision })).success
    ).toBe(false);
    const request = await db.coachingRequest.findUniqueOrThrow({ where: { id: requestId } });
    expect(request.formsToken).toBeNull();
    expect(request.formsSentAt).toBeNull();
    expect(sendEmail).not.toHaveBeenCalled();
  });
  it("concurrent send and edit cannot send unreviewed answers; sent forms reject later edits", async () => {
    const requestId = await fixture();
    const first = await saveIntakeDraft({
      requestId,
      answers: { answer: "reviewed" },
      expectedRevision: intakeAnswerRevision(null),
    });
    if (!first.success) throw new Error("fixture failed");
    await markIntakeReadyToSend({ requestId, expectedRevision: first.revision });
    vi.mocked(sendEmail).mockClear();
    const [sent, edited] = await Promise.all([
      sendFormsForSignature({ requestId, expectedRevision: first.revision }),
      saveClientIntakeDraft({
        requestId,
        answers: { answer: "unreviewed" },
        expectedRevision: first.revision,
      }),
    ]);
    const stored = await db.clientFormSubmission.findUniqueOrThrow({
      where: { coachingRequestId: requestId },
    });
    if (sent.success) {
      expect(edited).toEqual({ success: false, code: "DRAFT_CLOSED" });
      expect(stored.status).toBe("SENT");
      expect(stored.answers).toEqual({ answer: "reviewed" });
      expect(sendEmail).toHaveBeenCalledTimes(1);
    } else {
      expect(edited.success).toBe(true);
      expect(stored.status).toBe("DRAFT");
      expect(stored.answers).toEqual({ answer: "unreviewed" });
      expect(sendEmail).not.toHaveBeenCalled();
    }
    // Deterministically complete a reviewed send, whichever branch won above.
    if (!sent.success) {
      const current = intakeAnswerRevision(stored.answers);
      await markIntakeReadyToSend({ requestId, expectedRevision: current });
      expect((await sendFormsForSignature({ requestId, expectedRevision: current })).success).toBe(
        true
      );
    }
    const latest = await db.clientFormSubmission.findUniqueOrThrow({
      where: { coachingRequestId: requestId },
    });
    for (const save of [saveIntakeDraft, saveClientIntakeDraft]) {
      await expect(
        save({
          requestId,
          answers: { answer: "too late" },
          expectedRevision: intakeAnswerRevision(latest.answers),
        })
      ).resolves.toEqual({ success: false, code: "DRAFT_CLOSED" });
    }
  });
  it("a foreign coach cannot save, mark ready or send with the exact content revision", async () => {
    const requestId = await fixture();
    const first = await saveIntakeDraft({
      requestId,
      answers: { answer: "owned" },
      expectedRevision: intakeAnswerRevision(null),
    });
    if (!first.success) throw new Error("fixture failed");
    const id = randomUUID();
    const stranger = await db.user.create({
      data: {
        clerkId: `mobile-coach-${id}`,
        email: `mobile-coach-${id}@example.test`,
        isCoach: true,
      },
    });
    users.push(stranger.id);
    await db.coachProfile.create({ data: { userId: stranger.id, slug: `mobile-coach-${id}` } });
    mocks.authUserId = stranger.clerkId;
    await expect(
      saveIntakeDraft({
        requestId,
        answers: { answer: "foreign" },
        expectedRevision: first.revision,
      })
    ).rejects.toThrow("Unauthorized");
    await expect(
      markIntakeReadyToSend({ requestId, expectedRevision: first.revision })
    ).rejects.toThrow("Unauthorized");
    await expect(
      sendFormsForSignature({ requestId, expectedRevision: first.revision })
    ).rejects.toThrow("Request not found");
    const stored = await db.clientFormSubmission.findUniqueOrThrow({
      where: { coachingRequestId: requestId },
    });
    expect(stored.answers).toEqual({ answer: "owned" });
    expect(stored.status).toBe("DRAFT");
  });
});
