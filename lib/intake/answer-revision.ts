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
