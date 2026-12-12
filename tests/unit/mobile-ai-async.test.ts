import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createLatestRead,
  workspaceCanAdvance,
  runAgeSeconds,
  postCoachJson,
} from "@/components/ai-coach/async-state";
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
describe("mobile AI request lifecycle", () => {
  it("single-flights overlapping reads", async () => {
    const result = deferred<string>();
    const load = vi.fn(() => result.promise);
    const apply = vi.fn();
    const reader = createLatestRead({ load, apply });
    const a = reader.read();
    const b = reader.read();
    expect(a).toBe(b);
    expect(load).toHaveBeenCalledTimes(1);
    result.resolve("latest");
    await a;
    expect(apply).toHaveBeenCalledWith("latest");
  });
  it("an old transport ignoring abort cannot restore instructions after a mutation", async () => {
    const old = deferred<string>();
    const fresh = deferred<string>();
    const apply = vi.fn();
    const reader = createLatestRead({
      load: vi.fn().mockReturnValueOnce(old.promise).mockReturnValueOnce(fresh.promise),
      apply,
    });
    const a = reader.read();
    reader.invalidate();
    const b = reader.read();
    fresh.resolve("paused");
    await b;
    old.resolve("old permitted plan");
    await a;
    expect(apply.mock.calls).toEqual([["paused"]]);
  });
  it("deadline releases the read lock and ignores a late timed-out reply", async () => {
    vi.useFakeTimers();
    const old = deferred<string>();
    const apply = vi.fn();
    const reader = createLatestRead({
      load: vi.fn().mockReturnValueOnce(old.promise).mockResolvedValueOnce("recovered"),
      apply,
      timeoutMs: 20,
    });
    const first = reader.read();
    const failure = expect(first).rejects.toThrow("timed out");
    await vi.advanceTimersByTimeAsync(21);
    await failure;
    await reader.read();
    old.resolve("stale");
    await Promise.resolve();
    expect(apply.mock.calls).toEqual([["recovered"]]);
  });
  it("rejects another account, missing identity and each regressing authority revision", () => {
    const previous = {
      workspaceKey: "account-a",
      contextRevision: 2,
      profileRevision: 3,
      safetyRevision: 4,
      observationRevision: 5,
    };
    expect(workspaceCanAdvance(previous, { ...previous, workspaceKey: "account-b" })).toBe(false);
    expect(workspaceCanAdvance(previous, { ...previous, workspaceKey: undefined })).toBe(false);
    for (const key of [
      "contextRevision",
      "profileRevision",
      "safetyRevision",
      "observationRevision",
    ] as const)
      expect(workspaceCanAdvance(previous, { ...previous, [key]: previous[key] - 1 })).toBe(false);
    expect(workspaceCanAdvance(previous, { ...previous, safetyRevision: 5 })).toBe(true);
  });
  it("uses persisted request age across remounts and tolerates unknown clock input", () => {
    expect(runAgeSeconds("2026-12-11T10:00:00Z", Date.parse("2026-12-11T10:10:00Z"))).toBe(600);
    expect(runAgeSeconds("unknown", Date.now())).toBeNull();
    expect(runAgeSeconds("2026-12-12T00:00:00Z", Date.parse("2026-12-11T00:00:00Z"))).toBe(0);
  });
  it("does not expose malformed proxy responses as a successful save", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ json: () => Promise.reject(new SyntaxError("raw proxy HTML")) })
    );
    await expect(postCoachJson("/api/test", {})).rejects.toThrow("No confirmation was received");
  });
});
