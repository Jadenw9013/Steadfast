"use client";
import { useEffect, useState } from "react";
import { runAgeSeconds } from "./async-state";

export type RunProgress = {
  id: string;
  kind: string;
  status: string;
  createdAt: string;
  attempts?: number;
  lastError?: string | null;
  nextAttemptAt?: string | null;
};
const failureCopy: Record<string, string> = {
  RUNTIME_ARTIFACTS_UNPUBLISHED: "AI coaching is not fully set up in this environment yet.",
  RATE_LIMITED: "Too many preparation requests were made in a short time.",
  VALIDATION_ERROR: "The plan did not pass an automated safety check.",
  LIVE_COMPOSITION_UNAVAILABLE: "Live plan preparation is not available yet.",
  REVISION_CONFLICT: "Your coaching details changed during preparation.",
  TEMPORARILY_UNAVAILABLE: "Plan preparation is temporarily unavailable.",
};
export function AiRunProgressTracker({
  run,
  maxAttemptsPerRun,
}: {
  run: RunProgress;
  maxAttemptsPerRun: number;
}) {
  const [now, setNow] = useState<number | null>(null);
  const working = run.status === "QUEUED" || run.status === "RUNNING";
  useEffect(() => {
    if (!working) return;
    const initialTick = setTimeout(() => setNow(Date.now()), 0);
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearTimeout(initialTick);
      clearInterval(timer);
    };
  }, [run.id, working]);
  const age = now === null ? null : runAgeSeconds(run.createdAt, now);
  const delayed = working && age !== null && age >= 120;
  const retry = run.status === "RETRY_WAIT";
  const title = retry
    ? "Waiting to retry"
    : delayed
      ? "Taking longer than expected"
      : run.status === "QUEUED"
        ? "Your request is saved"
        : run.status === "RUNNING"
          ? "Preparing your plan"
          : run.status === "FAILED"
            ? "Preparation did not finish"
            : run.status === "CANCELED"
              ? "Preparation canceled"
              : run.status === "COMPLETED"
                ? "Preparation finished"
                : "Preparation status";
  return (
    <section
      aria-label="Plan preparation status"
      className="space-y-3 rounded-2xl border border-white/10 bg-zinc-900/70 p-4 sm:p-5"
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className={`h-2.5 w-2.5 shrink-0 rounded-full ${retry || delayed || run.status === "FAILED" ? "bg-amber-400" : "bg-blue-400"} ${working && !delayed ? "motion-safe:animate-pulse" : ""}`}
        />
        <h2 role="status" className="font-semibold text-zinc-100">
          {title}
        </h2>
      </div>
      <p className="text-sm leading-relaxed text-zinc-300">
        {retry
          ? `${failureCopy[run.lastError ?? ""] ?? "The last attempt could not finish."} A retry will be attempted automatically.`
          : delayed
            ? "Your request is saved. You can leave this page and check back later; a completion time is not available."
            : run.status === "QUEUED"
              ? "Waiting for preparation to start. You can leave and return to this page."
              : run.status === "RUNNING"
                ? "We are preparing your request. Your current plan stays unchanged until you accept a proposal."
                : run.status === "FAILED"
                  ? `${failureCopy[run.lastError ?? ""] ?? "Preparation could not finish."} Your current plan has not been replaced.`
                  : run.status === "CANCELED"
                    ? "This request is no longer being prepared. Your current plan has not been replaced."
                    : run.status === "COMPLETED"
                      ? "Review the result below for your next step. Your current plan stays unchanged until acceptance."
                      : "Check your preparation history below for the latest result."}
      </p>
      {working && age !== null && (
        <p className="text-xs tabular-nums text-zinc-400">
          Requested {age < 60 ? `${age} seconds` : `${Math.floor(age / 60)} minutes`} ago
        </p>
      )}
      {retry && (
        <p className="text-sm text-amber-200">
          Attempts used: {Math.min(run.attempts ?? 1, maxAttemptsPerRun)} of {maxAttemptsPerRun}.
        </p>
      )}
      {retry && run.nextAttemptAt && (
        <p className="text-sm text-zinc-400">
          Eligible to retry after{" "}
          <time dateTime={run.nextAttemptAt}>
            {new Date(run.nextAttemptAt).toLocaleString([], {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            })}
          </time>
          . This is not a promised start time.
        </p>
      )}
    </section>
  );
}
