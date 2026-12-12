// Real AI Coach component, synthetic data only. Every HTTP boundary is owned
// by the Playwright test; this fixture never calls a backend or loads auth.
import React, { useState } from "react";
import { AiCoachExperience } from "../../components/ai-coach/experience";

export default function AiFixture() {
  const [fixture] = useState(() => {
    const params = new URLSearchParams(location.search);
    const screen = params.get("aiScreen") || "progress";
    const status = params.get("aiState") || "RETRY_WAIT";
    const age = Number(params.get("aiAge") || 30);
    const now = Date.now();
    const workspace = {
      schemaVersion: 1,
      workspaceKey: "synthetic-mobile-ai-account",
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
      consentedAt: new Date(now - 3600000).toISOString(),
      permissions: { nutrition: "ALLOW", strength: "ALLOW", cardio: "ALLOW" },
      safetyDisposition: "CLEAR",
      safetyRestriction: null,
      activePlan: null,
      proposals: [],
      maxAttemptsPerRun: 3,
      runs:
        screen === "intake"
          ? []
          : [
              {
                id: "synthetic-mobile-run",
                kind: "INITIAL",
                status,
                createdAt: params.get("aiCreatedAt") || new Date(now - age * 1000).toISOString(),
                resultPlanVersionId: null,
                decision: null,
                attempts: status === "RETRY_WAIT" ? 2 : 1,
                lastError: status === "RETRY_WAIT" ? "RUNTIME_ARTIFACTS_UNPUBLISHED" : null,
                nextAttemptAt: status === "RETRY_WAIT" ? new Date(now + 60000).toISOString() : null,
                failureMessage:
                  status === "FAILED" ? "Synthetic preparation could not finish." : null,
              },
            ],
    };
    // Test inspection only; this harness is not a product route.
    window.__mobileAiWorkspace = workspace;
    return { workspace, path: screen === "home" ? [] : [screen] };
  });
  return <AiCoachExperience initial={fixture.workspace} path={fixture.path} />;
}
