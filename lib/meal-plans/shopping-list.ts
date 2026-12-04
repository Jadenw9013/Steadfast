export type ShoppingIngredient = {
  identity?: string;
  name: string;
  quantity: string;
  unit: string;
  description?: string | null;
  state?: string;
  source: string;
};

export type ShoppingItem = ShoppingIngredient & { id: string; sources: string[] };
export type ShoppingPeriod = { id: string; label: string; items: ShoppingItem[] };
export type ShoppingListData = {
  planId: string | null;
  periods: ShoppingPeriod[];
  note: string;
  emptyMessage: string;
  synthetic?: boolean;
};

const normalized = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();

/** No unit/yield conversion or recipe/alternative interpretation. Only plain
 * positive decimals with matching identities, units AND serving context add. */
export function aggregateShoppingIngredients(ingredients: ShoppingIngredient[]): ShoppingItem[] {
  const totals = new Map<string, ShoppingItem>();
  for (const [index, ingredient] of ingredients.entries()) {
    const quantity = ingredient.quantity.trim();
    const amount = /^\d+(?:\.\d+)?$/.test(quantity) ? Number(quantity) : NaN;
    const canSum =
      Number.isFinite(amount) &&
      amount > 0 &&
      !/\bor\b|\balternative\b|\//i.test(ingredient.name) &&
      !ingredient.description?.trim();
    const key = JSON.stringify([
      ingredient.identity ?? normalized(ingredient.name),
      normalized(ingredient.unit),
      normalized(ingredient.state ?? ""),
      normalized(ingredient.description ?? ""),
      canSum ? null : index,
    ]);
    const prior = totals.get(key);
    if (prior && canSum) {
      const sum = Number(prior.quantity) + amount;
      if (Number.isFinite(sum)) {
        prior.quantity = String(Number(sum.toFixed(6)));
        if (!prior.sources.includes(ingredient.source)) prior.sources.push(ingredient.source);
      } else {
        totals.set(`${key}:${index}`, {
          ...ingredient,
          quantity,
          id: String(index),
          sources: [ingredient.source],
        });
      }
    } else {
      totals.set(key, { ...ingredient, quantity, id: String(index), sources: [ingredient.source] });
    }
  }
  return [...totals.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function shoppingAmount(item: ShoppingItem): string {
  const description = item.description?.trim();
  const quantity = item.quantity.trim();
  if (!quantity || Number(quantity) === 0) {
    if (description) return description;
    return `See meal plan for amount${item.unit.trim() ? ` (${item.unit.trim()})` : ""}`;
  }
  const amount = [quantity, item.unit.trim()].filter(Boolean).join(" ");
  return description && normalized(description) !== normalized(amount)
    ? `${amount} — ${description}`
    : amount;
}
