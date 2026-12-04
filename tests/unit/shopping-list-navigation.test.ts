import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
vi.mock("next/navigation", () => ({ usePathname: () => "/client/shopping-list" }));
import { ShoppingListLink } from "@/components/client/shopping-list-link";
import { MobileBottomNav } from "@/components/ui/mobile-bottom-nav";

describe("shopping list navigation", () => {
  it("offers a labeled 48px action without hiding it on mobile", () => {
    const html = renderToStaticMarkup(createElement(ShoppingListLink));
    expect(html).toContain('href="/client/shopping-list"');
    expect(html).toContain("Shopping list");
    expect(html).toContain("min-h-12");
    expect(html).not.toMatch(/class="[^"]*\bhidden\b/);
  });
  it("keeps shopping within the five-item Plan navigation for human and AI clients", () => {
    for (const aiCoaching of [false, true]) {
      const html = renderToStaticMarkup(
        createElement(MobileBottomNav, { role: "client", hasCoach: true, aiCoaching })
      );
      expect(html.match(/<a /g)).toHaveLength(5);
      expect(html).toMatch(/aria-label="Plan" aria-current="page"/);
    }
  });
});
