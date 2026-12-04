import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: { $transaction: vi.fn() } }));
import { db } from "@/lib/db";
vi.mock("@/lib/queries/client-provider", () => ({
  getClientProvider: vi.fn(),
  rendersAiWorkspace: (p: { origin: string }) => p.origin === "AI",
}));
vi.mock("@/lib/coach-client/plan-visibility", () => ({ getPlanVisibility: vi.fn() }));
vi.mock("@/lib/queries/meal-plans", () => ({ getCurrentPublishedMealPlan: vi.fn() }));
vi.mock("@/lib/queries/ai-coach", () => ({ getAiWorkspace: vi.fn() }));
vi.mock("@/lib/ai-coach/access", () => ({
  AiCoachError: class extends Error {},
  lockAiClient: vi.fn(),
}));
vi.mock("@/lib/ai-coach/runtime-binding", () => ({ resolveAiCoachRuntimeBinding: vi.fn() }));
vi.mock("@/lib/ai-coach/artifacts/repository", () => ({
  ArtifactLoadError: class extends Error {},
  resolveArtifactSetForClient: vi.fn(),
  getReviewedFoodItem: vi.fn(),
}));
import { getClientShoppingList } from "@/lib/queries/shopping-list";
import { getClientProvider } from "@/lib/queries/client-provider";
import { getPlanVisibility } from "@/lib/coach-client/plan-visibility";
import { getCurrentPublishedMealPlan } from "@/lib/queries/meal-plans";
import { getAiWorkspace } from "@/lib/queries/ai-coach";
import { lockAiClient } from "@/lib/ai-coach/access";
import { resolveAiCoachRuntimeBinding } from "@/lib/ai-coach/runtime-binding";
import {
  resolveArtifactSetForClient,
  getReviewedFoodItem,
} from "@/lib/ai-coach/artifacts/repository";

const returns = (fn: unknown, value: unknown) =>
  (fn as ReturnType<typeof vi.fn>).mockResolvedValue(value);
beforeEach(() => vi.resetAllMocks());
describe("shopping list provider and plan authorization", () => {
  it("never reads any plan for unresolved or unassigned providers", async () => {
    for (const provider of [{ origin: "HUMAN", resolutionRequired: true }, { origin: "NONE" }]) {
      returns(getClientProvider, provider);
      expect((await getClientShoppingList("owner")).periods).toEqual([]);
    }
    expect(getCurrentPublishedMealPlan).not.toHaveBeenCalled();
    expect(getAiWorkspace).not.toHaveBeenCalled();
  });
  it("uses the current human-plan visibility and does not invent foods for macro-only plans", async () => {
    returns(getClientProvider, { origin: "HUMAN" });
    returns(getPlanVisibility, { state: "test-visibility" });
    returns(getCurrentPublishedMealPlan, {
      id: "p",
      planMode: "MACROS",
      items: [{ foodName: "Stale food" }],
      macroTargets: [{}],
    });
    expect((await getClientShoppingList("owner")).periods).toEqual([]);
    expect(getCurrentPublishedMealPlan).toHaveBeenCalledWith("owner", { state: "test-visibility" });
    expect(getAiWorkspace).not.toHaveBeenCalled();
  });
  it("never falls back to historical human plans when AI has no accepted meals", async () => {
    returns(getClientProvider, { origin: "AI" });
    returns(getAiWorkspace, { activePlan: null, proposals: [{ payload: { meals: {} } }] });
    expect((await getClientShoppingList("owner")).periods).toEqual([]);
    expect(getAiWorkspace).toHaveBeenCalledWith("owner");
    expect(getCurrentPublishedMealPlan).not.toHaveBeenCalled();
    expect(lockAiClient).not.toHaveBeenCalled();
  });
  it("resolves accepted AI ingredients from the exact reviewed catalog and preserves states", async () => {
    returns(getClientProvider, { origin: "AI" });
    returns(getAiWorkspace, {
      activePlan: {
        id: "accepted",
        payload: {
          meals: {
            days: [
              {
                day: 1,
                meals: [
                  {
                    name: "Lunch",
                    ingredients: [
                      { foodId: "rice", catalogVersion: "v2", grams: 100, state: "RAW" },
                      { foodId: "rice", catalogVersion: "v2", grams: 100, state: "COOKED" },
                    ],
                  },
                ],
              },
            ],
          },
        },
      },
    });
    vi.mocked(db.$transaction).mockImplementation(async (callback) =>
      (callback as (tx: unknown) => Promise<unknown>)({})
    );
    returns(lockAiClient, {
      profile: { activePlanVersionId: "accepted", nutritionPermission: "ENABLED" },
      context: { mode: "AI" },
    });
    returns(resolveAiCoachRuntimeBinding, { artifactRequest: {} });
    returns(resolveArtifactSetForClient, {
      foodCatalog: { artifactKey: "v2" },
      policy: { synthetic: false },
    });
    vi.mocked(getReviewedFoodItem).mockReturnValue({ name: "Reviewed rice" } as never);
    const result = await getClientShoppingList("owner");
    expect(result.periods[0].items).toHaveLength(2);
    expect(result.periods[0].items.map((x) => x.state)).toEqual(["raw", "cooked"]);
    expect(result.periods[0].items[0].name).toBe("Reviewed rice");
    returns(resolveArtifactSetForClient, {
      foodCatalog: { artifactKey: "v3" },
      policy: { synthetic: false },
    });
    expect((await getClientShoppingList("owner")).periods).toEqual([]);
  });
});
