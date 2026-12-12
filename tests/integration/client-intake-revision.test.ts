import { afterAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { requireLocalTestDb } from "../helpers/require-local-test-db";
const mocks = vi.hoisted(() => ({ user: { id: "", email: "" } }));
vi.mock("@/lib/auth/roles", () => ({ getCurrentDbUser: async () => mocks.user }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/email/sendEmail", () => ({ sendEmail: vi.fn() }));
import { db } from "@/lib/db";
import { saveClientIntakeDraft } from "@/app/actions/intake";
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
    mocks.user = { id: owner.id, email: owner.email! };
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
    mocks.user = { id: "unrelated", email: "unrelated@example.test" };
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
});
