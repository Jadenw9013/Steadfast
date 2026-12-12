"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AppButton } from "@/components/ui/app-button";

export function ContinueInRole({
  role,
  destination,
}: {
  role: "COACH" | "CLIENT";
  destination: string;
}) {
  const router = useRouter();
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function proceed() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError("");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch("/api/switch-role", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("SWITCH_FAILED");
      router.replace(destination);
      router.refresh();
    } catch {
      setError("We couldn’t confirm the view switch. Please try again to open your notification.");
    } finally {
      clearTimeout(timeout);
      inFlight.current = false;
      setPending(false);
    }
  }
  return (
    <section className="w-full max-w-lg space-y-4 rounded-2xl border border-white/10 bg-zinc-900 p-6">
      <h1 className="text-xl font-semibold">Open your notification</h1>
      <p className="text-sm leading-relaxed text-zinc-300">
        This link belongs to your {role === "COACH" ? "coach" : "client"} view. Switch views to
        continue to the original destination.
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
      <AppButton
        variant="primary"
        pending={pending}
        pendingLabel="Opening notification…"
        onClick={proceed}
      >
        Switch to {role === "COACH" ? "Coach" : "Client"} and continue
      </AppButton>
      <Link href="/account" className="sf-action">
        Stay in this view
      </Link>
    </section>
  );
}
