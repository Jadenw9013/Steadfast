"use client";

import { SignedIn, UserButton } from "@clerk/nextjs";
import Image from "next/image";
import Link from "next/link";
import { NavigationPending } from "./navigation-pending";
import { usePathname } from "next/navigation";
import { isNavigationActive } from "./navigation-sections";
import { RoleSwitcher } from "./role-switcher";

export function NavBar({
  role,
  canSwitchRole,
  hasCoach,
  aiCoaching,
}: {
  role: "coach" | "client";
  canSwitchRole?: boolean;
  hasCoach?: boolean;
  aiCoaching?: boolean;
}) {
  const pathname = usePathname();
  const maxWidth = role === "coach" ? "max-w-7xl" : "max-w-5xl";
  const homeHref = role === "coach" ? "/coach/dashboard" : "/client";

  const navLinks =
    role === "coach"
      ? [
          { href: "/coach/messages", label: "Messages" },
          { href: "/coach/more", label: "More" },
        ]
      : aiCoaching
        ? [
            { href: "/client/plan", label: "Plan" },
            { href: "/client/shopping-list", label: "Shopping list" },
            { href: "/client/ai-coach/reviews", label: "Reviews" },
            { href: "/client/profile", label: "Profile" },
          ]
        : [
            ...(!hasCoach ? [{ href: "/coaches", label: "Find a Coach" }] : []),
            { href: "/client/plan", label: "Plan" },
            { href: "/client/shopping-list", label: "Shopping list" },
            { href: "/client/messages", label: "Messages" },
            { href: "/client/profile", label: "Profile" },
          ];

  return (
    <header className="sf-app-nav sticky top-0 z-30 border-b">
      <div
        className={`mx-auto flex min-h-[64px] ${maxWidth} items-center justify-between sf-shell-inline`}
      >
        {/* Logo */}
        <Link
          href={homeHref}
          className="relative group flex min-h-12 min-w-12 shrink-0 items-center gap-2.5 rounded-xl"
          aria-label="Steadfast home"
        >
          <div className="relative h-7 w-7 shrink-0 ">
            <Image
              src="/brand/Steadfast_logo_pictoral.png"
              alt=""
              fill
              priority
              className="object-contain brightness-0 invert"
            />
          </div>
          <span className="hidden font-display text-[11px] font-bold uppercase tracking-[0.3em] text-zinc-200 xl:inline">
            Steadfast
          </span>
          <NavigationPending />
        </Link>

        {/* Right side */}
        <nav className="flex items-center gap-1 xl:gap-1.5" aria-label="Main navigation">
          {canSwitchRole && <RoleSwitcher currentRole={role} />}

          {/* Desktop nav links — hidden on mobile */}
          {navLinks.map((link) => {
            const active = isNavigationActive(pathname, link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`relative hidden min-h-12 items-center rounded-xl px-3 py-2 text-[13px] font-medium tracking-wide transition-all duration-150 xl:inline-flex ${
                  active
                    ? "bg-blue-500/15 text-blue-200 shadow-sm"
                    : "text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-200"
                }`}
                aria-current={active ? "page" : undefined}
              >
                {link.label}
                <NavigationPending />
              </Link>
            );
          })}

          {/* Client check-in CTA — desktop only (mobile handled by bottom nav) */}
          {role === "client" && (
            <Link
              href="/client/check-in"
              aria-current={isNavigationActive(pathname, "/client/check-in") ? "page" : undefined}
              className={`relative hidden min-h-12 items-center rounded-xl px-3 py-2 text-sm font-semibold transition-all active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/50 focus-visible:ring-offset-2 focus-visible:ring-offset-black xl:inline-flex ${
                isNavigationActive(pathname, "/client/check-in")
                  ? "bg-blue-600 text-white shadow-md shadow-blue-600/25"
                  : "bg-blue-600 text-white hover:bg-blue-500 shadow-sm shadow-blue-600/20"
              }`}
            >
              Check-In
              <NavigationPending />
            </Link>
          )}

          {/* Divider before avatar */}
          <div className="mx-1 hidden h-5 w-px bg-white/[0.08] xl:inline-flex" aria-hidden="true" />

          <SignedIn>
            <UserButton
              appearance={{
                elements: {
                  userButtonTrigger:
                    "flex min-h-[48px] min-w-[48px] items-center justify-center rounded-full",
                },
              }}
            />
          </SignedIn>
        </nav>
      </div>
    </header>
  );
}
