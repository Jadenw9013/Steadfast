# Client shopping list

`/client/shopping-list` is an authenticated, read-only projection of the current
client's meal plan. It is linked from client navigation and human/AI plan pages,
including their mobile layouts. No schema, external service or AI call is added.

## Sources and quantities

- Human coaching uses the provider resolver, plan visibility and existing current
  published-plan query. The shared `resolveForDay` helper applies the same weekday
  overrides as the meal-plan screen. The default is one plan day (or the explicitly
  selected weekday), never an inferred seven-day repetition.
- AI coaching uses only `getAiWorkspace().activePlan`, after accepted-plan and
  paused-domain filtering. A second authorized transaction checks the current AI
  provider, active plan ID and nutrition permission, then resolves ingredient names
  from the exact matching reviewed food-catalog key. Missing/revoked/unavailable
  catalogs produce an empty state; proposals and historical human plans are never
  fallback sources. Synthetic lists remain visibly labeled.
- Plain positive decimal amounts combine only when normalized food identity, unit
  and preparation state match and no serving description qualifies the amount.
  Fractional/free-text amounts, descriptions and alternatives stay separate.
  Recipes remain as assigned foods; no recipe ingredients are inferred.
- AI grams retain their raw/cooked/ready-to-eat meaning. No package rounding,
  cooked-to-raw conversion, edible yield, or nutrition recommendation is invented.
- Macro-only, unavailable and unassigned plans show an explanation instead of foods.

## Interaction and privacy

Checkboxes, progress, reset, copy and print are available. Checks live only in
component memory, reset on day changes/navigation/refresh and never write meal
adherence or shared browser storage. The page is keyed to the authenticated user
and plan. Copy is explicitly user-triggered and includes the quantity caveats.

## Verification

Run `pnpm exec vitest run tests/unit/shopping-list.test.ts
tests/unit/shopping-list-query.test.ts tests/unit/client-plan-view.test.ts`, then
`pnpm run type-check`. The scoped tests cover unit/state/version separation,
free-text preservation, shared override behavior, provider separation, macro-only
plans, accepted AI reads and catalog mismatch rejection.

For authenticated visual QA, open a published food plan, follow **Shopping list**,
select a day, check/reset items, copy, and print. Repeat with an accepted AI meal
plan, paused nutrition and a macro-only plan. Check narrow/mobile layout and keyboard
focus. This is the web client; no native iOS page is added in this change.
