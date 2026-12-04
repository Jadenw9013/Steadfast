import { db } from "@/lib/db";
import "server-only";
import { getClientProvider, rendersAiWorkspace } from "./client-provider";
import { getPlanVisibility } from "@/lib/coach-client/plan-visibility";
import { getCurrentPublishedMealPlan } from "./meal-plans";
import { getAiWorkspace } from "./ai-coach";
import { AiCoachError, lockAiClient } from "@/lib/ai-coach/access";
import { resolveAiCoachRuntimeBinding } from "@/lib/ai-coach/runtime-binding";
import {
  ArtifactLoadError,
  resolveArtifactSetForClient,
  getReviewedFoodItem,
} from "@/lib/ai-coach/artifacts/repository";
import { resolveClientPlanView } from "@/lib/meal-plans/client-plan-view";
import { resolveForDay, WEEKDAYS } from "@/lib/meal-plans/resolve-day";
import { parsePlanExtras } from "@/types/meal-plan-extras";
import {
  aggregateShoppingIngredients,
  type ShoppingListData,
  type ShoppingIngredient,
} from "@/lib/meal-plans/shopping-list";

const empty = (emptyMessage: string): ShoppingListData => ({
  planId: null,
  periods: [],
  note: "",
  emptyMessage,
});

/** Server-only; caller supplies the authenticated layout/page user, never URL input. */
export async function getClientShoppingList(clientId: string): Promise<ShoppingListData> {
  const provider = await getClientProvider(clientId);
  if (provider.resolutionRequired)
    return empty(
      "Your coaching provider needs review. Open your profile for help before using plan instructions."
    );
  if (rendersAiWorkspace(provider)) {
    try {
      const workspace = await getAiWorkspace(clientId);
      const plan = workspace.activePlan;
      if (!plan?.payload.meals)
        return empty(
          "Your accepted plan has no available meal ingredients. Accept a meal plan first, or return to your plan if nutrition is paused or you use macro targets."
        );
      return await db.$transaction(async (tx) => {
        const { profile, context, liveRelease } = await lockAiClient(tx, clientId, false);
        if (
          context?.mode !== "AI" ||
          context.resolutionRequired ||
          profile.nutritionPermission === "PAUSED" ||
          profile.activePlanVersionId !== plan.id
        ) {
          return empty(
            "Your plan has changed or nutrition is paused. Return to your plan for current instructions."
          );
        }
        const binding = await resolveAiCoachRuntimeBinding(tx, profile, liveRelease);
        const artifacts = await resolveArtifactSetForClient(tx, clientId, binding.artifactRequest);
        const periods = plan.payload.meals!.days.map((day) => {
          const ingredients: ShoppingIngredient[] = day.meals.flatMap((meal) =>
            meal.ingredients.map((ingredient) => {
              if (ingredient.catalogVersion !== artifacts.foodCatalog.artifactKey)
                throw new Error("SHOPPING_CATALOG_MISMATCH");
              const food = getReviewedFoodItem(artifacts.foodCatalog, ingredient.foodId);
              return {
                identity: `${ingredient.catalogVersion}:${ingredient.foodId}`,
                name: food.name,
                quantity: String(ingredient.grams),
                unit: "g",
                state: ingredient.state.toLowerCase().replaceAll("_", " "),
                source: meal.name,
              };
            })
          );
          return {
            id: String(day.day),
            label: `Plan day ${day.day}`,
            items: aggregateShoppingIngredients(ingredients),
          };
        });
        return {
          planId: plan.id,
          periods,
          synthetic: artifacts.policy.synthetic,
          emptyMessage: "No ingredients are assigned for this day.",
          note: "Amounts follow your accepted meal plan, in the stated raw, cooked or ready-to-eat form. They are not converted to package sizes or raw purchase weights. Plan days are not calendar dates.",
        };
      });
    } catch (error) {
      if (
        !(error instanceof AiCoachError) &&
        !(error instanceof ArtifactLoadError) &&
        !(error instanceof Error && error.message === "SHOPPING_CATALOG_MISMATCH")
      )
        throw error;
      return empty(
        "Your AI meal ingredients are currently unavailable. Return to your plan; we will not substitute a different catalog or an unaccepted proposal."
      );
    }
  }
  if (provider.origin !== "HUMAN")
    return empty("Your shopping list will appear when you have an assigned meal plan with foods.");
  const visibility = await getPlanVisibility(clientId, provider);
  const plan = await getCurrentPublishedMealPlan(clientId, visibility);
  if (!plan) return empty("Your coach has not published an available meal plan yet.");
  if (
    resolveClientPlanView({
      planMode: plan.planMode,
      itemCount: plan.items.length,
      macroTargetCount: plan.macroTargets.length,
    }).body !== "FOODS"
  ) {
    return empty(
      "Your plan provides macro targets rather than specific foods. There are no assigned ingredients to turn into a shopping list."
    );
  }
  const extras = parsePlanExtras(plan.planExtras);
  const overrides = extras?.dayOverrides ?? [];
  const periods = (overrides.length ? WEEKDAYS : [null]).map((day) => ({
    id: day ?? "daily",
    label: day ?? "One plan day",
    items: aggregateShoppingIngredients(
      (day ? resolveForDay(plan.items, overrides, day).resolvedItems : plan.items).map((item) => ({
        name: item.foodName,
        quantity: item.quantity,
        unit: item.unit,
        description: item.servingDescription,
        source: item.mealName,
      }))
    ),
  }));
  return {
    planId: plan.id,
    periods,
    emptyMessage: "No foods are assigned for this day.",
    note: "One day of your published meal plan. Quantities and serving notes stay as your coach wrote them. Recipes and alternatives are not split into ingredients; check your plan before buying. This is not a seven-day shopping estimate.",
  };
}
