"use client";

import { useEffect, useRef, useState } from "react";
import {
  saveIntakeDraft,
  markIntakeReadyToSend,
  sendFormsForSignature,
} from "@/app/actions/intake";
import { createDraftSaveQueue } from "@/lib/client/draft-save-queue";
import { useUnsavedWork } from "@/lib/hooks/use-unsaved-work";
import type { IntakeAnswersShape, IntakeFormSection } from "@/lib/intake-form-defaults";

const conflictMessage =
  "These answers changed in another session. Your edits are still here. Keep a copy of your changes, then reload and review the latest answers.";
type Snapshot = { answers: Record<string, string>; coachNotes: string };

/** One queue for fields, notes and finalization; never persists health answers in browser storage. */
export function useCoachIntakeDraft(options: {
  requestId: string;
  existingAnswers: Record<string, unknown> | null;
  prefillGoals: string | null;
  initialRevision: string;
  sections: IntakeFormSection[];
  prospectEmail: string | null;
}) {
  const [snapshot, setSnapshot] = useState<Snapshot>(() => {
    const answers: Record<string, string> = {};
    const existing = options.existingAnswers as IntakeAnswersShape | null;
    if (existing?.sections) {
      for (const section of existing.sections) {
        for (const answer of section.answers) answers[answer.questionId] = answer.value;
      }
    } else if (options.existingAnswers) {
      for (const [key, value] of Object.entries(options.existingAnswers)) {
        if (typeof value === "string" && !key.startsWith("_")) answers[key] = value;
      }
    }
    if (options.prefillGoals && !answers.q_goal) answers.q_goal = options.prefillGoals;
    return { answers, coachNotes: existing?._coachNotes ?? "" };
  });
  const snapshotRef = useRef(snapshot);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sendingRef = useRef(false);
  const [saveState, setSaveState] = useState<"idle" | "dirty" | "saving" | "saved" | "error">(
    "idle"
  );
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const [queue] = useState(() =>
    createDraftSaveQueue({
      initial: snapshot,
      revision: options.initialRevision,
      onState: setSaveState,
      save: async (current: Snapshot, expectedRevision: string) => {
        const shape: IntakeAnswersShape = {
          sections: options.sections.map((section) => ({
            sectionId: section.id,
            sectionTitle: section.title,
            answers: section.questions.map((question) => ({
              questionId: question.id,
              questionLabel: question.label,
              value: current.answers[question.id] ?? "",
            })),
          })),
          _coachNotes: current.coachNotes,
          _savedAt: Date.now(),
        };
        const result = await saveIntakeDraft({
          requestId: options.requestId,
          answers: shape as unknown as Record<string, unknown>,
          expectedRevision,
        });
        if (!result.success) {
          setError(
            result.code === "DRAFT_CLOSED"
              ? "This form has already been sent or signed. Reload to view its current status; your unsaved edits are still here."
              : conflictMessage
          );
          throw new Error("DRAFT_CONFLICT");
        }
        return result.revision;
      },
    })
  );

  useUnsavedWork(queue.dirty && !sentEmail);
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [options.requestId]);

  async function saveNow() {
    if (timerRef.current) clearTimeout(timerRef.current);
    try {
      await queue.flush();
      setError(null);
      return true;
    } catch {
      setError(
        (current) =>
          current ||
          "Your changes could not be saved. They are still here. Check your connection and retry."
      );
      return false;
    }
  }
  function update(next: Snapshot) {
    if (sendingRef.current) return;
    snapshotRef.current = next;
    setSnapshot(next);
    queue.update(next);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      void saveNow();
    }, 800);
  }
  async function sendForSignature() {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setError(null);
    if (timerRef.current) clearTimeout(timerRef.current);
    try {
      // Includes untouched prefilled goals and notes, and waits for any earlier
      // in-flight save before validating the last acknowledged revision.
      queue.update(snapshotRef.current);
      if (!(await saveNow())) return;
      const ready = await markIntakeReadyToSend({
        requestId: options.requestId,
        expectedRevision: queue.revision,
      });
      if (!ready.success) {
        setError(
          "missingFields" in ready && ready.missingFields
            ? `Missing required fields: ${ready.missingFields.join(", ")}`
            : conflictMessage
        );
        return;
      }
      const result = await sendFormsForSignature({
        requestId: options.requestId,
        expectedRevision: ready.revision,
      });
      if (!result.success) {
        setError(result.message || "The form could not be sent. Please try again.");
        return;
      }
      setSentEmail(result.email ?? options.prospectEmail ?? "the client");
    } catch {
      setError(
        (current) =>
          current ||
          "Sending could not be confirmed. Your answers are saved. Reload to check the form status before trying again."
      );
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }
  return {
    answers: snapshot.answers,
    coachNotes: snapshot.coachNotes,
    setAnswer: (id: string, value: string) =>
      update({ ...snapshotRef.current, answers: { ...snapshotRef.current.answers, [id]: value } }),
    setNotes: (coachNotes: string) => update({ ...snapshotRef.current, coachNotes }),
    saveState,
    error,
    sending,
    sentEmail,
    saveNow,
    sendForSignature,
  };
}
