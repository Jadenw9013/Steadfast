"use client";
import Link from "next/link";
import { createPortal } from "react-dom";
import { AiCheckInForm, AiSessionForm } from "./evidence-forms";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AiWorkspace } from "@/lib/queries/ai-coach";
import { PlanDisplay } from "./plan-display";
import { IntakeWizard } from "./intake-wizard";
import { button, primary, fieldClass } from "./controls";

import { createLatestRead, workspaceCanAdvance, postCoachJson } from "./async-state";
import { AiRunProgressTracker } from "./run-progress";
const RUN_KIND_LABELS: Record<string, string> = {
  INITIAL: "Initial plan",
  WEEKLY_REVIEW: "Weekly review",
  REPRESENTATION: "Presentation update",
};
const RUN_STATUS_LABELS: Record<string, string> = {
  QUEUED: "Waiting to start",
  RUNNING: "Preparing",
  RETRY_WAIT: "Waiting to retry",
  FAILED: "Did not finish",
  CANCELED: "Canceled",
  COMPLETED: "Finished",
};
const PROPOSAL_STATUS_LABELS: Record<string, string> = {
  READY: "Ready to review",
  STALE: "Needs a fresh review",
  PENDING_FINALIZATION: "Ready for safety checks",
  HOLD: "On hold",
  PAUSE_REFER: "Paused",
  FOCUSED_CLARIFICATION: "More information needed",
};
const DOMAIN_LABELS = { NUTRITION: "Nutrition", STRENGTH: "Strength training", CARDIO: "Cardio" };

export function AiCoachExperience({
  initial,
  path = [],
}: {
  initial: AiWorkspace;
  path?: string[];
}) {
  const [view, setView] = useState(initial);
  const screen = path[0] ?? "home";
  const navigationRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const navigation = navigationRef.current;
    const active = navigation?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!navigation || !active) return;
    const outer = navigation.getBoundingClientRect();
    const item = active.getBoundingClientRect();
    const offset =
      item.left < outer.left
        ? item.left - outer.left - 4
        : item.right > outer.right
          ? item.right - outer.right + 4
          : 0;
    navigation.scrollBy({ left: offset, behavior: "instant" });
  }, [screen]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [mode, setMode] = useState<"MACROS" | "MEALS">(
    (initial.confirmedIntake as { trackingPreference?: string } | null)?.trackingPreference ===
      "PORTIONS_ONLY" || initial.activePlan?.payload.meals
      ? "MEALS"
      : "MACROS"
  );
  const [consent, setConsent] = useState(false);
  const [pauseConfirmed, setPauseConfirmed] = useState(false);
  const [pendingAction, setPendingAction] = useState("");
  const keys = useRef(new Map<string, string>());
  const [connectionError, setConnectionError] = useState("");
  const [identityChanged, setIdentityChanged] = useState(false);
  const viewRef = useRef(initial);
  const busyRef = useRef(false);
  const actionTarget = useRef<HTMLElement | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    container: HTMLElement;
    text: string;
    error: boolean;
  } | null>(null);
  const feedbackHost = useRef<HTMLElement | null>(null);
  const reader = useRef<ReturnType<typeof createLatestRead<AiWorkspace>> | null>(null);
  useEffect(() => {
    reader.current = createLatestRead<AiWorkspace>({
      load: async (signal) => {
        const res = await fetch("/api/client/ai-coach/workspace", { cache: "no-store", signal });
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) setIdentityChanged(true);
          throw new Error("Could not refresh your coaching state. Please try again.");
        }
        const body = await res.json();
        return body.data as AiWorkspace;
      },
      apply: (next) => {
        if (viewRef.current.workspaceKey && next.workspaceKey !== viewRef.current.workspaceKey) {
          setIdentityChanged(true);
          throw new Error("Your account session changed. Reload this page before continuing.");
        }
        if (!workspaceCanAdvance(viewRef.current, next)) return;
        viewRef.current = next;
        setView(next);
        setConnectionError("");
      },
    });
    return () => reader.current?.invalidate();
  }, []);
  const refresh = useCallback(() => reader.current?.read() ?? Promise.resolve(), []);
  useEffect(() => {
    // Route snapshots cannot overtake a newer mutation; re-read through the
    // same ordered channel instead of copying incoming props over client state.
    reader.current?.invalidate();
    if (!busyRef.current)
      void refresh().catch(() =>
        setConnectionError("Unable to refresh your coaching status. Please try again.")
      );
    return () => reader.current?.invalidate();
  }, [initial, refresh]);
  const hasActiveRun = view.runs.some((run) =>
    ["QUEUED", "RUNNING", "RETRY_WAIT"].includes(run.status)
  );
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    let failures = 0;
    const poll = async () => {
      clearTimeout(timer);
      if (stopped || document.hidden || busyRef.current) return;
      try {
        await refresh();
        failures = 0;
      } catch {
        failures += 1;
        setConnectionError(
          "Connection interrupted. Your saved request continues. Reconnect to check its status."
        );
      }
      if (!stopped && hasActiveRun) timer = setTimeout(poll, Math.min(3000 * 2 ** failures, 30000));
    };
    const onVisibility = () => {
      if (document.hidden) {
        clearTimeout(timer);
        reader.current?.invalidate();
      } else void poll();
    };
    if (hasActiveRun) timer = setTimeout(poll, 3000);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", poll);
    return () => {
      stopped = true;
      clearTimeout(timer);
      reader.current?.invalidate();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", poll);
    };
  }, [hasActiveRun, refresh, busy]);
  useEffect(
    () => () => {
      feedbackHost.current?.remove();
    },
    []
  );
  async function post(url: string, input: Record<string, unknown>) {
    const fingerprint = JSON.stringify({ url, input });
    const requestKey = keys.current.get(fingerprint) ?? crypto.randomUUID();
    keys.current.set(fingerprint, requestKey);
    const result = await postCoachJson(url, { ...input, requestKey });
    keys.current.delete(fingerprint);
    return result;
  }
  async function act(work: () => Promise<unknown>, success: string) {
    if (busyRef.current || identityChanged) return;
    busyRef.current = true;
    reader.current?.invalidate();
    setBusy(true);
    setError("");
    setMessage("");
    const target = actionTarget.current;
    setPendingAction(target?.textContent?.trim() ?? "");
    feedbackHost.current?.remove();
    const container = target?.isConnected ? document.createElement("div") : null;
    if (container) {
      container.className = "mt-3 w-full basis-full text-sm";
      target!.parentElement?.appendChild(container);
      feedbackHost.current = container;
      setActionFeedback({ container, text: "Saving your request…", error: false });
    }
    try {
      await work();
      setMessage(success);
      if (container) setActionFeedback({ container, text: success, error: false });
    } catch (err) {
      const text =
        err instanceof Error ? err.message : "Connection interrupted. Your inputs are still here.";
      setError(text);
      if (container) setActionFeedback({ container, text, error: true });
    } finally {
      reader.current?.invalidate();
      try {
        await refresh();
      } catch {
        setConnectionError(
          "Your latest status could not be loaded. Refresh to check it; a confirmed save remains saved."
        );
      }
      busyRef.current = false;
      setBusy(false);
    }
  }
  const actionLabel = (label: string, pending: string) =>
    busy && pendingAction === label ? pending : label;
  const command = (input: Record<string, unknown>) =>
    post("/api/client/ai-coach/commands", {
      expectedProfileRevision: view.profileRevision,
      ...input,
    });
  if (identityChanged)
    return (
      <section role="alert" className="space-y-4 p-5">
        <h1 className="text-xl text-zinc-100">Your account session changed</h1>
        <p className="text-zinc-300">Reload to see the current account before continuing.</p>
        <a className={`${button} inline-flex`} href="/client">
          Reload account
        </a>
      </section>
    );
  const liveDisclosure = view.experience.mode === "LIVE" ? view.experience.disclosure : null;
  if (view.experience.mode === "LIVE" && !liveDisclosure) {
    return (
      <section
        role="alert"
        className="mx-auto max-w-xl space-y-4 rounded-2xl border border-amber-500/30 p-6"
      >
        <h1 className="text-2xl font-semibold text-zinc-100">AI coaching is unavailable</h1>
        <p className="text-zinc-300">
          The approved disclosure configuration is unavailable. No enrollment or coaching action can
          continue.
        </p>
        <Link className={`${button} inline-flex items-center`} href="/client">
          Return home
        </Link>
      </section>
    );
  }
  const proposal = view.proposals.find((p) => p.id === path[1]);
  const review = view.runs.find((r) => r.id === path[1]);
  const activeRun = view.runs.find((run) =>
    ["QUEUED", "RUNNING", "RETRY_WAIT"].includes(run.status)
  );
  const restriction = view.safetyRestriction;
  // Intake is confirmed but the client has not yet made the enrolment consent
  // decision (S-19 dead end 2). Unchanged condition, named so the heading and
  // the body agree about which state is on screen.
  const awaitingConsent =
    Boolean(view.confirmedIntake) && (view.origin !== "AI" || !view.consentedAt);
  const readyProposal = view.proposals.find((p) => p.status === "READY");
  return (
    <div
      className="mx-auto min-w-0 max-w-3xl space-y-6"
      aria-busy={busy}
      onClickCapture={(event) => {
        const target = (event.target as HTMLElement).closest("button");
        if (target) actionTarget.current = target;
      }}
    >
      {actionFeedback && <ActionFeedback feedback={actionFeedback} />}
      {connectionError && (
        <div role="status" className="rounded-xl border border-amber-500/30 p-4 text-amber-200">
          <p>{connectionError}</p>
          <button
            className={`${button} mt-3`}
            disabled={busy}
            onClick={() =>
              void refresh().catch(() =>
                setConnectionError("Still unable to connect. Please try again.")
              )
            }
          >
            Refresh status
          </button>
        </div>
      )}
      <header>
        <p className="text-sm font-medium text-blue-400">
          {liveDisclosure ? liveDisclosure.serviceLabel : "Steadfast AI Coach · Synthetic preview"}
        </p>
        <h1 className="mt-2 text-3xl font-semibold text-zinc-100">
          {{
            home: "Your coaching plan",
            plan: "Your current plan",
            start: "A clear next step",
            intake: "Build your starting point",
            progress: "Plan preparation",
            proposals: "Review your proposal",
            reviews: "Your weekly reviews",
            settings: "Coaching settings",
            "check-in": "Your weekly check-in",
            sessions: "Record your activity",
          }[screen] ?? "Your coaching plan"}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-zinc-400">
          {liveDisclosure
            ? liveDisclosure.summary
            : "This test experience uses synthetic policies and content. It is not a real health or exercise recommendation, and it is not monitored continuously."}
        </p>
      </header>
      <nav
        ref={navigationRef}
        aria-label="AI coaching"
        className="flex w-full min-w-0 gap-1.5 overflow-x-auto overscroll-x-contain px-1 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {[
          ["home", "Overview"],
          ["intake", "Intake"],
          ["progress", "Preparation"],
          ["sessions", "Record activity"],
          ["settings", "Settings"],
        ].map(([href, label]) => (
          <Link
            key={href}
            aria-current={screen === href ? "page" : undefined}
            className={`inline-flex min-h-12 shrink-0 items-center whitespace-nowrap rounded-xl border px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 active:bg-white/15 ${screen === href ? "border-blue-500/40 bg-blue-500/10 text-blue-200" : "border-transparent text-zinc-400 hover:bg-white/5 hover:text-zinc-100"}`}
            href={href === "home" ? "/client/ai-coach" : `/client/ai-coach/${href}`}
          >
            {label}
          </Link>
        ))}
      </nav>
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-300 space-y-2"
        >
          <p>{error}</p>
          {(error.includes("intake") || error.includes("consent")) && (
            <div className="pt-1">
              <Link
                href="/client/ai-coach/intake"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-200 underline underline-offset-2 hover:text-white"
              >
                Go to intake questionnaire →
              </Link>
            </div>
          )}
        </div>
      )}
      {message && (
        <p role="status" className="rounded-xl border border-emerald-500/30 p-4 text-emerald-300">
          {message}
        </p>
      )}
      {restriction && (
        <section className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5">
          <h2 className="font-semibold text-amber-200">A concern needs attention</h2>
          <p className="mt-2 text-zinc-300">
            {liveDisclosure
              ? "Current recommendations are unavailable. Follow the reviewed next step shown for this status."
              : `Current status: ${restriction.disposition.toLowerCase()}. Affected recommendations remain restricted until an authorized reviewer resolves the concern. This preview cannot provide emergency support.`}
          </p>
          {/* S-19 dead end 1: before this, nothing client-facing named the
              restricted domains, said the client cannot clear it, or said who
              can. The first sign of it was a SAFETY_RESTRICTED 409 on the next
              plan request. */}
          {restriction.restrictedDomains.length > 0 && (
            <p className="mt-3 text-zinc-300">
              Restricted right now:{" "}
              <span className="font-medium text-amber-100">
                {restriction.restrictedDomains.map((d) => DOMAIN_LABELS[d]).join(", ")}
              </span>
              .
            </p>
          )}
          <p className="mt-3 text-sm leading-relaxed text-zinc-400">
            This is recorded whenever new safety information arrives — including a change to your
            allergy answers after your intake was confirmed. It is not something you can clear
            yourself, and re-running your intake will not remove it. Only an authorized Steadfast
            reviewer can lift it, for each affected area.
          </p>
          {restriction.planRequestBlocked && (
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              While it is in place, a new plan cannot be prepared.
            </p>
          )}
        </section>
      )}
      {["start", "home", "progress"].includes(screen) && (activeRun ?? view.runs[0]) && (
        <AiRunProgressTracker
          run={(activeRun ?? view.runs[0])!}
          maxAttemptsPerRun={view.maxAttemptsPerRun}
        />
      )}
      {(screen === "start" || screen === "home") && (
        <>
          {readyProposal && !view.activePlan && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-5 shadow-lg shadow-emerald-500/5">
              <div>
                <h3 className="font-semibold text-emerald-200 flex items-center gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold">
                    ✓
                  </span>
                  Your Coaching Plan Proposal is Ready!
                </h3>
                <p className="mt-1 text-sm text-zinc-300">
                  Your personalized training schedule and measured meal portions are ready to
                  review.
                </p>
              </div>
              <Link href={`/client/ai-coach/proposals/${readyProposal.id}`} className={primary}>
                Review proposal →
              </Link>
            </div>
          )}
          <section className="sf-glass-card space-y-4 rounded-2xl border border-white/10 p-5">
            <h2 className="text-xl font-semibold text-zinc-100">
              {!view.confirmedIntake
                ? "Begin with your preferences"
                : awaitingConsent
                  ? "One step left: review and consent"
                  : "Your next step"}
            </h2>
            {!view.confirmedIntake ? (
              <Link
                className={`${primary} inline-flex items-center`}
                href="/client/ai-coach/intake"
              >
                Complete your intake
              </Link>
            ) : awaitingConsent ? (
              <>
                {/* S-19 dead end 2: the intake wizard's final button confirms
                    answers and lands here. Say that plainly, so the arrival is
                    a stated next step rather than "nothing happened". */}
                <p className="text-zinc-300">
                  Your answers are saved. Review the information below and consent — your plan is
                  prepared after that.
                </p>
                {liveDisclosure && (
                  <div className="space-y-3 rounded-xl border border-white/10 p-4 text-zinc-300">
                    <h3 className="font-semibold text-zinc-100">
                      {liveDisclosure.informationHeading}
                    </h3>
                    {liveDisclosure.disclosureParagraphs.map((paragraph) => (
                      <p key={paragraph}>{paragraph}</p>
                    ))}
                    <a
                      className="underline underline-offset-4"
                      href={liveDisclosure.privacyNoticeUrl}
                    >
                      {liveDisclosure.privacyNoticeLabel}
                    </a>
                  </div>
                )}
                <label className="flex min-h-12 items-start gap-3 text-zinc-300">
                  <input
                    type="checkbox"
                    className="mt-1 h-5 w-5"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                  />
                  {liveDisclosure
                    ? liveDisclosure.consentLabel
                    : "I consent to this synthetic AI coaching preview and understand it changes my current coaching provider."}
                </label>
                <button
                  className={primary}
                  disabled={busy || !consent}
                  onClick={() =>
                    act(
                      () =>
                        command({
                          operation: "ENROLL",
                          consent: true,
                          expectedContextRevision: view.contextRevision,
                          reviewTimezone:
                            view.reviewTimezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
                          ...(liveDisclosure
                            ? {
                                consentConfigurationId: liveDisclosure.configurationId,
                                consentConfigurationVersion: liveDisclosure.configurationVersion,
                                privacyNoticeVersion: liveDisclosure.privacyNoticeVersion,
                                consentTextDigest: liveDisclosure.consentTextDigest,
                              }
                            : {}),
                        }),
                      "Enrollment confirmed."
                    )
                  }
                >
                  {busy ? "Confirming…" : (liveDisclosure?.confirmLabel ?? "Confirm enrollment")}
                </button>
              </>
            ) : (
              <>
                <label className="block text-zinc-300">
                  Nutrition presentation
                  <select
                    className={fieldClass}
                    value={mode}
                    onChange={(e) => setMode(e.target.value as "MACROS" | "MEALS")}
                  >
                    <option value="MACROS">Macro targets</option>
                    <option value="MEALS">Meal portions</option>
                  </select>
                  <span className="mt-1.5 block text-xs text-zinc-400">
                    {mode === "MEALS"
                      ? "Meal portions shows the foods and measured amounts in an available meal plan."
                      : "Macro targets shows daily calorie, protein, carbohydrate, and fat totals. Specific meals are shown only when the plan includes them."}
                  </span>
                </label>
                {activeRun ? (
                  // S-26: RETRY_WAIT is not "in progress" — an attempt already
                  // failed. Distinct color, no spinner, distinct copy.
                  activeRun.status === "RETRY_WAIT" ? (
                    <div className="flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
                      <span className="inline-block h-4 w-4 shrink-0 rounded-full bg-amber-400" />
                      <span>
                        An attempt did not finish and will retry automatically. See the tracker
                        above for details.
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-3 text-sm text-blue-200">
                      <span className="inline-block h-2 w-2 rounded-full bg-blue-400 shrink-0" />
                      <span>
                        Your preparation request is saved. See the status above; you can leave and
                        return.
                      </span>
                    </div>
                  )
                ) : restriction?.planRequestBlocked ? (
                  // S-19 dead end 1: the server would refuse this request with
                  // SAFETY_RESTRICTED (409). Say so here instead of offering a
                  // button whose only outcome is that error.
                  <p
                    role="note"
                    className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm leading-relaxed text-amber-100"
                  >
                    A new plan cannot be prepared while the safety concern above is open. An
                    authorized Steadfast reviewer has to lift it first.
                  </p>
                ) : (
                  <button
                    className={primary}
                    disabled={busy}
                    onClick={() =>
                      act(
                        () =>
                          post("/api/client/ai-coach/runs", {
                            kind: view.activePlan ? "WEEKLY_REVIEW" : "INITIAL",
                            representation: mode,
                            expectedContextRevision: view.contextRevision,
                            expectedProfileRevision: view.profileRevision,
                          }),
                        "Preparation request saved. You may leave and return."
                      )
                    }
                  >
                    {busy
                      ? "Saving request…"
                      : view.activePlan
                        ? "Request this week’s review"
                        : "Prepare initial proposal"}
                  </button>
                )}
                {view.activePlan && !activeRun && !restriction?.planRequestBlocked && (
                  <button
                    className={button}
                    disabled={busy}
                    onClick={() =>
                      act(
                        () =>
                          post("/api/client/ai-coach/runs", {
                            kind: "REPRESENTATION",
                            representation: mode,
                            expectedContextRevision: view.contextRevision,
                            expectedProfileRevision: view.profileRevision,
                          }),
                        "Presentation request saved. Review the proposal when preparation finishes."
                      )
                    }
                  >
                    {actionLabel("Preview presentation change", "Saving request…")}
                  </button>
                )}
              </>
            )}
          </section>
        </>
      )}
      {screen === "check-in" && <AiCheckInForm onRefresh={refresh} />}
      {screen === "sessions" && <AiSessionForm view={view} onRefresh={refresh} />}
      {screen === "intake" && (
        <IntakeWizard view={view} busy={busy} act={act} command={command} post={post} />
      )}
      {screen === "plan" && !view.activePlan && (
        <p className="text-zinc-400">
          No current accepted plan is available. Return home to finish intake or check preparation.
        </p>
      )}
      {(screen === "home" || screen === "progress") && (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-zinc-100">Preparation and proposals</h2>
          {view.runs.length === 0 && (
            <p className="text-zinc-400">No preparation request has been saved yet.</p>
          )}
          {view.runs.slice(0, 3).map((run) => (
            <div key={run.id} className="rounded-xl border border-white/10 p-4">
              <p className="text-zinc-100">
                {RUN_KIND_LABELS[run.kind] ?? "Plan preparation"} ·{" "}
                {RUN_STATUS_LABELS[run.status] ?? "Status unavailable"}
              </p>
              {run.failureMessage && <p className="mt-2 text-zinc-400">{run.failureMessage}</p>}
              {run.status === "FAILED" && (
                <button
                  className={`${button} mt-3`}
                  disabled={busy}
                  onClick={() =>
                    act(
                      () => post(`/api/client/ai-coach/runs/${run.id}/retry`, {}),
                      "Retry saved with the original evidence and review window."
                    )
                  }
                >
                  {actionLabel("Retry preparation", "Saving retry…")}
                </button>
              )}
            </div>
          ))}
          {view.proposals.map((p) => (
            <Link
              key={p.id}
              className={`${button} flex items-center justify-between`}
              href={`/client/ai-coach/proposals/${p.id}`}
            >
              <span>Plan proposal</span>
              <span>{PROPOSAL_STATUS_LABELS[p.status] ?? "Status unavailable"}</span>
            </Link>
          ))}
        </section>
      )}
      {screen === "proposals" &&
        (proposal ? (
          <section className="space-y-4">
            {proposal.payload ? (
              <>
                <p className="text-zinc-300">
                  This is a proposed plan. Your current plan stays active until you accept.
                </p>
                {(() => {
                  // T-2006 — validated model prose when present, otherwise
                  // the run's deterministic decision sentence (the template
                  // fallback iOS already renders on this screen,
                  // AICoachViews.swift:158; web previously did not). Never
                  // render an empty paragraph.
                  const explanationText =
                    proposal.authorization?.explanation?.text ??
                    view.runs.find((run) => run.resultPlanVersionId === proposal.id)?.decision
                      ?.explanation ??
                    null;
                  if (!explanationText) return null;
                  return (
                    <div className="rounded-xl border border-white/10 p-4">
                      <p className="text-sm text-zinc-400">Automated explanation</p>
                      <p className="mt-1 text-zinc-100">{explanationText}</p>
                    </div>
                  );
                })()}
                {view.activePlan && (
                  <details className="rounded-xl border border-white/10 p-4">
                    <summary className="min-h-12 cursor-pointer">
                      Compare your current accepted plan
                    </summary>
                    <PlanDisplay
                      plan={view.activePlan.payload}
                      presentation={view.activePlan.presentation}
                      portionsOnly={
                        (view.confirmedIntake as { trackingPreference?: string } | null)
                          ?.trackingPreference === "PORTIONS_ONLY"
                      }
                    />
                  </details>
                )}
                <PlanDisplay
                  portionsOnly={
                    (view.confirmedIntake as { trackingPreference?: string } | null)
                      ?.trackingPreference === "PORTIONS_ONLY"
                  }
                  plan={proposal.payload}
                  presentation={proposal.presentation}
                />
                <div className="flex flex-wrap gap-3">
                  <button
                    className={primary}
                    disabled={busy}
                    onClick={() =>
                      act(
                        () =>
                          post(`/api/client/ai-coach/plans/${proposal.id}/accept`, {
                            expectedBaseVersionId: proposal.expectedBaseVersionId,
                            expectedContextRevision: proposal.expectedContextRevision,
                            expectedProfileRevision: proposal.expectedProfileRevision,
                            expectedObservationRevision: proposal.expectedObservationRevision,
                            expectedSafetyRevision: proposal.expectedSafetyRevision,
                          }),
                        "Plan accepted. Your current plan has been updated."
                      )
                    }
                  >
                    {actionLabel("Accept proposal", "Accepting…")}
                  </button>
                  <button
                    className={button}
                    disabled={busy}
                    onClick={() =>
                      act(
                        () => post(`/api/client/ai-coach/plans/${proposal.id}/decline`, {}),
                        "Proposal declined. Your current plan stays unchanged."
                      )
                    }
                  >
                    {actionLabel("Decline", "Declining…")}
                  </button>
                </div>
              </>
            ) : (
              <div className="space-y-4 rounded-xl border border-white/10 p-5 text-zinc-300">
                <p>
                  {proposal.status === "STALE"
                    ? "Your coaching state changed. Request a fresh proposal from Overview."
                    : proposal.status === "PENDING_FINALIZATION"
                      ? "Your proposal is ready for its final checks. Instructions appear only after these checks finish."
                      : proposal.status === "FOCUSED_CLARIFICATION"
                        ? (proposal.authorization?.clarification?.text ??
                          "A specific answer is still required. Your current plan remains unchanged.")
                        : proposal.status === "PAUSE_REFER"
                          ? "This proposal is paused. Your current plan remains unchanged."
                          : "This proposal is on hold. Your current plan remains unchanged."}
                </p>
                {proposal.nextAction && (
                  <div className="space-y-2">
                    <p>{proposal.nextAction.text}</p>
                    <p className="text-sm text-zinc-400">
                      {proposal.nextAction.nonMonitoringStatement}
                    </p>
                  </div>
                )}
                {proposal.status === "FOCUSED_CLARIFICATION" &&
                  proposal.authorization.reasonCodes.includes("GATE_REQUIRED_INPUT_MISSING") && (
                    <Link
                      className={`${button} inline-flex items-center`}
                      href="/client/ai-coach/intake"
                    >
                      Review intake answers
                    </Link>
                  )}
                {proposal.status !== "PENDING_FINALIZATION" && (
                  <Link
                    className={`${button} inline-flex items-center`}
                    href={proposal.status === "STALE" ? "/client/ai-coach" : "/client/profile"}
                  >
                    {proposal.status === "STALE" ? "Return to overview" : "Account and support"}
                  </Link>
                )}
                {proposal.status === "PENDING_FINALIZATION" && (
                  <button
                    className={primary}
                    disabled={busy}
                    onClick={() =>
                      act(
                        () => post(`/api/client/ai-coach/plans/${proposal.id}/finalize`, {}),
                        "Safety and policy checks completed."
                      )
                    }
                  >
                    {actionLabel("Run final safety checks", "Checking…")}
                  </button>
                )}
              </div>
            )}
          </section>
        ) : (
          <p className="text-zinc-400">
            This proposal is no longer pending. Return to Overview for your current plan.
          </p>
        ))}
      {screen === "reviews" && (
        <section className="space-y-4">
          {path[1] ? (
            review ? (
              <>
                <p className="text-zinc-100">{review.decision?.action ?? review.status}</p>
                <p className="text-zinc-300">{review.decision?.explanation}</p>
                {review.decision?.limitations.map((text) => (
                  <p key={text} className="text-sm text-zinc-400">
                    {text}
                  </p>
                ))}
                <p className="text-zinc-100">{review.decision?.nextAction}</p>
              </>
            ) : (
              <p className="text-zinc-400">Review not found.</p>
            )
          ) : view.runs.length ? (
            view.runs.map((run) => (
              <Link
                className={`${button} block`}
                key={run.id}
                href={`/client/ai-coach/reviews/${run.id}`}
              >
                {new Date(run.createdAt).toLocaleDateString("en-US", {
                  timeZone: view.reviewTimezone ?? "UTC",
                })}{" "}
                · {run.decision?.action ?? run.status}
              </Link>
            ))
          ) : (
            <p className="text-zinc-400">Your reviews will appear here after a saved run.</p>
          )}
        </section>
      )}
      {screen === "settings" && (
        <section className="space-y-4 rounded-2xl border border-white/10 p-5">
          <p className="text-zinc-300">
            Review timezone: {view.reviewTimezone ?? "Set at enrollment"}. Travel does not reset
            review windows.
          </p>
          <label className="flex min-h-12 items-center gap-3 text-zinc-300">
            <input
              type="checkbox"
              checked={pauseConfirmed}
              onChange={(e) => setPauseConfirmed(e.target.checked)}
            />
            I want to pause AI coaching and its current recommendations.
          </label>
          <button
            className={button}
            disabled={busy || !pauseConfirmed || view.origin !== "AI"}
            onClick={() =>
              act(
                () =>
                  command({
                    operation: "PAUSE",
                    confirmed: true,
                    expectedContextRevision: view.contextRevision,
                  }),
                "AI coaching paused. Your history has been retained."
              )
            }
          >
            {actionLabel("Confirm pause", "Pausing…")}
          </button>
          <a href="/api/client/ai-coach/export" className={`${button} block`}>
            Download my AI coaching data
          </a>
          <p className="text-sm text-zinc-400">
            The download includes your retained intake, observations, plans and review history. Keep
            it somewhere private.
          </p>
          <Link href="/client/profile" className={`${button} block`}>
            Account and privacy settings
          </Link>
        </section>
      )}
      {(screen === "home" || screen === "plan") && view.activePlan && (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-zinc-100">Current accepted plan</h2>
          <p className="text-sm text-zinc-400">
            Accepted{" "}
            {new Date(view.activePlan.acceptedAt).toLocaleDateString("en-US", {
              timeZone: view.reviewTimezone ?? "UTC",
            })}{" "}
            · Nutrition {view.permissions.nutrition}, strength {view.permissions.strength}, cardio{" "}
            {view.permissions.cardio}
          </p>
          <PlanDisplay
            portionsOnly={
              (view.confirmedIntake as { trackingPreference?: string } | null)
                ?.trackingPreference === "PORTIONS_ONLY"
            }
            plan={view.activePlan.payload}
            presentation={view.activePlan.presentation}
            substitutions={view.substitutions}
            busy={busy}
            onSubstitute={(substitution) =>
              act(
                () =>
                  post("/api/client/ai-coach/runs", {
                    kind: "REPRESENTATION",
                    representation: "MEALS",
                    substitution,
                    expectedContextRevision: view.contextRevision,
                    expectedProfileRevision: view.profileRevision,
                  }),
                "Substitution request saved. Your current meals stay unchanged until acceptance."
              )
            }
          />
        </section>
      )}
    </div>
  );
}

function ActionFeedback({
  feedback,
}: {
  feedback: { container: HTMLElement; text: string; error: boolean };
}) {
  return createPortal(
    <p
      role={feedback.error ? "alert" : "status"}
      className={feedback.error ? "text-red-300" : "text-blue-200"}
    >
      {feedback.text}
    </p>,
    feedback.container
  );
}
