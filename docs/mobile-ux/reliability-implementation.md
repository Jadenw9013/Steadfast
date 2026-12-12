# Mobile interaction reliability implementation

Baseline: `75ce52f`. This slice addresses A01–A04, A13 and the intake/check-in/photo portions of A11/A14–A16/A19 from the December 11 mobile audit.

## Behavior

- Request intake saves immutable current snapshots in a serialized queue. The web page supplies a server-generated content revision; the action checks ownership, locks the parent/submission rows and rejects stale expected revisions before writing. No schema migration. `expectedRevision` is required and omission fails closed. Source search found only the revised web form calls this Server Action; no native caller exists. Old open tabs must reload after preserving their input. This is concurrency control, never authorization.
- Failed or conflicting saves retain local edits and show persistent retry guidance. Internal link navigation waits for the queued save; browser unload warns if still dirty. No health information is placed in local/session storage.
- Structured intake retains current-step edits when going Back, focuses the next question, warns before unsaved link/unload navigation, and recovers after rejected submission. It explicitly explains that completion is required to persist the questionnaire; it does not claim background OS termination recovery.
- Messages reconcile temporary/server IDs, retain failed outgoing text separately from newer composer drafts, preserve visible messages until DELETE acknowledgment, and show failure/retry feedback. Polling is bounded, single-flight and generation-aware. Fullscreen chat scrolls to new content only when near the bottom or after an own send.
- Adherence controls roll back on thrown and returned failures. Workout save/delete controls recover with preserved input and visible errors. Logging has a synchronous single-flight guard.
- Check-in confirmations use the shared AccessibleDialog primitive from the shell slice. Update success is now rendered and announced; submit buttons remain disabled after acknowledgment. Photo object URLs are allocated/revoked per file rather than on every render. Small controls in the owned screens have larger touch targets.

## Validation

- Focused unit tests: 14/14 passed (`mobile-draft-save`, `client-intake-revision`). Covers current snapshots, in-flight edits, failures/retry, idle/synchronous failure, revision canonicalization, poll/ack races, stale writes and ownership.
- Scoped ESLint: no errors; existing React Hook Form incompatible-library warning and two SimpleMealPlan unused-symbol warnings remain.
- `git diff --check`: passed.
- Standalone type-check: blocked only by the shared `components/ui/accessible-dialog` not yet integrated into this worktree; no other errors reported. Root must rerun after shell integration.
- Added opt-in real PostgreSQL `tests/integration/client-intake-revision.test.ts`: concurrent first creates, concurrent updates/delayed stale writes, foreign owner rejection. Not run here to avoid overlap with the root's database jobs. Run against its designated disposable DB.
- Full suite/build and authenticated/physical-device checks are owned by integrated QA; not claimed here.

## Limits to preserve in release notes

- A delivery timeout can be ambiguous; manual message retry asks users to check the conversation first. No automatic replay or unsupported exactly-once delivery claim.
- Native browser Back and OS tab termination cannot be guaranteed by beforeunload. Request-intake autosave persists acknowledged snapshots; structured intake/check-in warn about unsaved state but do not persist sensitive drafts to browser storage.
- A conflict does not automatically overwrite another session. Users retain edits and must review the latest answers before replacing them.
- HEIC conversion is not added. The accepted formats and 5 MB limit are stated explicitly; real iPhone upload/keyboard/VoiceOver validation remains necessary.
