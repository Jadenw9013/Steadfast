import { beforeEach, describe, expect, it, vi } from "vitest";
const capture = vi.hoisted(() => vi.fn());
vi.mock("@/lib/observability/report", () => ({ reportAnomaly: capture }));
import { POST } from "@/app/api/public/security/csp-report/route";
import nextConfig from "@/next.config";

describe("CSP public report boundary", () => {
  beforeEach(() => capture.mockClear());
  it("emits only closed metadata and samples repeated submissions", async () => {
    const request = () =>
      new Request("https://example.test/api/public/security/csp-report", {
        method: "POST",
        headers: { "content-type": "application/csp-report" },
        body: JSON.stringify({
          "csp-report": {
            "effective-directive": "connect-src",
            disposition: "report",
            "document-uri": "https://example.test/client/private?token=secret",
            "script-sample": "private health note",
            "blocked-uri": "https://secret.example",
          },
        }),
      });
    expect((await POST(request())).status).toBe(204);
    expect((await POST(request())).status).toBe(204);
    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture.mock.calls[0][1].context).toEqual({
      directive: "connect-src",
      disposition: "report",
    });
    expect(JSON.stringify(capture.mock.calls)).not.toMatch(/secret|health|token/);
  });
  it("rejects unsupported or oversized input without logging a body", async () => {
    const response = await POST(
      new Request("https://example.test/api/public/security/csp-report", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "x".repeat(16_385),
      })
    );
    expect(response.status).toBe(400);
    expect(capture).not.toHaveBeenCalled();
  });
  it("ignores cross-site submission without logging identity or URLs", async () => {
    const response = await POST(
      new Request("https://example.test/api/public/security/csp-report", {
        method: "POST",
        headers: { origin: "https://attacker.test" },
        body: "private",
      })
    );
    expect(response.status).toBe(204);
    expect(capture).not.toHaveBeenCalled();
  });
  it("reports script policy while enforcing only compatible base/object/frame boundaries", async () => {
    const entries = await nextConfig.headers!();
    const headers = entries[0].headers;
    expect(headers.find((h) => h.key === "Content-Security-Policy")?.value).toBe(
      "base-uri 'self'; object-src 'none'; frame-ancestors 'none'"
    );
    expect(headers.find((h) => h.key === "Content-Security-Policy-Report-Only")?.value).toContain(
      "report-uri /api/public/security/csp-report"
    );
    expect(await nextConfig.redirects!()).toContainEqual({
      source: "/coach",
      destination: "/account?redirect_url=%2Fcoach%2Fdashboard",
      permanent: false,
    });
  });
});
