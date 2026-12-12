import { redirect } from "next/navigation";
import { getCurrentDbUser } from "@/lib/auth/roles";
import { NavBar } from "@/components/ui/nav-bar";
import { AppFooter } from "@/components/ui/app-footer";
import { MobileBottomNav } from "@/components/ui/mobile-bottom-nav";

export default async function CoachLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentDbUser({ allowInactive: true });

  if (user.activeRole !== "COACH") {
    redirect("/client");
  }
  if (user.isDeactivated) {
    redirect("/account-deletion-pending");
  }

  return (
    <div className="sf-app-shell">
      <NavBar role="coach" canSwitchRole={user.isCoach && user.isClient} />
      <main
        id="main-content"
        className="mx-auto max-w-7xl sf-app-main sf-shell-inline pt-6 sm:pt-8"
      >
        {children}
        <AppFooter />
      </main>
      <MobileBottomNav role="coach" />
    </div>
  );
}
