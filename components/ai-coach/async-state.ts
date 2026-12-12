/** A single active read, invalidated before mutations and on unmount. Even a
 * transport that ignores abort cannot apply an obsolete response. */
export function createLatestRead<T>(options: {
  load: (signal: AbortSignal) => Promise<T>;
  apply: (value: T) => void;
  timeoutMs?: number;
}) {
  let generation = 0;
  let active: { controller: AbortController; promise: Promise<void> } | undefined;
  const invalidate = () => {
    generation += 1;
    active?.controller.abort();
    active = undefined;
  };
  const read = (): Promise<void> => {
    if (active) return active.promise;
    const revision = generation;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error("The connection timed out. Please try again."));
      }, options.timeoutMs ?? 15000);
    });
    const promise = Promise.race([options.load(controller.signal), timeout])
      .then((value) => {
        if (revision === generation && !controller.signal.aborted) options.apply(value);
      })
      .catch((error: unknown) => {
        if (revision === generation) throw error;
      })
      .finally(() => {
        clearTimeout(timer);
        if (revision === generation) active = undefined;
      });
    active = { controller, promise };
    return promise;
  };
  return { read, invalidate };
}

export type WorkspaceRevision = {
  workspaceKey?: string;
  contextRevision: number;
  profileRevision: number;
  observationRevision: number;
  safetyRevision: number;
};

export function workspaceCanAdvance(previous: WorkspaceRevision, next: WorkspaceRevision) {
  if (previous.workspaceKey && previous.workspaceKey !== next.workspaceKey) return false;
  return (
    ["contextRevision", "profileRevision", "observationRevision", "safetyRevision"] as const
  ).every((key) => Number.isFinite(next[key]) && next[key] >= previous[key]);
}

export function runAgeSeconds(createdAt: string, now: number): number | null {
  const timestamp = Date.parse(createdAt);
  return Number.isFinite(timestamp) ? Math.max(0, Math.floor((now - timestamp) / 1000)) : null;
}

export async function postCoachJson(url: string, input: Record<string, unknown>) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal: controller.signal,
    });
    const result = await response.json();
    if (!response.ok)
      throw new Error(
        typeof result.error?.message === "string"
          ? result.error.message
          : "This change was not confirmed. Please try again."
      );
    return result.data;
  } catch (error) {
    if (controller.signal.aborted || error instanceof TypeError || error instanceof SyntaxError)
      throw new Error(
        "No confirmation was received. Your entries remain here; check your saved status before retrying."
      );
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
