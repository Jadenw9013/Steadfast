import { describe, expect, it } from "vitest";
import {
  aggregateShoppingIngredients,
  shoppingAmount,
  type ShoppingIngredient,
} from "@/lib/meal-plans/shopping-list";
import { resolveForDay, type MealPlanItem } from "@/lib/meal-plans/resolve-day";

const food = (changes: Partial<ShoppingIngredient> = {}): ShoppingIngredient => ({
  name: "Rice",
  quantity: "100",
  unit: "g",
  source: "Lunch",
  ...changes,
});
describe("shopping list quantities", () => {
  it("combines plain amounts with matching identity and unit, preserving meal sources", () => {
    const result = aggregateShoppingIngredients([
      food(),
      food({ name: " rice ", quantity: "50.5", source: "Dinner" }),
    ]);
    expect(result).toHaveLength(1);
    expect(result[0].quantity).toBe("150.5");
    expect(result[0].sources).toEqual(["Lunch", "Dinner"]);
  });
  it("never combines different units, preparation states, or catalog versions", () => {
    expect(
      aggregateShoppingIngredients([
        food({ unit: "cup" }),
        food({ state: "raw" }),
        food({ state: "cooked" }),
        food({ identity: "v1:rice" }),
        food({ identity: "v2:rice" }),
      ])
    ).toHaveLength(5);
  });
  it("preserves free-text quantities, fractions, recipes and alternatives without interpreting them", () => {
    const rows = [
      food({ quantity: "1/2" }),
      food({ quantity: "to taste" }),
      food({ name: "Rice or potatoes" }),
      food({ name: "Rice or potatoes" }),
      food({ name: "Chicken curry", quantity: "1", unit: "bowl" }),
    ];
    const result = aggregateShoppingIngredients(rows);
    expect(result).toHaveLength(5);
    expect(result.find((x) => x.name === "Chicken curry")?.quantity).toBe("1");
    expect(result.some((x) => x.quantity === "1/2")).toBe(true);
  });
  it("does not add amounts whose serving descriptions may qualify or override the numbers", () => {
    const result = aggregateShoppingIngredients([
      food({ description: "100 g cooked" }),
      food({ description: "100 g raw" }),
      food({ description: "100 g raw" }),
    ]);
    expect(result).toHaveLength(3);
    expect(shoppingAmount(result[0])).toBe("100 g — 100 g cooked");
  });
  it("leaves missing quantities as an instruction to check the plan", () => {
    const [item] = aggregateShoppingIngredients([food({ quantity: "0", unit: "" })]);
    expect(shoppingAmount(item)).toBe("See meal plan for amount");
    expect(aggregateShoppingIngredients([])).toEqual([]);
    const [unknown] = aggregateShoppingIngredients([food({ quantity: "", unit: "g" })]);
    expect(shoppingAmount(unknown)).toBe("See meal plan for amount (g)");
    const [context] = aggregateShoppingIngredients([food({ description: "cooked" })]);
    expect(shoppingAmount(context)).toBe("100 g — cooked");
  });
  it("retains both source quantities if their sum overflows", () => {
    const huge = `1${"0".repeat(308)}`;
    expect(
      aggregateShoppingIngredients([food({ quantity: huge }), food({ quantity: huge })])
    ).toHaveLength(2);
  });
});

describe("shared daily plan resolution", () => {
  const base: MealPlanItem = {
    id: "rice",
    mealName: "Lunch",
    foodName: "Rice",
    quantity: "100",
    unit: "g",
    servingDescription: null,
    calories: 0,
    protein: 0,
    carbs: 0,
    fats: 0,
  };
  it("uses the same add, remove and replacement instructions as the meal-plan view", () => {
    const overrides = [
      {
        label: "Rest",
        weekdays: ["Monday"],
        mealAdjustments: [
          {
            mealName: "Lunch",
            changes: [
              {
                type: "replace" as const,
                food: "Rice",
                replacementFood: "Potato",
                replacementPortion: "200 g raw",
              },
              { type: "add" as const, food: "Carrot", newPortion: "1 whole" },
            ],
          },
        ],
      },
    ];
    const monday = resolveForDay([base], overrides, "Monday").resolvedItems;
    expect(monday.map((x) => x.foodName)).toEqual(["Potato", "Carrot"]);
    expect(monday[0].servingDescription).toBe("200 g raw");
    expect(resolveForDay([base], overrides, "Tuesday").resolvedItems[0].foodName).toBe("Rice");
    expect(
      resolveForDay(
        [base],
        [
          {
            label: "Omit",
            weekdays: ["Monday"],
            mealAdjustments: [{ mealName: "Lunch", changes: [{ type: "remove", food: "Rice" }] }],
          },
        ],
        "Monday"
      ).resolvedItems
    ).toEqual([]);
    expect(resolveForDay([base], overrides, "Monday")).toEqual(
      resolveForDay([base], overrides, "Monday")
    );
  });
});
