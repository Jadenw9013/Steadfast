"use client";

import { useState, useEffect } from "react";
import { useCoachIntakeDraft } from "@/lib/hooks/use-coach-intake-draft";
import Link from "next/link";
import type { IntakeFormSection } from "@/lib/intake-form-defaults";

type Props = {
    requestId: string;
    prospectName: string;
    prospectEmail: string | null;
    prefillGoals: string | null;
    existingAnswers: Record<string, unknown> | null;
    initialRevision: string;
    submissionId: string | null;
    submissionStatus: string | null;
    sections: IntakeFormSection[];
};

export function IntakeSession({ requestId, prospectName, prospectEmail, prefillGoals, existingAnswers, initialRevision, submissionStatus, sections }: Props) {
    // Build steps from sections + review
    const steps = [...sections.map((s) => ({ key: s.id, label: s.title })), { key: "_review", label: "Review & Send" }];
    const [step, setStep] = useState(0);

    const { answers, coachNotes, setAnswer: set, setNotes, saveState: saveStatus, error, sending, sentEmail, saveNow, sendForSignature } = useCoachIntakeDraft({ requestId, existingAnswers, prefillGoals, initialRevision, sections, prospectEmail });
    const [confirmed, setConfirmed] = useState(false);
    const [fontSize, setFontSize] = useState<"normal" | "large">("normal");
    const fontKey = `intake-font-size-${requestId}`;

    // Restore font preference — one-time hydration from localStorage; must run in
    // an effect (not lazy useState) so SSR and client initial render match.
    useEffect(() => {
        try {
            const saved = localStorage.getItem(fontKey);
            // eslint-disable-next-line react-hooks/set-state-in-effect
            if (saved === "large") setFontSize("large");
        } catch { /* */ }
    }, [fontKey]);

    const goNext = () => setStep((s) => Math.min(s + 1, steps.length - 1));
    const goBack = () => setStep((s) => Math.max(s - 1, 0));
    const handleSendForSignature = () => { if (confirmed) void sendForSignature(); };

    const toggleFontSize = () => {
        const next = fontSize === "normal" ? "large" : "normal";
        setFontSize(next);
        try { localStorage.setItem(fontKey, next); } catch { /* */ }
    };

    // If already sent
    if (sentEmail || submissionStatus === "SENT" || submissionStatus === "SIGNED") {
        return (
            <div className="space-y-6 text-center py-16">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/10">
                    <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-emerald-400"><path d="M20 6 9 17l-5-5" /></svg>
                </div>
                <h1 className="text-2xl font-bold text-zinc-100">Forms Sent</h1>
                <p className="text-sm text-zinc-400 max-w-md mx-auto">
                    Forms sent to <strong className="text-zinc-200">{sentEmail ?? prospectEmail ?? "the client"}</strong>. They&apos;ll receive
                    an email with a link to review and sign.
                </p>
                <Link href={`/coach/leads/${requestId}`} className="inline-block rounded-xl bg-zinc-800 px-6 py-3 text-sm font-semibold text-zinc-200 hover:bg-zinc-700 transition-all">
                    ← Back to Lead Detail
                </Link>
            </div>
        );
    }

    const textSize = fontSize === "large" ? "text-lg" : "text-base";
    const inputCls = `w-full rounded-xl border border-zinc-700 bg-zinc-800/50 px-4 py-3 ${textSize} text-zinc-100 placeholder-zinc-600 focus:border-blue-500/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30 min-h-[48px]`;
    const labelCls = `mb-1.5 block text-sm font-medium text-zinc-400`;

    const currentSection = step < sections.length ? sections[step] : null;

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <Link href={`/coach/leads/${requestId}`} className="text-xs text-zinc-600 hover:text-zinc-400 transition-colors">← Back to lead</Link>
                    <h1 className="text-2xl font-bold text-zinc-100 mt-1">Intake Session</h1>
                    <p className="text-sm text-zinc-500">{prospectName}</p>
                </div>
                <div className="flex items-center gap-3">
                    <button onClick={toggleFontSize} className="rounded-lg border border-zinc-700 px-3 py-2 text-xs font-semibold text-zinc-400 hover:text-zinc-200 hover:border-zinc-500 transition-all min-h-[48px]" aria-label={`Switch to ${fontSize === "normal" ? "larger" : "normal"} text`}>
                        {fontSize === "normal" ? "A+" : "A"}
                    </button>
                    <span role="status" className={`text-xs font-medium ${saveStatus === "saving" ? "text-amber-400" : saveStatus === "saved" ? "text-emerald-400" : saveStatus === "error" ? "text-red-300" : saveStatus === "dirty" ? "text-amber-300" : "text-zinc-600"}`}>
                        {saveStatus === "saving" ? "Saving..." : saveStatus === "saved" ? "Saved" : saveStatus === "dirty" ? "Unsaved changes" : saveStatus === "error" ? "Not saved" : ""}
                    </span>
                </div>
            </div>

            {error && <div role="alert" className="rounded-xl border border-red-500/30 p-4 text-sm text-red-200"><p>{error}</p>{saveStatus === "error" && <button type="button" disabled={sending} className="mt-2 min-h-12 rounded-xl border px-4" onClick={() => { void saveNow(); }}>Retry save</button>}</div>}

            {/* Step indicator */}
            <div className="flex items-center gap-2 overflow-x-auto" role="navigation" aria-label="Intake form progress">
                {steps.map((s, i) => (
                    <div key={s.key} className="flex items-center gap-2 flex-1">
                        <button
                            disabled={sending}
                            onClick={() => setStep(i)}
                            aria-label={`Step ${i + 1} of ${steps.length}: ${s.label}`}
                            aria-current={i === step ? "step" : undefined}
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-all min-h-[48px] min-w-[48px] ${i < step ? "bg-emerald-500/20 text-emerald-400" : i === step ? "bg-blue-500 text-white" : "bg-zinc-800 text-zinc-600"}`}
                        >
                            {i < step ? "✓" : i + 1}
                        </button>
                        {i < steps.length - 1 && <div className={`h-px flex-1 ${i < step ? "bg-emerald-500/30" : "bg-zinc-800"}`} />}
                    </div>
                ))}
            </div>
            <p className="text-xs text-zinc-500 text-center">{steps[step].label}</p>

            {/* Dynamic sections */}
            <div className="sf-glass-card p-6 space-y-5 transition-opacity duration-200">
                {currentSection && (
                    <div className="space-y-4">
                        <h2 className="text-xl font-bold text-zinc-100">{currentSection.title}</h2>
                        {currentSection.description && (
                            <p className="text-sm text-zinc-500">{currentSection.description}</p>
                        )}
                        {currentSection.questions.map((q) => (
                            <div key={q.id}>
                                <label htmlFor={`q-${q.id}`} className={labelCls}>
                                    {q.label}{q.required ? " *" : ""}
                                </label>
                                {q.type === "long_text" ? (
                                    <textarea disabled={sending}
                                        id={`q-${q.id}`}
                                        rows={3}
                                        value={answers[q.id] ?? ""}
                                        onChange={(e) => set(q.id, e.target.value)}
                                        className={inputCls}
                                        placeholder={q.placeholder}
                                        required={q.required}
                                        style={{ fontSize: "max(1rem, 16px)" }}
                                    />
                                ) : (
                                    <input disabled={sending}
                                        id={`q-${q.id}`}
                                        type="text"
                                        value={answers[q.id] ?? ""}
                                        onChange={(e) => set(q.id, e.target.value)}
                                        className={inputCls}
                                        placeholder={q.placeholder}
                                        required={q.required}
                                        style={{ fontSize: "max(1rem, 16px)" }}
                                    />
                                )}
                                {q.helperText && (
                                    <p className="mt-1 text-xs text-zinc-600">{q.helperText}</p>
                                )}
                            </div>
                        ))}
                    </div>
                )}

                {/* Review & Send */}
                {step === steps.length - 1 && (
                    <div className="space-y-5">
                        <h2 className="text-xl font-bold text-zinc-100">Review & Send</h2>
                        <p className="text-sm text-zinc-500">Review the information below. Once sent, {prospectName} will receive an email to review and sign.</p>

                        {/* Summary card */}
                        <div className="rounded-xl border border-white/[0.06] bg-zinc-900/50 p-5 space-y-4 text-sm">
                            {sections.map((sec) => (
                                <div key={sec.id} className="space-y-2">
                                    <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-600">{sec.title}</h3>
                                    {sec.questions.map((q) => (
                                        <div key={q.id} className="flex justify-between text-zinc-400 gap-4">
                                            <span className="shrink-0">{q.label}</span>
                                            <span className="text-zinc-200 text-right">{answers[q.id] || "—"}</span>
                                        </div>
                                    ))}
                                    <hr className="border-zinc-800" />
                                </div>
                            ))}
                        </div>

                        {/* Coach notes */}
                        <div>
                            <label htmlFor="coachNotes" className={labelCls}>Coach Notes (private — not shown to client)</label>
                            <textarea disabled={sending} id="coachNotes" rows={3} value={coachNotes} onChange={(e) => setNotes(e.target.value)} className={inputCls} placeholder="Internal notes about this client..." />
                        </div>

                        {/* Confirmation */}
                        <label className="flex items-start gap-3 cursor-pointer group">
                            <input disabled={sending} type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5 h-5 w-5 rounded border-zinc-600 bg-zinc-800 text-blue-500 focus:ring-blue-500" />
                            <span className="text-sm text-zinc-400 group-hover:text-zinc-300">I confirm this information is correct and ready to send for signature.</span>
                        </label>


                        {!prospectEmail && (
                            <p className="rounded-xl border border-amber-500/20 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-300">
                                No email on file for this prospect. Add their email on the lead detail page before sending.
                            </p>
                        )}
                    </div>
                )}
            </div>

            {/* Navigation */}
            <div className="flex items-center justify-between">
                <button
                    onClick={goBack}
                    disabled={step === 0 || sending}
                    className="rounded-xl border border-zinc-700 px-6 py-3 text-sm font-semibold text-zinc-400 transition-all hover:border-zinc-500 hover:text-zinc-200 disabled:opacity-30 disabled:cursor-not-allowed min-h-[48px]"
                >
                    ← Back
                </button>

                {step < steps.length - 1 ? (
                    <button disabled={sending} onClick={goNext} className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition-all hover:bg-blue-500 min-h-[48px]">
                        Next →
                    </button>
                ) : (
                    <button
                        disabled={!confirmed || !prospectEmail || sending}
                        onClick={handleSendForSignature}
                        className="rounded-xl bg-blue-600 px-8 py-3 text-sm font-semibold text-white transition-all hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed min-h-[48px]"
                    >
                        {sending ? "Sending…" : "Send for Signature"}
                    </button>
                )}
            </div>
        </div>
    );
}
