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
  const attention = retry || delayed || run.status === "FAILED";
  const finished = run.status === "COMPLETED";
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
      className={`space-y-3 rounded-2xl border bg-zinc-900/80 p-4 sm:p-5 ${attention ? "border-amber-400/20" : finished ? "border-emerald-400/20" : "border-blue-400/20"}`}
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${attention ? "bg-amber-400/10 text-amber-300" : finished ? "bg-emerald-400/10 text-emerald-300" : "bg-blue-400/10 text-blue-300"}`}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={working && !delayed ? "motion-safe:animate-pulse" : undefined}
          >
            {finished ? (
              <>
                <circle cx="12" cy="12" r="9" />
                <path d="m8 12 3 3 5-6" />
              </>
            ) : attention ? (
              <>
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5m0 4h.01" />
              </>
            ) : (
              <>
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
              </>
            )}
          </svg>
        </span>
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
