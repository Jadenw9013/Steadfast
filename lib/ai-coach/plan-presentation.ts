import type { PlanPayload } from "./plan-contract";
import { aggregateShoppingIngredients } from "@/lib/meal-plans/shopping-list";

/** Server-projected names for the exact permitted plan; never client guesses. */
export type PlanPresentation = {
  foods: Record<string, string>;
  exercises: Record<string, string>;
  synthetic: boolean;
};
export const catalogDisplayKey = (version: string, id: string) => `${version}:${id}`;

export function planIngredientTotals(plan: PlanPayload, display?: PlanPresentation | null) {
  if (!display) return [];
  return aggregateShoppingIngredients(
    (plan.meals?.days ?? []).flatMap((day) =>
      day.meals.flatMap((meal) =>
        meal.ingredients.flatMap((ingredient) => {
          const identity = catalogDisplayKey(ingredient.catalogVersion, ingredient.foodId);
          const name = display.foods[identity];
          return name
            ? [
                {
                  identity,
                  name,
                  quantity: String(ingredient.grams),
                  unit: "g",
                  state: ingredient.state.toLowerCase().replaceAll("_", " "),
                  source: `Day ${day.day} · ${meal.name}`,
                },
              ]
            : [];
        })
      )
    )
  );
}
