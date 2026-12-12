import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { NavBar } from "../../components/ui/nav-bar";
import { MobileBottomNav } from "../../components/ui/mobile-bottom-nav";
import { MessageThread } from "../../components/messages/message-thread";
import { ClientIntakeFormView } from "../../components/client/intake/client-intake-form-view";
import { ShoppingList } from "../../components/client/shopping-list";

import { AccessibleDialog } from "../../components/ui/accessible-dialog";
import { MobileActionBar } from "../../components/ui/mobile-action-bar";
import AiFixture from "./ai-fixture";
const params = new URLSearchParams(location.search);
const scene = params.get("scene") || "shell";
const role = params.get("role") || "client";
const sections = [
  {
    id: "basics",
    title: "Your goals",
    questions: [{ id: "goal", label: "Goal", type: "text", required: true }],
  },
];
const shopping = {
  planId: "synthetic-plan",
  note: "Synthetic layout fixture; not dietary advice.",
  emptyMessage: "No plan.",
  synthetic: true,
  periods: ["Monday", "Tuesday"].map((label, i) => ({
    id: String(i),
    label,
    items: [
      {
        id: "ingredient-1",
        name: "Rice with a deliberately long descriptive ingredient label",
        quantity: "200",
        unit: "g",
        state: "raw",
        source: "Meal 1",
        sources: ["Meal 1"],
      },
    ],
  })),
};
function Fixture() {
  const [dialog, setDialog] = useState(false);
  return (
    <div className="sf-app-shell min-h-[100dvh]">
      <NavBar role={role} canSwitchRole hasCoach aiCoaching={params.has("ai")} />
      <main id="main-content" className="sf-app-main mx-auto max-w-5xl px-4 pb-24 pt-6 sm:px-8">
        {scene === "shell" && (
          <>
            <h1 className="text-2xl">Synthetic mobile layout</h1>
            <p className="mt-3">Real application components with synthetic transport.</p>
            <MobileActionBar>
              <button className="sf-button-primary w-full">Activate client (fixture)</button>
            </MobileActionBar>
          </>
        )}
        {scene === "dialog" && (
          <>
            <button className="sf-button-primary" onClick={() => setDialog(true)}>
              Open details
            </button>
            <AccessibleDialog
              open={dialog}
              onClose={() => setDialog(false)}
              title="Plan details"
              footer={
                <button onClick={() => setDialog(false)} className="sf-button-primary">
                  Done
                </button>
              }
            >
              <label>
                Notes
                <input className="sf-input" />
              </label>
              <p>{"Synthetic details. ".repeat(100)}</p>
            </AccessibleDialog>
          </>
        )}
        {scene === "ai" && <AiFixture />}
        {scene === "messages" && (
          <section
            className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-white/10 [--sf-conversation-top:1.5rem] sm:[--sf-conversation-top:2rem]"
            style={{
              height:
                "calc(100dvh - var(--sf-header-height) - var(--sf-safe-top) - var(--sf-bottom-clearance) - var(--sf-conversation-top))",
            }}
          >
            <header className="flex shrink-0 items-center gap-3 border-b border-white/10 px-4 py-3">
              <a
                href="/client"
                className="min-h-12 min-w-12 inline-flex items-center"
                aria-label="Back to dashboard"
              >
                Back
              </a>
              <h1 className="text-lg">Messages</h1>
            </header>
            <MessageThread
              messages={[]}
              clientId="synthetic-client"
              currentUserId="synthetic-user"
              weekStartDate="2026-12-07"
              coachName="Synthetic coach"
              fullScreen
            />
          </section>
        )}
        {scene === "intake" && (
          <ClientIntakeFormView
            requestId="synthetic-request"
            coachName="Synthetic coach"
            existingAnswers={null}
            initialRevision={"0".repeat(64)}
            sections={sections}
          />
        )}
        {scene === "shopping" && <ShoppingList data={shopping} accountScope="synthetic-account" />}
      </main>
      <MobileBottomNav role={role} hasCoach aiCoaching={params.has("ai")} />
    </div>
  );
}
createRoot(document.getElementById("root")).render(<Fixture />);
