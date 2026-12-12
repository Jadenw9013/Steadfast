import { reportAnomaly } from "@/lib/observability/report";
import {
  createCspSampler,
  readBoundedReport,
  summarizeCspReports,
} from "@/lib/security/csp-reports";

const sample = createCspSampler();

export async function POST(request: Request) {
  // Cross-site submissions are unnecessary; Origin/Fetch Metadata are not authentication.
  const origin = request.headers.get("origin");
  if (
    request.headers.get("sec-fetch-site") === "cross-site" ||
    (origin && origin !== new URL(request.url).origin)
  ) {
    return new Response(null, { status: 204 });
  }
  const type = request.headers.get("content-type")?.split(";")[0].trim();
  if (
    !["application/csp-report", "application/reports+json", "application/json"].includes(type ?? "")
  ) {
    return new Response(null, { status: 415 });
  }
  try {
    for (const summary of summarizeCspReports(await readBoundedReport(request))) {
      if (!sample(summary)) continue;
      reportAnomaly("sf.security.csp_violation", {
        route: "/api/public/security/csp-report",
        method: "POST",
        context: summary,
        allow: ["directive", "disposition"],
      });
    }
  } catch {
    // Invalid/oversized/slow untrusted reports are discarded without logging their body.
    return new Response(null, { status: 400 });
  }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
