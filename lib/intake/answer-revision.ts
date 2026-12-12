import { createHash } from "node:crypto";

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.entries(value)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`)
    .join(",")}}`;
}

/** Content token, not authorization. Never expose answers in errors or logs. */
export function intakeAnswerRevision(answers: unknown): string {
  return createHash("sha256")
    .update(canonical(answers ?? null))
    .digest("hex");
}

/** Private notes must never be serialized into a client component's props. */
export function clientVisibleIntakeAnswers(answers: Record<string, unknown> | null | undefined) {
  if (!answers) return null;
  const visible = { ...answers };
  delete visible._coachNotes;
  return visible;
}

/** The client can update their answers, but coach notes remain server-owned. */
export function mergeClientIntakeAnswers(current: unknown, submitted: Record<string, unknown>) {
  const next = clientVisibleIntakeAnswers(submitted)!;
  if (
    current &&
    typeof current === "object" &&
    !Array.isArray(current) &&
    Object.hasOwn(current, "_coachNotes")
  ) {
    next._coachNotes = (current as Record<string, unknown>)._coachNotes;
  }
  return next;
}
