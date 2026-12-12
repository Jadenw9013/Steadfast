import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PlanDisplay } from "@/components/ai-coach/plan-display";
import { planIngredientTotals } from "@/lib/ai-coach/plan-presentation";
import type { PlanPayload } from "@/lib/ai-coach/plan-contract";
import type { ReviewedArtifactSet } from "@/lib/ai-coach/artifacts/repository";
vi.mock("@/lib/ai-coach/artifacts/repository", () => ({
  getReviewedFoodItem: () => ({ name: "Approved food name" }),
  getReviewedExerciseItem: () => ({ name: "Approved exercise name" }),
  getReviewedPolicyBundleContent: () => ({ escalationTemplateIds: ["fixture-next"] }),
}));
import {
  projectPlanPresentation,
  projectReviewedNextAction,
} from "@/lib/ai-coach/workspace-presentation";
const plan = {
  schemaVersion: 1,
  contentKind: "REVIEWED_LIVE_V1",
  policyVersion: "policy-v1",
  catalogVersions: { food: "food-v1", exercise: "exercise-v1" },
  nutrition: {
    prescriptionId: "rx",
    method: "REVIEWED_PRESCRIPTION_V1",
    targets: { energyKcal: 2000, proteinG: 100, carbsG: 250, fatG: 60 },
    tolerancePercent: 5,
    assumptions: [],
  },
  meals: {
    days: [
      {
        day: 1,
        meals: [
          {
            id: "meal",
            name: "Lunch",
            preparation: "Approved preparation",
            ingredients: [
              { foodId: "opaque-internal-id", catalogVersion: "food-v1", grams: 100, state: "RAW" },
              {
                foodId: "opaque-internal-id",
                catalogVersion: "food-v1",
                grams: 60,
                state: "COOKED",
              },
              { foodId: "opaque-internal-id", catalogVersion: "food-v1", grams: 50, state: "RAW" },
            ],
          },
        ],
      },
    ],
  },
  strength: [],
  cardio: [],
} as unknown as PlanPayload;
const names = {
  foods: { "food-v1:opaque-internal-id": "Approved food name" },
  exercises: {},
  synthetic: false,
};
const kinds = {
  policy: "POLICY_BUNDLE",
  foodCatalog: "FOOD_CATALOG",
  exerciseCatalog: "EXERCISE_CATALOG",
  evidenceRegistry: "EVIDENCE_REGISTRY",
  escalationTemplates: "ESCALATION_TEMPLATES",
};
const artifacts = Object.fromEntries(
  Object.entries(kinds).map(([key, kind]) => [
    key,
    {
      id: key,
      kind,
      artifactKey: key === "policy" ? "policy-v1" : key === "foodCatalog" ? "food-v1" : key,
      version: 1,
      contentDigest: "a".repeat(64),
      synthetic: true,
      content: {},
    },
  ])
) as unknown as ReviewedArtifactSet;
artifacts.escalationTemplates.content = {
  artifactKey: "escalationTemplates",
  version: 1,
  templates: [
    {
      id: "fixture-next",
      version: 1,
      locale: "en-US",
      geographies: ["SYNTHETIC"],
      pausedDomains: ["NUTRITION"],
      reasonCodes: ["GATE_SAFETY"],
      nextStepText: "Synthetic approved-template test text.",
      nonMonitoringStatement: "Synthetic non-monitoring test text.",
    },
  ],
};
const refs = Object.values(artifacts).map((a) => ({
  id: a.id,
  kind: a.kind,
  artifactKey: a.artifactKey,
  version: a.version,
  digest: a.contentDigest,
}));
describe("mobile AI authorized presentation", () => {
  it("separates preparation states and sums only compatible quantities", () => {
    expect(
      planIngredientTotals(plan, names)
        .map((i) => [i.state, i.quantity])
        .sort()
    ).toEqual([
      ["cooked", "60"],
      ["raw", "150"],
    ]);
  });
  it("never renders opaque food IDs, and distinguishes live content from synthetic", () => {
    const html = renderToStaticMarkup(createElement(PlanDisplay, { plan, presentation: names }));
    expect(html).toContain("Approved food name");
    expect(html).not.toContain("opaque-internal-id");
    expect(html).not.toContain("Fixture tolerance");
    const unknown = renderToStaticMarkup(createElement(PlanDisplay, { plan }));
    expect(unknown).toContain("Ingredient details unavailable");
    expect(unknown).not.toContain("opaque-internal-id");
    expect(unknown).not.toContain("Approved preparation");
  });
  it("does not replace a missing or different catalog with browser fixture facts", () => {
    expect(projectPlanPresentation(plan, null)).toBeNull();
    expect(
      projectPlanPresentation({ ...plan, policyVersion: "other-policy" }, artifacts)
    ).toBeNull();
    expect(projectPlanPresentation(plan, artifacts)?.foods["food-v1:opaque-internal-id"]).toBe(
      "Approved food name"
    );
    expect(
      projectPlanPresentation(
        {
          ...plan,
          meals: {
            days: [
              {
                ...plan.meals!.days[0],
                meals: [
                  {
                    ...plan.meals!.days[0].meals[0],
                    ingredients: [
                      { ...plan.meals!.days[0].meals[0].ingredients[0], catalogVersion: "other" },
                    ],
                  },
                ],
              },
            ],
          },
        },
        artifacts
      )
    ).toBeNull();
  });
  it("only exposes exact bound reviewed template text for its declared reason", () => {
    expect(projectReviewedNextAction(artifacts, "fixture-next", refs, ["GATE_SAFETY"])?.text).toBe(
      "Synthetic approved-template test text."
    );
    expect(
      projectReviewedNextAction(artifacts, "fixture-next", refs, ["UNRELATED_REASON"])
    ).toBeNull();
    expect(
      projectReviewedNextAction(artifacts, "unapproved-template", refs, ["GATE_SAFETY"])
    ).toBeNull();
    expect(
      projectReviewedNextAction(
        artifacts,
        "fixture-next",
        refs.map((r) => ({ ...r, digest: "b".repeat(64) })),
        ["GATE_SAFETY"]
      )
    ).toBeNull();
    expect(projectReviewedNextAction(null, "fixture-next", refs, ["GATE_SAFETY"])).toBeNull();
  });
});
