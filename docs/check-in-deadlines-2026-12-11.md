# Early check-in deadline correction

For weekly and daily schedules, the scheduled local calendar day opens the
submission window at midnight. The configured time is the deadline. A Friday
05:30 submission for a Friday 08:00 schedule stays submitted (or reviewed)
after 08:00, through Thursday. At the next Friday, a new check-in is required.
Exactly midnight and exactly the deadline are included. A late submission on
the scheduled day also clears the outstanding status.

The previous calculation used the deadline as the start of the window and
required a strictly later submission. This caused early and exact-deadline
submissions to appear overdue. The shared cadence helper now separates the
local calendar boundary from the deadline and reconstructs each deadline in
the client's timezone, including daylight-saving offset changes.

The coach roster/profile, client dashboard, native status responses and
reminder cron all consume this helper. Existing check-in rows are sufficient;
there is no migration, backfill, new notification, or client resubmission.
The `nextDue` field retains its existing next-occurrence forecast contract,
including returning today's deadline before it passes. No DTO changes.

## Validation

- The new frozen-clock suite reproduced 16 failures on the unmodified helper.
- All 127 focused cadence/period tests passed after the fix, including early,
  exact-deadline and late submissions, daily/weekly rollover, positive and
  negative UTC offsets, and spring/fall daylight-saving changes.
- Production build and type-check passed. The build retains the two known
  generated-Prisma Edge-runtime warnings.
- Changed-file ESLint and new-test formatting passed; repository-wide lint
  retains the existing 13 errors and 64 warnings.
- The full default test suite passed: 2,342 tests across 151 files; 1,043
  opt-in tests were skipped. Two mocked-cron regressions verify that Friday's
  early submission suppresses Saturday reminders across all channels and that
  a previous-cycle submission still produces the expected overdue alerts.
- PostgreSQL suites were not run for this pure status-calculation change;
  database queries and schema are unchanged. No live notifications were sent.
- Graphify regeneration was attempted; the local Python module is unavailable.

## Scope and follow-up

The fix uses the schedule's existing client-local timezone and does not change
the coach's selected day/time. Thursday submissions belong to the preceding
Friday cycle; a future feature allowing earlier days must define that window
explicitly. Calendar-period status is separate from the legacy Monday-UTC
`weekOf` key.

Every-N-hour/day schedules and first-ever check-in scheduling retain their
existing behavior. Review found separate edge cases there, and native period
labels still derive from the forecast using fixed intervals; those should be
addressed separately with explicit period contracts rather than changing
their meaning in this Friday-check-in hotfix.

Release from the deployed main base only. Verify the production health release
after deployment. Rollback is a normal revert of this fix; no data rollback.
