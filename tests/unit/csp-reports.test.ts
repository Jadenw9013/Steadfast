import { describe, expect, it, vi } from "vitest";
import {
  createCspSampler,
  readBoundedReport,
  summarizeCspReports,
} from "@/lib/security/csp-reports";

describe("privacy-minimized CSP reporting", () => {
  it("retains only closed directive/disposition values from both browser formats", () => {
    const body = {
      effectiveDirective: "script-src-elem",
      disposition: "report",
      documentURL: "https://example.com/private/person?token=secret",
      sample: "private health notes",
    };
    expect(
      summarizeCspReports([
        { type: "csp-violation", body },
        { type: "csp-violation", body },
      ])
    ).toEqual([{ directive: "script-src-elem", disposition: "report" }]);
    expect(
      summarizeCspReports({
        "csp-report": {
          "effective-directive": "img-src",
          disposition: "enforce",
          "blocked-uri": "https://private.example",
        },
      })
    ).toEqual([{ directive: "img-src", disposition: "enforce" }]);
    expect(
      summarizeCspReports({
        "csp-report": { "effective-directive": "patient@example.com", disposition: "report" },
      })
    ).toEqual([]);
  });
  it("bounds sampling without keying on users, IPs, URLs or arbitrary input", () => {
    const sample = createCspSampler();
    const summary = { directive: "img-src", disposition: "report" as const };
    expect(sample(summary, 0)).toBe(true);
    expect(sample(summary, 59_999)).toBe(false);
    expect(sample(summary, 60_000)).toBe(true);
    expect(sample({ ...summary, directive: "arbitrary" }, 0)).toBe(false);
  });
  it("rejects oversized bodies even without a content-length header", async () => {
    await expect(
      readBoundedReport(
        new Request("http://localhost/report", { method: "POST", body: "x".repeat(16_385) })
      )
    ).rejects.toThrow("REPORT_TOO_LARGE");
  });
  it("times out a stalled body without retaining it", async () => {
    vi.useFakeTimers();
    try {
      const request = new Request("http://localhost/report", {
        method: "POST",
        body: new ReadableStream(),
        duplex: "half",
      } as RequestInit);
      const read = readBoundedReport(request);
      const check = expect(read).rejects.toThrow("REPORT_TIMEOUT");
      await vi.advanceTimersByTimeAsync(2000);
      await check;
    } finally {
      vi.useRealTimers();
    }
  });
});
