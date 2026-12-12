"use client";

import { useTransition, useState } from "react";
import { toggleMealCheckoff, toggleWorkoutComplete } from "@/app/actions/adherence";

type MealRow = {
  mealNameSnapshot: string;
  displayOrder: number;
  completed: boolean;
};

type WorkoutState = {
  completed: boolean;
};

type Props = {
  date: string; // YYYY-MM-DD
  /** Meal names derived from the published plan, in display order. */
  planMeals: { mealName: string; order: number }[];
  /** Today's existing adherence record (null = no record yet). */
  existingMeals: { mealNameSnapshot: string; displayOrder: number; completed: boolean }[];
  workoutCompleted: boolean;
};

export function TodayAdherence({ date, planMeals, existingMeals, workoutCompleted }: Props) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  // Build initial meal state: merge plan meals with any existing completions
  const initialMeals: MealRow[] = planMeals.map((pm) => {
    const existing = existingMeals.find((e) => e.mealNameSnapshot === pm.mealName);
    return {
      mealNameSnapshot: pm.mealName,
      displayOrder: pm.order,
      completed: existing?.completed ?? false,
    };
  });

  const [meals, setMeals] = useState<MealRow[]>(initialMeals);
  const [workout, setWorkout] = useState<WorkoutState>({ completed: workoutCompleted });

  const hasMeals = planMeals.length > 0;
  const completedCount = meals.filter((m) => m.completed).length;

  function handleMealToggle(mealName: string, displayOrder: number, current: boolean) {
    if (pending) return;
    setError("");
    const next = !current;
    // Optimistic update
    setMeals((prev) =>
      prev.map((m) => (m.mealNameSnapshot === mealName ? { ...m, completed: next } : m))
    );
    startTransition(async () => {
      try {
      const result = await toggleMealCheckoff({ date, mealNameSnapshot: mealName, displayOrder, completed: next });
      if (result?.error) throw new Error("CHECKOFF_FAILED");
      } catch {
        setError("Your check could not be saved. Please try again.");
        // Revert on error
        setMeals((prev) =>
          prev.map((m) => (m.mealNameSnapshot === mealName ? { ...m, completed: current } : m))
        );
      }
    });
  }

  function handleWorkoutToggle() {
    if (pending) return;
    setError("");
    const next = !workout.completed;
    setWorkout({ completed: next });
    startTransition(async () => {
      try {
      const result = await toggleWorkoutComplete({ date, completed: next });
      if (result?.error) throw new Error("CHECKOFF_FAILED");
      } catch {
        setError("Your check could not be saved. Please try again.");
        setWorkout({ completed: !next });
      }
    });
  }

  return (
    <section
      aria-labelledby="today-adherence-heading"
      className="overflow-hidden rounded-2xl border border-white/[0.06] bg-white/[0.03] shadow-sm"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
        <h2 id="today-adherence-heading" className="text-sm font-semibold tracking-tight">
          Today
        </h2>
        {hasMeals && (
          <span className="text-xs font-medium text-zinc-500">
            {completedCount}/{meals.length} meals
          </span>
        )}
      </div>

      {error && <p role="alert" className="px-5 py-3 text-sm text-red-200">{error}</p>}
      <ul role="list" className="divide-y divide-white/[0.06]">
        {/* Meal rows */}
        {hasMeals ? (
          meals.map((meal) => (
            <MealRow
              key={meal.mealNameSnapshot}
              meal={meal}
              pending={pending}
              onToggle={() => handleMealToggle(meal.mealNameSnapshot, meal.displayOrder, meal.completed)}
            />
          ))
        ) : (
          <li className="px-5 py-4">
            <p className="text-sm text-zinc-500">
              No active meal plan to track today
            </p>
          </li>
        )}

        {/* Workout row */}
        <WorkoutRow workout={workout} pending={pending} onToggle={handleWorkoutToggle} />
      </ul>
    </section>
  );
}

function MealRow({
  meal,
  pending,
  onToggle,
}: {
  meal: MealRow;
  pending: boolean;
  onToggle: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onToggle}
        disabled={pending}
        aria-pressed={meal.completed}
        aria-label={`${meal.mealNameSnapshot} — ${meal.completed ? "Mark incomplete" : "Mark done"}`}
        className={`flex min-h-[48px] w-full items-center justify-between gap-4 px-5 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-zinc-500 disabled:opacity-60 ${
          meal.completed
            ? "bg-emerald-500/[0.08]"
            : "hover:bg-white/[0.04]"
        }`}
      >
        <span
          className={`text-sm font-medium ${
            meal.completed ? "text-emerald-400" : "text-zinc-300"
          }`}
        >
          {meal.mealNameSnapshot}
        </span>
        <CompletionBadge completed={meal.completed} />
      </button>
    </li>
  );
}

function WorkoutRow({
  workout,
  pending,
  onToggle,
}: {
  workout: WorkoutState;
  pending: boolean;
  onToggle: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onToggle}
        disabled={pending}
        aria-pressed={workout.completed}
        aria-label={`Workout — ${workout.completed ? "Mark incomplete" : "Mark complete"}`}
        className={`flex min-h-[48px] w-full items-center justify-between gap-4 px-5 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-zinc-500 disabled:opacity-60 ${
          workout.completed
            ? "bg-emerald-500/[0.08]"
            : "hover:bg-white/[0.04]"
        }`}
      >
        <span
          className={`text-sm font-medium ${
            workout.completed ? "text-emerald-400" : "text-zinc-300"
          }`}
        >
          Workout
        </span>
        <CompletionBadge completed={workout.completed} />
      </button>
    </li>
  );
}

function CompletionBadge({ completed }: { completed: boolean }) {
  if (completed) {
    return (
      <span className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-emerald-400">
        {/* Checkmark icon */}
        <svg
          aria-hidden="true"
          xmlns="http://www.w3.org/2000/svg"
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
        Done
      </span>
    );
  }
  return (
    <span className="shrink-0 text-xs font-medium text-zinc-500">
      Mark done
    </span>
  );
}
