import { describe, expect, it, vi } from "vitest";
import { createDraftSaveQueue } from "@/lib/client/draft-save-queue";
import { acknowledgeMessage, reconcileMessages } from "@/lib/client/message-state";
import { intakeAnswerRevision } from "@/lib/intake/answer-revision";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
}

describe("current snapshot persistence", () => {
  it("saves the final single edit rather than its previous render snapshot", async () => {
    const save = vi.fn(async () => "r1");
    const queue = createDraftSaveQueue({
      initial: { name: "" },
      revision: "r0",
      save,
      onState: vi.fn(),
    });
    queue.update({ name: "A" });
    await queue.flush();
    expect(save).toHaveBeenCalledWith({ name: "A" }, "r0");
    expect(queue.dirty).toBe(false);
  });
  it("serializes writes made during a request and never announces an old revision as saved", async () => {
    const first = deferred<string>();
    const states: string[] = [];
    const save = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValueOnce("r2");
    const queue = createDraftSaveQueue({
      initial: "",
      revision: "r0",
      save,
      onState: (s) => states.push(s),
    });
    queue.update("A");
    const flight = queue.flush();
    await Promise.resolve();
    queue.update("AB");
    expect(queue.flush()).toBe(flight);
    expect(save).toHaveBeenCalledTimes(1);
    first.resolve("r1");
    await flight;
    expect(save.mock.calls).toEqual([
      ["A", "r0"],
      ["AB", "r1"],
    ]);
    expect(states.filter((s) => s === "saved")).toHaveLength(1);
    expect(queue.dirty).toBe(false);
  });
  it("keeps newer edits on rejection and retries the latest snapshot with the last acknowledged revision", async () => {
    const first = deferred<string>();
    const save = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValueOnce("r1");
    const queue = createDraftSaveQueue({ initial: "", revision: "r0", save, onState: vi.fn() });
    queue.update("A");
    const flight = queue.flush();
    await Promise.resolve();
    queue.update("AB");
    first.reject(new Error("offline"));
    await expect(flight).rejects.toThrow("offline");
    expect(queue.dirty).toBe(true);
    await queue.flush();
    expect(save).toHaveBeenLastCalledWith("AB", "r0");
    expect(queue.dirty).toBe(false);
  });
  it("can save after an idle flush and after a synchronous exception", async () => {
    const save = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new Error("offline");
      })
      .mockResolvedValue("r1");
    const queue = createDraftSaveQueue({ initial: "", revision: "r0", save, onState: vi.fn() });
    await queue.flush();
    queue.update("A");
    await expect(queue.flush()).rejects.toThrow();
    await queue.flush();
    expect(queue.dirty).toBe(false);
  });
  it("digest ignores key order but binds values and missing-row state", () => {
    expect(intakeAnswerRevision({ b: 2, a: 1 })).toBe(intakeAnswerRevision({ a: 1, b: 2 }));
    expect(intakeAnswerRevision({ a: 1 })).not.toBe(intakeAnswerRevision({ a: 2 }));
    expect(intakeAnswerRevision(null)).not.toBe(intakeAnswerRevision({}));
  });
});

describe("message acknowledgment and polling races", () => {
  it("replaces local id then merges repeated polls into one message", () => {
    const acked = acknowledgeMessage<{ id: string; delivery?: "sending" | "sent" | "failed" }>(
      [{ id: "optimistic-1", delivery: "sending" as const }],
      "optimistic-1",
      "server-1"
    );
    const once = reconcileMessages([{ id: "server-1" }], acked, new Set());
    expect(reconcileMessages([{ id: "server-1" }], once, new Set())).toEqual([{ id: "server-1" }]);
  });
  it("deduplicates when the poll wins the acknowledgment race", () => {
    const incoming = reconcileMessages(
      [{ id: "server-1" }],
      [{ id: "optimistic-1", delivery: "sending" as const }],
      new Set()
    );
    expect(acknowledgeMessage(incoming, "optimistic-1", "server-1")).toEqual([{ id: "server-1" }]);
  });
  it("retains failed drafts but never resurrects acknowledged deletions", () => {
    expect(
      reconcileMessages(
        [{ id: "removed" }],
        [{ id: "draft", delivery: "failed" as const }],
        new Set(["removed"])
      )
    ).toEqual([{ id: "draft", delivery: "failed" }]);
  });
});
