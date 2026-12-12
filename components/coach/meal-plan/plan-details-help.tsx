"use client";

import { useState } from "react";
import { AccessibleDialog } from "@/components/ui/accessible-dialog";
import { IconButton } from "@/components/ui/app-button";

const SECTIONS = [
  {
    icon: (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <line x1="18" y1="20" x2="18" y2="10" />
        <line x1="12" y1="20" x2="12" y2="4" />
        <line x1="6" y1="20" x2="6" y2="14" />
      </svg>
    ),
    label: "Rules & Guidelines",
    color: "text-blue-400 bg-blue-500/10",
    description:
      "Dietary rules and habits your client should follow — meal timing windows, food swaps, portion guidelines, weekend flexibility, or any coaching directives that apply to the whole plan.",
    examples: ["Eat every 3–4 hours", "No eating 2 hrs before bed", "Drink 3L water daily"],
  },
  {
    icon: (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z" />
        <path d="m8.5 8.5 7 7" />
      </svg>
    ),
    label: "Supplements",
    color: "text-emerald-400 bg-emerald-500/10",
    description:
      "Supplement protocols to follow alongside the nutrition plan. Specify names, doses, and when to take them so clients always know exactly what to do.",
    examples: ["Creatine 5g — post-workout", "Whey protein — AM", "Magnesium — before bed"],
  },
  {
    icon: (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
      </svg>
    ),
    label: "Day Overrides",
    color: "text-amber-400 bg-amber-500/10",
    description:
      "Define different eating patterns for specific days — like high-carb training days vs. low-carb rest days. Color-coded labels make the schedule immediately readable.",
    examples: ["High Carb — Mon/Wed/Fri", "Low Carb — Tue/Thu", "Refeed Day — Sunday"],
  },
  {
    icon: (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
      </svg>
    ),
    label: "Plan Metadata",
    color: "text-purple-400 bg-purple-500/10",
    description:
      "Optional phase label and private coach notes — useful for tracking what program phase this plan belongs to and leaving context notes for yourself.",
    examples: ["Phase: Cutting Phase 2", "Notes: Client traveling this week"],
  },
];

export function PlanDetailsHelp() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton
        onClick={() => setOpen(true)}
        aria-label="Plan details guide"
        aria-haspopup="dialog"
      >
        ?
      </IconButton>
      <AccessibleDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Plan details guide"
        description="Use the corresponding section in the editor to add these details."
      >
        <div className="divide-y divide-white/10">
          {SECTIONS.map((section) => (
            <section key={section.label} className="py-4 first:pt-0">
              <div className="flex items-center gap-3">
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${section.color}`}
                >
                  {section.icon}
                </span>
                <h3 className="text-base font-semibold">{section.label}</h3>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-zinc-300">{section.description}</p>
              <ul className="mt-2 space-y-1 text-sm text-zinc-400">
                {section.examples.map((example) => (
                  <li key={example}>{example}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <p className="mt-4 text-sm text-zinc-400">
          All sections are optional. Add only what&apos;s relevant to your client&apos;s plan.
        </p>
      </AccessibleDialog>
    </>
  );
}
