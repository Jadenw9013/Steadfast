import type { Substitution } from "@/lib/ai-coach/representation";
import { useId } from "react";
import type { PlanPayload } from "@/lib/ai-coach/plan-contract";
import { formatNumericDisplayValue } from "@/lib/ai-coach/numeric-display";
import {
  catalogDisplayKey,
  planIngredientTotals,
  type PlanPresentation,
} from "@/lib/ai-coach/plan-presentation";
import { shoppingAmount } from "@/lib/meal-plans/shopping-list";

export function PlanDisplay({
  plan,
  presentation,
  onSubstitute,
  substitutions = [],
  busy = false,
  portionsOnly = false,
}: {
  plan: PlanPayload;
  presentation?: PlanPresentation | null;
  portionsOnly?: boolean;
  onSubstitute?: (input: Substitution) => void;
  substitutions?: Substitution[];
  busy?: boolean;
}) {
  const nutritionHeading = useId();
  const totals = planIngredientTotals(plan, presentation);
  const panel = "rounded-2xl border border-white/10 bg-zinc-900/70 p-4 sm:p-5";
  const synthetic = plan.contentKind === "SYNTHETIC_FIXTURE";
  const exerciseName = (id: string, version: string) =>
    presentation?.exercises[catalogDisplayKey(version, id)];
  return (
    <div className="space-y-6 min-w-0 break-words">
      <section className={panel} aria-labelledby={nutritionHeading}>
        <h2 id={nutritionHeading} className="text-xl font-semibold text-zinc-100">
          Nutrition
        </h2>
        {plan.nutrition ? (
          <>
            {portionsOnly && plan.meals ? (
              <p className="mt-3 text-zinc-300">
                Follow the meal portions below. Your nutrition prescription is represented by these
                portions.
              </p>
            ) : (
              <>
                <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
                  {Object.entries(plan.nutrition.targets).map(([key, value]) => (
                    <div key={key} className="min-w-0">
                      <dt className="text-sm text-zinc-400">
                        {
                          {
                            energyKcal: "Energy",
                            proteinG: "Protein",
                            carbsG: "Carbohydrates",
                            fatG: "Fat",
                          }[key]
                        }
                      </dt>
                      <dd className="mt-1 text-xl text-zinc-100">
                        {formatNumericDisplayValue(value)}{" "}
                        <span className="text-sm text-zinc-400">
                          {key === "energyKcal" ? "kcal/day" : "g/day"}
                        </span>
                      </dd>
                    </div>
                  ))}
                </dl>
                {synthetic && (
                  <p className="mt-3 text-sm text-zinc-400">
                    Fixture tolerance: ±{plan.nutrition.tolerancePercent}%. These values are not
                    live dietary advice.
                  </p>
                )}
              </>
            )}
            {plan.nutrition.assumptions.map((text) => (
              <p key={text} className="mt-2 text-sm text-zinc-400">
                {text}
              </p>
            ))}
          </>
        ) : (
          <p className="mt-3 text-zinc-400">
            Nutrition is unavailable or paused. No target has been assigned.
          </p>
        )}
        {plan.meals && !presentation && (
          <p role="status" className="mt-3 text-amber-200">
            Ingredient details are unavailable. Return to your plan later or open Account and
            support.
          </p>
        )}
        {plan.meals?.days.map((day) => (
          <details key={day.day} className="mt-3 rounded-xl border border-white/10">
            <summary className="min-h-12 cursor-pointer p-3 text-zinc-100">
              Day {day.day} meals
            </summary>
            <div className="space-y-4 px-3 pb-3">
              {day.meals.map((meal) => (
                <div key={meal.id}>
                  <h3 className="font-medium text-zinc-100">{meal.name}</h3>
                  <ul className="mt-2 space-y-2 text-sm text-zinc-300">
                    {meal.ingredients.map((food, index) => {
                      const name =
                        presentation?.foods[catalogDisplayKey(food.catalogVersion, food.foodId)];
                      return (
                        <li key={`${food.foodId}:${food.state}:${index}`}>
                          {name ? (
                            <>
                              {name} · {food.grams} g (
                              {food.state.toLowerCase().replaceAll("_", " ")})
                            </>
                          ) : (
                            "Ingredient details unavailable"
                          )}
                          {name &&
                            onSubstitute &&
                            substitutions
                              .filter(
                                (s) =>
                                  s.day === day.day &&
                                  s.mealId === meal.id &&
                                  s.foodId === food.foodId
                              )
                              .map(({ replacementId }) => (
                                <button
                                  key={replacementId}
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    onSubstitute({
                                      day: day.day,
                                      mealId: meal.id,
                                      foodId: food.foodId,
                                      replacementId,
                                    })
                                  }
                                  className="mt-2 block min-h-12 rounded-lg border border-blue-500/40 px-3 py-2 text-blue-300 transition-colors active:bg-blue-500/20 hover:bg-blue-500/10 disabled:opacity-50"
                                >
                                  Propose an equivalent swap
                                </button>
                              ))}
                        </li>
                      );
                    })}
                  </ul>
                  {presentation && <p className="mt-2 text-sm text-zinc-400">{meal.preparation}</p>}
                </div>
              ))}
            </div>
          </details>
        ))}
        {totals.length > 0 && (
          <details className="mt-4">
            <summary className="min-h-12 cursor-pointer py-3 text-zinc-100">
              Ingredient quantities across this plan
            </summary>
            <p className="mb-3 text-sm text-zinc-400">
              Amounts stay in the stated preparation form. They are not converted to raw purchase
              weights or package sizes.
            </p>
            <ul className="space-y-2 text-zinc-300">
              {totals.map((item) => (
                <li key={item.id}>
                  {item.name}: {shoppingAmount(item)} ({item.state})
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
      <section className={panel}>
        <h2 className="text-xl font-semibold text-zinc-100">Strength</h2>
        {plan.strength.length ? (
          plan.strength.map((session) => (
            <div key={session.sessionId} className="mt-4 border-t border-white/10 pt-4">
              <h3 className="font-medium text-zinc-100">Day {session.day}</h3>
              {session.exercises.map((exercise) => {
                const name = exerciseName(exercise.exerciseId, exercise.catalogVersion);
                return (
                  <div key={exercise.exerciseId} className="mt-3 text-zinc-300">
                    {name ? (
                      <>
                        <p>
                          {name} · {exercise.sets} sets × {exercise.reps} reps
                        </p>
                        <p className="mt-1 text-sm text-zinc-400">
                          Rest {exercise.restSeconds} seconds. {exercise.effort}
                        </p>
                      </>
                    ) : (
                      <p>
                        Exercise details unavailable. Open Account and support if this continues.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          ))
        ) : (
          <p className="mt-3 text-zinc-400">Strength training is unavailable or paused.</p>
        )}
      </section>
      <section className={panel}>
        <h2 className="text-xl font-semibold text-zinc-100">Cardio</h2>
        {plan.cardio.length ? (
          plan.cardio.map((session) => {
            const name = exerciseName(session.exerciseId, session.catalogVersion);
            return (
              <div key={session.sessionId} className="mt-4 text-zinc-300">
                {name ? (
                  <>
                    <p>
                      Day {session.day} · {name} · {session.durationMinutes} minutes
                    </p>
                    <p className="mt-1 text-sm text-zinc-400">{session.intensity}</p>
                  </>
                ) : (
                  <p>Activity details unavailable. Open Account and support if this continues.</p>
                )}
              </div>
            );
          })
        ) : (
          <p className="mt-3 text-zinc-400">Cardio is unavailable or paused.</p>
        )}
      </section>
    </div>
  );
}
