import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  user: vi.fn(),
  request: vi.fn(),
  current: vi.fn(),
  upsert: vi.fn(),
  lock: vi.fn(),
  transaction: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ db: { $transaction: mocks.transaction } }));
vi.mock("@/lib/auth/roles", () => ({ getCurrentDbUser: mocks.user }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/email/sendEmail", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/intake/token-submission", () => ({ submitTokenIntake: vi.fn() }));
vi.mock("@/lib/storage/cleanup-outbox", () => ({ enqueueStorageCleanup: vi.fn() }));
vi.mock("@/lib/observability/report", () => ({ reportServerError: vi.fn() }));
import {
  saveClientIntakeDraft,
  saveIntakeDraft,
  markIntakeReadyToSend,
  sendFormsForSignature,
} from "@/app/actions/intake";
import {
  intakeAnswerRevision,
  clientVisibleIntakeAnswers,
  mergeClientIntakeAnswers,
} from "@/lib/intake/answer-revision";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.user.mockResolvedValue({ id: "owner", email: "owner@example.test" });
  mocks.request.mockResolvedValue({
    id: "request",
    prospectId: "owner",
    prospectEmail: "owner@example.test",
  });
  mocks.transaction.mockImplementation(async (fn) =>
    fn({
      $queryRaw: mocks.lock,
      coachingRequest: { findUnique: mocks.request },
      clientFormSubmission: { findUnique: mocks.current, upsert: mocks.upsert },
    })
  );
});
describe("intake server optimistic concurrency", () => {
  it("rejects a stale snapshot before any overwrite", async () => {
    mocks.current.mockResolvedValue({ answers: { note: "newer" } });
    const result = await saveClientIntakeDraft({
      requestId: "request",
      answers: { note: "older" },
      expectedRevision: intakeAnswerRevision({ note: "original" }),
    });
    expect(result).toEqual({ success: false, code: "STALE_DRAFT" });
    expect(mocks.upsert).not.toHaveBeenCalled();
    expect(mocks.lock).toHaveBeenCalledTimes(2);
  });
  it("accepts the current content revision then rejects an older writer", async () => {
    let stored = { note: "initial" };
    mocks.current.mockImplementation(async () => ({ answers: stored }));
    mocks.upsert.mockImplementation(async (args) => {
      stored = args.update.answers;
      return { id: "submission", answers: stored };
    });
    const originalRevision = intakeAnswerRevision(stored);
    const first = await saveClientIntakeDraft({
      requestId: "request",
      answers: { note: "latest" },
      expectedRevision: originalRevision,
    });
    expect(first).toMatchObject({
      success: true,
      revision: intakeAnswerRevision({ note: "latest" }),
    });
    await expect(
      saveClientIntakeDraft({
        requestId: "request",
        answers: { note: "stale" },
        expectedRevision: originalRevision,
      })
    ).resolves.toMatchObject({ success: false });
    expect(stored.note).toBe("latest");
  });
  it("requires ownership even with a correct digest", async () => {
    mocks.request.mockResolvedValue({
      id: "request",
      prospectId: "other",
      prospectEmail: "other@example.test",
    });
    await expect(
      saveClientIntakeDraft({
        requestId: "request",
        answers: {},
        expectedRevision: intakeAnswerRevision(null),
      })
    ).rejects.toThrow("Unauthorized");
    expect(mocks.upsert).not.toHaveBeenCalled();
    expect(mocks.current).not.toHaveBeenCalled();
  });
  it("does not equate missing emails to ownership", async () => {
    mocks.user.mockResolvedValue({ id: "owner", email: null });
    mocks.request.mockResolvedValue({ id: "request", prospectId: "other", prospectEmail: null });
    await expect(
      saveClientIntakeDraft({
        requestId: "request",
        answers: {},
        expectedRevision: intakeAnswerRevision(null),
      })
    ).rejects.toThrow("Unauthorized");
  });
  it("rejects an omitted revision before any database access", async () => {
    const legacy = { requestId: "request", answers: {} } as Parameters<
      typeof saveClientIntakeDraft
    >[0];
    await expect(saveClientIntakeDraft(legacy)).rejects.toThrow("Please check your answers.");
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
  it("allows first creation against the missing-row revision", async () => {
    mocks.current.mockResolvedValue(null);
    mocks.upsert.mockResolvedValue({ id: "new", answers: { note: "first" } });
    await expect(
      saveClientIntakeDraft({
        requestId: "request",
        answers: { note: "first" },
        expectedRevision: intakeAnswerRevision(null),
      })
    ).resolves.toMatchObject({ success: true });
  });
  it("requires a revision for every shared draft lifecycle action", async () => {
    for (const action of [saveIntakeDraft, markIntakeReadyToSend, sendFormsForSignature]) {
      await expect(action({ requestId: "request", answers: {} } as never)).rejects.toThrow(
        "Please check your answers."
      );
    }
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
  it("client props exclude private notes and client writes cannot replace or remove them", () => {
    const stored = { sections: [], _coachNotes: "private coaching note", _savedAt: 1 };
    const visible = clientVisibleIntakeAnswers(stored);
    expect(visible).toEqual({ sections: [], _savedAt: 1 });
    expect(stored._coachNotes).toBe("private coaching note");
    expect(mergeClientIntakeAnswers(stored, { sections: [], _coachNotes: "forged" })).toEqual({
      sections: [],
      _coachNotes: "private coaching note",
    });
    expect(mergeClientIntakeAnswers(null, { sections: [], _coachNotes: "forged" })).toEqual({
      sections: [],
    });
  });
});
