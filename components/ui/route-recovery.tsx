"use client";

import Link from "next/link";
import { AppButton } from "./app-button";

export function RouteRecovery({ reset, home }: { reset: () => void; home: string }) {
  return (
    <section
      role="alert"
      className="mx-auto max-w-lg space-y-4 rounded-2xl border border-white/10 bg-zinc-900 p-6"
    >
      <h1 className="text-xl font-semibold">This screen couldn’t load</h1>
      <p className="text-sm leading-relaxed text-zinc-300">
        Try loading it again. If you were saving a change, check its status before submitting it
        again.
      </p>
      <div className="flex flex-wrap gap-3">
        <AppButton variant="primary" onClick={reset}>
          Try again
        </AppButton>
        <Link href={home} className="sf-action">
          Return home
        </Link>
      </div>
    </section>
  );
}
