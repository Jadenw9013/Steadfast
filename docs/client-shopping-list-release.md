# Shopping-list release handoff

Status: implemented and tested; **not deployed or release-ready**.

## Isolated candidate

- Worktree: `/Users/jadenwong/Dev/Steadfast/wt/S-client-shopping-list-release`
- Branch: `team/S-client-shopping-list-release`
- Feature commit: `9a4e0c23979ca8bf1ca668e2455e8816fdc9a08b`
- Direct parent / verified remote main: `19038d140b85b8c9f0706995042f9945f93fd7dd`
- Only shopping-list code, tests and docs. No sprint-stack merge, migrations,
  activation or changes to the dirty shared checkout. This handoff is a subsequent
  documentation commit. The query uses main's existing `lockAiClient` API, without
  importing the unreleased sprint transaction helper.

## Main-based validation

- Exact locked dependencies installed; Prisma client generated from main's schema.
- Full default suite: **2,128 passed; 1,034 opt-in tests skipped**. Database
  integration tests were not run or claimed as passing.
- Focused shopping/navigation/client-plan suite: **38 passed**.
- Typecheck, new-file formatting and diff whitespace checks: passed.
- Scoped ESLint: zero errors; two existing unused-variable warnings in SimpleMealPlan.
- Normal production build with approved font-fetch network access compiled and
  passed TypeScript, then failed prerender because this isolated checkout has **no
  Clerk publishable key**. No environment files were copied or altered and no fake
  key was supplied. Existing Prisma Edge warnings remain.
- Earlier fixture-only browser preview passed at 390px/1280px: no horizontal
  overflow, check/reset/day selection and print contrast. This was not an
  authenticated production-account test.
- Desktop navigation says Shopping list. A prominent action appears above human
  plan tabs and on the AI plan surface. Mobile keeps five tabs and highlights Plan
  on the shopping page.

## Human release steps and blockers

1. Review only this candidate against its direct main parent. Do not merge the
   280-commit sprint stack or push the dirty shared checkout for this feature.
2. Supply the normal approved build environment through the existing human
   configuration workflow, then rerun the production build and required release
   gates. The missing configuration is a blocker, not a waived check.
3. Resolve the supported release path explicitly: `scripts/push-safe.sh` accepts
   only `hotfix/*` and `team/sprint-*`, not this `team/S-*` feature branch. The human
   release owner must choose the supported integration/release path for the reviewed
   commit. Do not rename merely to evade the allowlist or include unrelated sprint work.
4. Use the supported guarded release workflow after the build and gates pass. The
   technical agent push hook was exercised and returned:
   `BLOCKED: agents never push. Jaden reviews the branch and pushes it himself.`
   Do not disable the hook, change agent identity or use raw push to bypass this
   workflow. No remote write occurred.
5. After deployment, verify human food plans/day overrides, macro-only empty state,
   accepted AI meals, paused nutrition, mobile Plan navigation, copy and print.

Local logs: `/private/tmp/shopping-release-focused.log`,
`/private/tmp/shopping-release-tests.log`, `/private/tmp/shopping-release-build.log`.
These are local validation records, not deployment receipts.
