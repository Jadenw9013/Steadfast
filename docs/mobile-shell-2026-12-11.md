# Mobile shell and interaction repair

Scope: mobile UX audit A05/A06/A11/A12/A14/A17/A18, shared error recovery, profile/leave-coach
sheets and shopping continuity. No schema, auth/provider, plan quantities, feature gates or clinical changes.

The application shell owns safe areas and navigation clearance. The compact bar stays visible below
1280px, including landscape/tablet widths. Nested plan/training/shopping/AI routes retain their section.
The desktop AI header no longer repeats Check-In. Links expose request-scoped pending feedback through
Next.js Link status; buttons keep visible focus and pressed states. Role-switch failure is visible and
retryable, with a bounded request and single-flight guard; raw response/error content is not rendered.

Native dialogs replace the clipped plan help popup and profile/leave-coach overlays. Closing is blocked
while writes are pending, fields have labels, and backend exceptions are not exposed. Error boundaries
provide retry and home navigation, without implying an interrupted write failed or succeeded.

Shopping now retains separate check sets when changing days within the mounted page and removes duplicate
branding in its title. The combined Plan page uses its nutrition component's one shopping action. Refresh
and departure still clear checks, as the UI explains. Durable persistence is deliberately deferred:
the current source has no authenticated draft/persistence service or shared logout purge. A future
server-backed design should bind only check IDs to account, immutable plan revision and period; invalidate
on plan/provider change and support explicit reset. Do not persist health/food descriptions in localStorage
or cache authenticated plan responses merely for continuity. Copy/print remain available; portion
aggregation and raw/cooked distinctions are unchanged.

Validation in this worktree: scoped unit tests, typecheck, changed-file lint/format/diff. Root integration
owns exact-revision mobile browser evidence and the production build. Physical device testing is not
claimed by source/unit checks. Existing mobile rem scaling is retained; redesigning the typography across
unmigrated screens requires comparative screenshots, rather than shrinking text to fit.
