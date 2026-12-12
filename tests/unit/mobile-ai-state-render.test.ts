import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AiCoachExperience } from "@/components/ai-coach/experience";
import { AiRunProgressTracker } from "@/components/ai-coach/run-progress";
import type { AiWorkspace } from "@/lib/queries/ai-coach";
const initial: AiWorkspace = {
  schemaVersion: 1,
  workspaceKey: "synthetic-account",
  intakeSchemaVersions: [1, 2],
  experience: { mode: "SYNTHETIC", disclosure: null },
  substitutions: [],
  origin: "AI",
  contextRevision: 1,
  profileRevision: 1,
  observationRevision: 0,
  safetyRevision: 0,
  confirmedIntake: null,
  safetyDisclosureCompleted: false,
  draft: null,
  reviewTimezone: "UTC",
  consentedAt: null,
  permissions: { nutrition: "ALLOW", strength: "ALLOW", cardio: "ALLOW" },
  safetyDisposition: "CLEAR",
  safetyRestriction: null,
  activePlan: null,
  proposals: [],
  maxAttemptsPerRun: 3,
  runs: [
    {
      id: "synthetic-run",
      kind: "INITIAL",
      status: "RETRY_WAIT",
      createdAt: "2026-12-11T00:00:00Z",
      resultPlanVersionId: null,
      decision: null,
      attempts: 2,
      lastError: "RUNTIME_ARTIFACTS_UNPUBLISHED",
      nextAttemptAt: "2026-12-11T00:01:00Z",
      failureMessage: null,
    },
  ],
};
describe("mobile AI state destinations", () => {
  it("renders the same truthful retry card on a direct Preparation link and Home", () => {
    for (const path of [[], ["progress"]]) {
      const html = renderToStaticMarkup(createElement(AiCoachExperience, { initial, path }));
      expect(html).toContain("Waiting to retry");
      expect(html).toContain("Attempts used: 2 of 3");
      expect(html).toContain("Eligible to retry after");
      expect(html).not.toContain("ready shortly");
      expect(html).not.toContain("animate-spin");
      expect(html).not.toContain("95%");
    }
  });
  it("marks the current subnavigation destination", () => {
    const html = renderToStaticMarkup(
      createElement(AiCoachExperience, { initial, path: ["progress"] })
    );
    expect(html).toMatch(/aria-current="page"[^>]*href="\/client\/ai-coach\/progress"/);
  });
  it("uses actual terminal enum COMPLETED and no working motion for terminal states", () => {
    const html = renderToStaticMarkup(
      createElement(AiRunProgressTracker, {
        run: { ...initial.runs[0], status: "COMPLETED" },
        maxAttemptsPerRun: 3,
      })
    );
    expect(html).toContain("Preparation finished");
    expect(html).not.toContain("animate-pulse");
  });
  it("a paused proposal shows only server-projected next-step text and a usable support route", () => {
    const html = renderToStaticMarkup(
      createElement(AiCoachExperience, {
        initial: {
          ...initial,
          proposals: [
            {
              id: "proposal",
              status: "PAUSE_REFER",
              payload: null,
              nextAction: {
                text: "SYNTHETIC REVIEWED NEXT STEP",
                nonMonitoringStatement: "SYNTHETIC NOT MONITORED",
              },
              authorization: {
                outcome: "PAUSE_REFER",
                reasonCodes: [],
                nextActionTemplateId: "not-client-copy",
                interpretation: null,
                explanation: null,
                clarification: null,
              },
              expectedBaseVersionId: null,
              expectedContextRevision: 1,
              expectedProfileRevision: 1,
              expectedObservationRevision: 0,
              expectedSafetyRevision: 0,
            },
          ],
        },
        path: ["proposals", "proposal"],
      })
    );
    expect(html).toContain("SYNTHETIC REVIEWED NEXT STEP");
    expect(html).toContain('href="/client/profile"');
    expect(html).not.toContain("not-client-copy");
    expect(html).not.toContain("Accept proposal");
  });
});
