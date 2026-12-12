import Link from "next/link";
import { ContinueInRole } from "@/components/notifications/continue-in-role";
import { notificationEntry } from "@/lib/notifications/email-destination";
import { redirect, unstable_rethrow } from "next/navigation";
import { getCurrentDbUser } from "@/lib/auth/roles";
import { accountHome } from "@/lib/auth/entry";
import { reportServerError } from "@/lib/observability/report";

export default async function AccountPage({
  searchParams,
}: { searchParams?: Promise<Record<string, string | string[] | undefined>> } = {}) {
  let user;
  try {
    user = await getCurrentDbUser({ allowInactive: true });
  } catch (error) {
    unstable_rethrow(error);
    reportServerError("sf.auth.account_entry_failed", error, { route: "/account", method: "GET" });
    throw new Error("We couldn't open your account. Please try signing in again.");
  }
  const entry = notificationEntry(user, (await searchParams)?.redirect_url);
  if (entry.kind === "open") redirect(entry.destination);
  if (entry.kind === "switch")
    return (
      <main
        id="main-content"
        className="sf-app-shell flex min-h-dvh items-center justify-center px-4 py-8"
      >
        <ContinueInRole role={entry.role} destination={entry.destination} />
      </main>
    );
  if (entry.kind === "unavailable")
    return (
      <main
        id="main-content"
        className="sf-app-shell flex min-h-dvh items-center justify-center px-4 py-8"
      >
        <section className="max-w-lg space-y-4 rounded-2xl border border-white/10 bg-zinc-900 p-6">
          <h1 className="text-xl font-semibold">This link belongs to another account view</h1>
          <p className="text-sm text-zinc-300">
            Use the account that received this notification, or return to your current workspace.
          </p>
          <Link href="/account" className="sf-action">
            Return to my account
          </Link>
        </section>
      </main>
    );
  redirect(accountHome(user));
}
