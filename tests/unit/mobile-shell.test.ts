import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { navigationSection, isNavigationActive } from "@/components/ui/navigation-sections";
import { AppButton, IconButton } from "@/components/ui/app-button";
import { AccessibleDialog } from "@/components/ui/accessible-dialog";

const state = vi.hoisted(() => ({ pathname: "/client" }));
vi.mock("next/navigation", () => ({ usePathname: () => state.pathname }));
vi.mock("@clerk/nextjs", () => ({
  SignedIn: ({ children }: { children: React.ReactNode }) => children,
  UserButton: () => null,
}));
vi.mock("@/components/ui/role-switcher", () => ({ RoleSwitcher: () => null }));
import { NavBar } from "@/components/ui/nav-bar";
import { MobileBottomNav } from "@/components/ui/mobile-bottom-nav";

describe("mobile section ownership", () => {
  it.each([
    ["/client", "/client"],
    ["/client/plan", "/client/plan"],
    ["/client/meal-plan", "/client/plan"],
    ["/client/training", "/client/plan"],
    ["/client/shopping-list", "/client/plan"],
    ["/client/ai-coach/preparation", "/client/plan"],
    ["/client/ai-coach/intake", "/client/plan"],
    ["/client/ai-coach/settings", "/client/profile"],
    ["/client/ai-coach/reviews/123", "/client/ai-coach/reviews"],
    ["/client/check-ins/123", "/client/check-in"],
    ["/coach/clients/123", "/coach/dashboard"],
  ])("maps %s to %s", (path, section) => {
    expect(navigationSection(path)).toBe(section);
  });
  it("does not match sibling prefixes accidentally", () => {
    expect(isNavigationActive("/client/messages-other", "/client/messages")).toBe(false);
    expect(isNavigationActive("/client/meal-plan-archive", "/client/plan")).toBe(false);
  });
  it("keeps exactly one compact destination selected on nested AI routes", () => {
    for (const pathname of [
      "/client/ai-coach/preparation",
      "/client/ai-coach/settings",
      "/client/ai-coach/reviews",
      "/client/meal-plan",
    ]) {
      state.pathname = pathname;
      const html = renderToStaticMarkup(
        createElement(MobileBottomNav, { role: "client", aiCoaching: true })
      );
      expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    }
  });
  it("does not duplicate Check-In in the AI desktop header", () => {
    state.pathname = "/client/check-in";
    const html = renderToStaticMarkup(
      createElement(NavBar, { role: "client", aiCoaching: true, canSwitchRole: true })
    );
    expect(html.match(/href="\/client\/check-in"/g)).toHaveLength(1);
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
  });
});

describe("shared action and dialog semantics", () => {
  it("blocks repeat activation and labels the actual pending action", () => {
    const html = renderToStaticMarkup(
      createElement(AppButton, {
        pending: true,
        pendingLabel: "Saving profile…",
        variant: "primary",
      })
    );
    expect(html).toContain('disabled=""');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("Saving profile…");
    expect(html).not.toContain(">Save<");
  });
  it("provides a native closed modal with a labeled, disabled close control during saving", () => {
    const html = renderToStaticMarkup(
      createElement(AccessibleDialog, {
        open: false,
        onClose: vi.fn(),
        title: "Edit profile",
        closeDisabled: true,
      })
    );
    expect(html).toContain("<dialog");
    expect(html).not.toMatch(/<dialog[^>]* open/);
    expect(html).toContain("aria-labelledby=");
    expect(html).toContain('aria-label="Close dialog"');
    expect(html).toContain('disabled=""');
  });
  it("retains explicit icon button labels", () => {
    expect(
      renderToStaticMarkup(createElement(IconButton, { "aria-label": "Show help" }, "?"))
    ).toContain('aria-label="Show help"');
  });
});
