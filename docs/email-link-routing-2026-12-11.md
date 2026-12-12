# Email destination repair

Client-message emails previously pointed to `/coach`, which has no page. Both web Server Action and
REST writer now use `messageEmailDestination` to target the existing, ownership-checked
`/coach/clients/[clientId]/messages` screen. Coach-to-client messages continue to `/client/messages`.
Existing message permissions and email preference checks are unchanged.

All 19 central templates with links use `lib/email/urls.ts`. Empty configuration falls back to the
canonical Steadfast HTTPS origin; trailing slashes normalize. APP_URL, then NEXT_PUBLIC_APP_URL,
are configuration authorities, never request Host headers or user-supplied origins. Reject foreign
origins, protocol-relative URLs, credentials, backslashes, encoded path tricks and unsupported routes.
Activation and signature template callers pass relative destinations so their separate environment selection cannot conflict with the canonical origin. Intake action callers receive the same minimal substitution during integration. The team-invite action returns a shareable token and sends no email. Token invite/intake/signature URLs retain their tokens and query strings. No token is redeemed by
following the notification gateway. Direct client-invite sending and both intake-completion notifications
also use the helper; intake notices now include a usable text link rather than an undefined-host HTML
link. IntakePacket submissions target their owned lead review (the prospect may not yet be an assigned client); ClientIntake submissions target the existing client profile. The two account-deletion notification emails contain no links and are unchanged.

Protected links go through `/account?redirect_url=...`. Existing Clerk entry already preserves this
allowlisted return path through sign-in/sign-up. Account entry validates the nested destination again,
respects deactivation, and either opens the requested screen or offers an explicit role-switch button
for a dual-role account. A GET never changes roles. The existing PATCH switch-role endpoint continues
to authorize membership; target routes still perform ownership/provider checks. Wrong-role-only accounts
receive an explanation without a permission grant. Root integration adds the exact legacy `/coach`
redirect to this same gateway for previously sent valid-host links; this worktree does not edit next.config.

Destination inventory: request inbox→coach leads; approval→sign-in; waitlist/decline→coaches;
connected/welcome/reviewed→client Home; reminder/overdue→check-in; submitted→coach dashboard;
meal update→meal-plan; message→owned thread; testimonial→marketplace profile; forms→tokenized intake/sign;
signed forms→lead; submitted forms→lead review; invites→tokenized invite (including team token support).

Tests cover the 19 central template CTAs under server-only, public-only, differing configured origins, blank server configuration, and padded/trailing-slash configuration; malformed origins/paths, token preservation, signed-out
return flow, explicit dual-role continuation, deactivation, legacy target normalization, actual
web/REST writer email parity and preference gating. All senders are mocked; no real email, production
account or database was used. Real email delivery/provider tracking and physical mail-app sign-in remain
post-deployment smoke checks. Already-sent links with a missing or incorrect host cannot be repaired by
an application redirect; resend them with the corrected generator when needed.
