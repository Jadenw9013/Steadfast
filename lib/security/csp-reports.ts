/** Browser reports are untrusted and can contain health data, URLs and script samples.
 * Only these closed enum values ever leave the request handler. */
const directives = new Set([
  "default-src",
  "script-src",
  "script-src-elem",
  "script-src-attr",
  "style-src",
  "style-src-elem",
  "style-src-attr",
  "font-src",
  "img-src",
  "connect-src",
  "frame-src",
  "frame-ancestors",
  "worker-src",
  "object-src",
  "base-uri",
  "form-action",
  "media-src",
  "manifest-src",
]);
export type CspSummary = { directive: string; disposition: "report" | "enforce" };

export function summarizeCspReports(input: unknown): CspSummary[] {
  const entries = Array.isArray(input) ? input.slice(0, 10) : [input];
  const summaries = new Map<string, CspSummary>();
  for (const entry of entries) {
    if (!entry || typeof entry !== "object") continue;
    const envelope = entry as Record<string, unknown>;
    const body =
      envelope["csp-report"] ?? (envelope.type === "csp-violation" ? envelope.body : null);
    if (!body || typeof body !== "object") continue;
    const report = body as Record<string, unknown>;
    const directive = report["effective-directive"] ?? report.effectiveDirective;
    const disposition = report.disposition;
    if (typeof directive !== "string" || !directives.has(directive)) continue;
    if (disposition !== "report" && disposition !== "enforce") continue;
    summaries.set(`${directive}:${disposition}`, { directive, disposition });
  }
  return [...summaries.values()];
}

/** Fixed-cardinality, per-process sampling; not a distributed abuse control. */
export function createCspSampler() {
  const lastSeen = new Map<string, number>();
  return (summary: CspSummary, now = Date.now()) => {
    if (!directives.has(summary.directive)) return false;
    if (summary.disposition !== "report" && summary.disposition !== "enforce") return false;
    const key = `${summary.directive}:${summary.disposition}`;
    const previous = lastSeen.get(key);
    if (previous !== undefined && now - previous < 60_000) return false;
    lastSeen.set(key, now);
    return true;
  };
}

export async function readBoundedReport(request: Request): Promise<unknown> {
  const limit = 16_384;
  const declared = Number(request.headers.get("content-length"));
  if (declared > limit) throw new Error("REPORT_TOO_LARGE");
  if (!request.body) return null;
  const reader = request.body.getReader();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const expiry = new Promise<never>((_, reject) => {
    timeout = setTimeout(() => {
      reject(new Error("REPORT_TIMEOUT"));
      void reader.cancel().catch(() => {});
    }, 2000);
  });
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await Promise.race([reader.read(), expiry]);
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        void reader.cancel().catch(() => {});
        throw new Error("REPORT_TOO_LARGE");
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return JSON.parse(new TextDecoder().decode(bytes));
  } finally {
    clearTimeout(timeout);
    reader.releaseLock();
  }
}
