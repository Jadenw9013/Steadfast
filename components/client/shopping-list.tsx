"use client";

import { useState } from "react";
import Link from "next/link";
import styles from "./shopping-list.module.css";
import { shoppingAmount, type ShoppingListData } from "@/lib/meal-plans/shopping-list";

const control =
  "inline-flex min-h-12 items-center justify-center rounded-xl border border-white/15 px-4 text-sm font-medium text-zinc-100 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 disabled:opacity-40";

export function ShoppingList({ data }: { data: ShoppingListData }) {
  const [selected, setSelected] = useState(data.periods[0]?.id ?? "");
  const [checksByDay, setChecksByDay] = useState<Record<string, Set<string>>>({});
  const [message, setMessage] = useState("");
  const period = data.periods.find((p) => p.id === selected) ?? data.periods[0];
  const periodId = period?.id ?? "";
  const checked = checksByDay[periodId] ?? new Set<string>();
  function setChecked(update: Set<string> | ((previous: Set<string>) => Set<string>)) {
    setChecksByDay((previous) => ({
      ...previous,
      [periodId]: typeof update === "function" ? update(previous[periodId] ?? new Set()) : update,
    }));
  }
  const items = period?.items ?? [];
  const checkedCount = items.filter((item) => checked.has(item.id)).length;

  async function copyList() {
    const text = [
      "Steadfast shopping list",
      period?.label,
      data.synthetic ? "Synthetic preview — not a real shopping prescription." : "",
      data.note,
      "",
      ...items.map(
        (item) =>
          `${checked.has(item.id) ? "[x]" : "[ ]"} ${item.name}: ${shoppingAmount(item)}${item.state ? ` (${item.state})` : ""}`
      ),
    ]
      .filter((line) => line !== undefined)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Shopping list copied.");
    } catch {
      setMessage("Copy is unavailable in this browser. Use Print to save or print your list.");
    }
  }

  return (
    <div className={`${styles.list} mx-auto max-w-3xl space-y-6 pb-12 text-zinc-100`}>
      <header className="space-y-3">
        <Link href="/client/plan" className={`${control} print:hidden`}>
          Back to your plan
        </Link>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-400">
          Meal prep made simpler
        </p>
        <h1 className="text-3xl font-bold tracking-tight">Your shopping list</h1>
        <p className="max-w-2xl text-sm leading-6 text-zinc-400">
          Your assigned foods, together in one place. Check them off as you shop.
        </p>
      </header>
      {data.synthetic && (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
          Synthetic preview. These ingredients are test content, not a real shopping prescription.
        </p>
      )}
      {data.periods.length ? (
        <>
          <section
            className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5 sm:p-6"
            aria-label="Shopping list options"
          >
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="min-w-0 w-full sm:w-auto sm:min-w-48 flex-1">
                <label htmlFor="shopping-period" className="mb-2 block text-sm font-medium">
                  Shop for
                </label>
                <select
                  id="shopping-period"
                  value={period?.id}
                  onChange={(event) => {
                    setSelected(event.target.value);
                    setMessage("");
                  }}
                  className="min-h-12 w-full rounded-xl border border-white/15 bg-zinc-950 px-3 text-base text-zinc-100 focus-visible:outline-2 focus-visible:outline-blue-400"
                >
                  {data.periods.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap gap-2 print:hidden">
                <button type="button" onClick={copyList} className={control}>
                  Copy list
                </button>
                <button type="button" onClick={() => window.print()} className={control}>
                  Print
                </button>
              </div>
            </div>
            <p className="mt-4 text-sm leading-6 text-zinc-400">{data.note}</p>
          </section>
          {items.length ? (
            <section
              className="overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/30"
              aria-labelledby="ingredients-heading"
            >
              <div className="border-b border-white/10 p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 id="ingredients-heading" className="text-lg font-semibold">
                      Foods & ingredients
                    </h2>
                    <p className="mt-1 text-sm text-zinc-400" aria-live="polite">
                      {checkedCount} of {items.length} items checked
                    </p>
                  </div>
                  <button
                    className={`${control} print:hidden`}
                    type="button"
                    disabled={!checkedCount}
                    onClick={() => setChecked(new Set())}
                  >
                    Reset checks
                  </button>
                </div>
                <progress
                  className="mt-4 h-2 w-full accent-blue-500"
                  aria-label="Shopping progress"
                  value={checkedCount}
                  max={items.length}
                />
              </div>
              <ul className="divide-y divide-white/10">
                {items.map((item) => (
                  <li key={item.id}>
                    <label className="flex min-h-20 cursor-pointer items-start gap-4 px-5 py-5 hover:bg-white/[0.03] sm:px-6">
                      <input
                        type="checkbox"
                        checked={checked.has(item.id)}
                        onChange={() =>
                          setChecked((previous) => {
                            const next = new Set(previous);
                            if (next.has(item.id)) next.delete(item.id);
                            else next.add(item.id);
                            return next;
                          })
                        }
                        className="mt-1 h-6 w-6 shrink-0 accent-blue-500 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-400"
                      />
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block break-words font-medium ${checked.has(item.id) ? "text-zinc-400 line-through" : "text-zinc-100"}`}
                        >
                          {item.name}
                        </span>
                        <span className="mt-1 block break-words text-sm text-zinc-300">
                          {shoppingAmount(item)}
                          {item.state && ` · ${item.state}`}
                        </span>
                        <span className="mt-1 block break-words text-xs leading-5 text-zinc-500">
                          {item.sources.join(" · ")}
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <p className="rounded-2xl border border-white/10 p-6 text-zinc-300">
              {data.emptyMessage}
            </p>
          )}
          <p className="text-xs leading-5 text-zinc-400 print:hidden">
            Checks are kept for each day while this page is open. Refreshing or leaving clears them.
            Copy your list to keep it with you. Shopping checks do not record meal adherence.
          </p>
        </>
      ) : (
        <section className="rounded-2xl border border-white/10 bg-zinc-900/50 p-6">
          <h2 className="font-semibold">No shopping list yet</h2>
          <p className="mt-2 text-sm leading-6 text-zinc-400">{data.emptyMessage}</p>
        </section>
      )}
      <p role="status" className="text-sm text-blue-300 print:hidden">
        {message}
      </p>
    </div>
  );
}
