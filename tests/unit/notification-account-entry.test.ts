import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
const mocks = vi.hoisted(() => ({ user: vi.fn(), auth: vi.fn(), signIn: vi.fn() }));
vi.mock("@/lib/auth/roles", () => ({ getCurrentDbUser: mocks.user }));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@clerk/nextjs", () => ({ SignIn: mocks.signIn, SignUp: vi.fn() }));
vi.mock("@clerk/themes", () => ({ dark: {} }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/observability/report", () => ({ reportServerError: vi.fn() }));
vi.mock("next/image", () => ({ default: () => null }));
import AccountPage from "@/app/account/page";
import SignInPage from "@/app/sign-in/[[...sign-in]]/page";
import { emailLink } from "@/lib/email/urls";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("APP_URL", "https://steadfast-coaching.com");
  mocks.user.mockResolvedValue({
    id: "synthetic",
    activeRole: "CLIENT",
    isClient: true,
    isCoach: true,
    isDeactivated: false,
  });
  mocks.auth.mockResolvedValue({ userId: null });
  mocks.signIn.mockReturnValue(null);
});
afterEach(() => vi.unstubAllEnvs());

describe("notification account entry", () => {
  const destination = "/coach/clients/synthetic-client/messages";
  it("preserves the gateway through signed-out combined authentication", async () => {
    const url = new URL(emailLink(destination));
    const returnTo = url.pathname + url.search;
    renderToStaticMarkup(
      await SignInPage({ searchParams: Promise.resolve({ redirect_url: returnTo }) })
    );
    expect(mocks.signIn.mock.calls[0][0]).toMatchObject({
      forceRedirectUrl: returnTo,
      signUpForceRedirectUrl: returnTo,
    });
  });
  it("renders an explicit switch and performs no fetch while reading a dual-role link", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    const page = await AccountPage({
      searchParams: Promise.resolve({ redirect_url: destination }),
    });
    const html = renderToStaticMarkup(page);
    expect(html).toContain("Switch to Coach and continue");
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockRestore();
  });
  it("opens the exact thread when already in the matching view", async () => {
    mocks.user.mockResolvedValue({
      activeRole: "COACH",
      isCoach: true,
      isClient: true,
      isDeactivated: false,
    });
    await expect(
      AccountPage({ searchParams: Promise.resolve({ redirect_url: destination }) })
    ).rejects.toThrow(`REDIRECT:${destination}`);
  });
  it("does not grant a missing role or redirect to an external origin", async () => {
    mocks.user.mockResolvedValue({
      activeRole: "CLIENT",
      isCoach: false,
      isClient: true,
      isDeactivated: false,
    });
    expect(
      renderToStaticMarkup(
        await AccountPage({ searchParams: Promise.resolve({ redirect_url: destination }) })
      )
    ).toContain("another account view");
    await expect(
      AccountPage({ searchParams: Promise.resolve({ redirect_url: "https://evil.test/client" }) })
    ).rejects.toThrow("REDIRECT:/client");
  });
  it("preserves deactivation routing even for a valid deep link", async () => {
    mocks.user.mockResolvedValue({
      activeRole: "COACH",
      isCoach: true,
      isClient: true,
      isDeactivated: true,
    });
    await expect(
      AccountPage({ searchParams: Promise.resolve({ redirect_url: destination }) })
    ).rejects.toThrow("REDIRECT:/account-deletion-pending");
  });
});
