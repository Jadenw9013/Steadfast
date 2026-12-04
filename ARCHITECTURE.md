# Steadfast Web — Project Architecture & Context

> **Last updated:** 2026-09-18  
> **Purpose:** Reference document for AI tools, code reviews, and onboarding. Describes the project structure, tech stack, conventions, and data flow for the Next.js web application.

---

## Tech Stack

| Layer | Technology | Version |
|---|---|---|
| **Framework** | Next.js (App Router) | 16.1 |
| **Language** | TypeScript | 5.x |
| **UI** | React | 19.2 |
| **Styling** | Tailwind CSS v4 | via `@tailwindcss/postcss` |
| **Auth** | Clerk (`@clerk/nextjs`) | v6 |
| **Database** | PostgreSQL (Neon) | Pooled connections |
| **ORM** | Prisma | v7 with `@prisma/adapter-pg` |
| **Storage** | Supabase (private buckets) | Server-signed URLs |
| **Forms** | React Hook Form + Zod v4 | — |
| **Charts** | Recharts | v3 |
| **Email** | Resend | v6 |
| **SMS** | Twilio | v5 |
| **Push** | APNs (server-side via `jsonwebtoken`) | Token-based |
| **AI / OCR** | Google Cloud Vision + OpenAI | Server-side only |
| **PDF** | `@react-pdf/renderer` | v4 |
| **Drag & Drop** | `@dnd-kit` | v6/v10 |
| **Deploy** | Vercel | Production |
| **Analytics** | Vercel Analytics + Speed Insights | — |
| **Testing** | Vitest (unit/smoke) + Playwright (e2e) | — |

---

## Build & Dev

```bash
pnpm dev                 # Start dev server (localhost:3000)
pnpm build               # Production build
pnpm lint                # ESLint
pnpm test                # Vitest (unit + smoke)
pnpm run test:smoke      # Smoke tests (SMOKE=1)
pnpm run release-check   # build + lint + secret/localhost/console.log scans (release.sh) — does not run tests
```

### Schema Change Workflow

```bash
# 1. Edit prisma/schema.prisma
# 2. Generate migration SQL from live DB diff:
npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script
# 3. Create migration dir + SQL file under prisma/migrations/
# 4. Apply:
npx prisma migrate deploy
npx prisma generate
```

> **Note:** `prisma migrate dev` may fail due to Neon shadow database issues. Use the diff approach above.

---

## Project Structure

```
Steadfast/
├── proxy.ts                           # Auth middleware (Next.js 16 convention, replaces middleware.ts)
├── instrumentation.ts                 # Next server error hook → shared observability pipeline
├── next.config.ts                     # Next.js config (Supabase image domains)
├── vercel.json                        # Cron job definitions
├── release.sh                         # Pre-deploy release gate script
├── prisma.config.ts                   # Prisma env loader (dotenv → .env.local)
├── package.json                       # Dependencies & scripts
├── tsconfig.json                      # TypeScript config (@/* path alias)
├── vitest.config.ts                   # Test runner config
├── eslint.config.mjs                  # ESLint config
├── postcss.config.mjs                 # PostCSS → Tailwind v4
│
├── prisma/
│   ├── schema.prisma                  # Data model (~1095 lines, 40+ models)
│   ├── seed.ts                        # DB seeder
│   └── migrations/                    # SQL migration history
│
├── app/                               # Next.js App Router
│   ├── layout.tsx                     # Root layout (ClerkProvider, fonts, Footer, Analytics)
│   ├── page.tsx                       # Landing page (public)
│   ├── globals.css                    # Global styles + Tailwind v4 theme
│   ├── loading.tsx                    # Root loading state
│   │
│   ├── sign-in/[[...sign-in]]/        # Clerk sign-in page
│   ├── sign-up/[[...sign-up]]/        # Clerk sign-up page
│   ├── dashboard/                     # Auth'd redirect router (→ /coach or /client)
│   ├── account-deletion-pending/      # Deactivated account holding page
│   │
│   ├── coach/                         # ── Coach routes (layout: NavBar + MobileBottomNav) ──
│   │   ├── layout.tsx                 # Role gate (redirects non-coaches → /client)
│   │   ├── dashboard/                 # Coach dashboard (client roster overview)
│   │   ├── clients/
│   │   │   ├── page.tsx               # Client list
│   │   │   ├── invite/                # Invite client flow
│   │   │   └── [clientId]/
│   │   │       ├── page.tsx           # Client detail workspace
│   │   │       ├── messages/          # Coach ↔ Client DM thread
│   │   │       ├── import/            # Meal plan import (OCR → AI → draft)
│   │   │       ├── import-training/   # Workout import (OCR → AI → draft)
│   │   │       └── review/[weekStartDate]/  # Weekly check-in review workspace
│   │   ├── leads/
│   │   │   ├── page.tsx               # Leads pipeline board
│   │   │   └── [requestId]/           # Lead detail + actions + intake review
│   │   ├── messages/                  # Coach inbox (all client threads)
│   │   ├── marketplace/profile/       # Coach marketplace profile editor
│   │   ├── templates/
│   │   │   ├── page.tsx               # Template library hub
│   │   │   ├── meal-plans/            # Meal plan templates
│   │   │   ├── workouts/              # Workout templates
│   │   │   ├── import/                # Template import
│   │   │   ├── [templateId]/          # Template detail/editor
│   │   │   └── onboarding/            # Onboarding templates (intake, documents)
│   │   ├── settings/
│   │   │   ├── page.tsx               # Coach settings
│   │   │   └── check-in-form/         # Check-in template builder
│   │   ├── more/                      # More hub (profile, settings, legal links)
│   │   └── onboarding/                # Coach first-time setup
│   │
│   ├── client/                        # ── Client routes (layout: NavBar + MobileBottomNav) ──
│   │   ├── layout.tsx                 # Role gate + onboarding enforcement
│   │   ├── page.tsx                   # Client home dashboard
│   │   ├── plan/                      # Plan tab (meal plan + training toggle)
│   │   ├── meal-plan/                 # Meal plan detail view
│   │   ├── training/                  # Training program detail view
│   │   ├── check-in/                  # Check-in submission form
│   │   ├── check-ins/                 # Check-in history
│   │   ├── messages/                  # Client ↔ Coach DM thread
│   │   ├── profile/                   # Client profile editor
│   │   ├── settings/                  # Client settings (notifications, danger zone)
│   │   ├── intake/                    # Client intake questionnaire
│   │   ├── coach/                     # Client's view of their coach
│   │   └── saved-coaches/             # Saved coaches from marketplace
│   │
│   ├── coaches/                       # ── Public marketplace ──
│   │   ├── page.tsx                   # Browse coaches (public, filterable)
│   │   └── [slug]/
│   │       ├── page.tsx               # Public coach profile page
│   │       └── request/               # Coaching request form
│   │
│   ├── onboarding/                    # ── Onboarding flows ──
│   │   ├── page.tsx                   # Client onboarding questionnaire
│   │   ├── intake/[token]/            # Token-gated intake packet
│   │   └── sign/[token]/              # Document signature flow
│   │
│   ├── invite/
│   │   ├── [token]/                   # Client invite acceptance
│   │   └── team/[token]/              # Team invite acceptance
│   │
│   ├── actions/                       # ── Server Actions (34 files) ──
│   │   ├── account-deletion.ts        # Account deletion request/cancel
│   │   ├── adherence.ts               # Daily meal/workout tracking
│   │   ├── check-in.ts                # Check-in CRUD
│   │   ├── check-in-templates.ts      # Custom check-in form templates
│   │   ├── coaching-requests.ts       # Leads pipeline mutations (~39KB, largest action file)
│   │   ├── intake.ts                  # Intake packet CRUD + submission
│   │   ├── meal-plans.ts              # Meal plan save/publish/duplicate
│   │   ├── messages.ts                # Send/edit/delete messages
│   │   ├── marketplace.ts             # Coach profile publish/update
│   │   ├── training-programs.ts       # Training program save/publish
│   │   ├── training-templates.ts      # Training template CRUD
│   │   ├── teams.ts                   # Team management
│   │   ├── testimonials.ts            # Review submission/moderation
│   │   ├── notification-preferences.ts # SMS/email/push settings
│   │   ├── signature.ts               # Document e-signatures
│   │   ├── ... (20 more)              # See full listing in app/actions/
│   │
│   ├── api/                           # ── API Routes (83 route files) ──
│   │   ├── me/                        # User identity & preferences
│   │   ├── client/                    # Client-facing REST (home, checkin, meal-plan, training)
│   │   ├── coach/                     # Coach-facing REST (clients, leads, templates, profile)
│   │   ├── messages/                  # Messaging REST
│   │   ├── mealplans/                 # Meal plan import pipeline (upload, OCR, parse, draft)
│   │   ├── workout-import/            # Workout import pipeline
│   │   ├── intake/                    # Intake packet API
│   │   ├── public/                    # Unauthenticated marketplace API
│   │   ├── webhooks/clerk/            # Clerk user sync webhook
│   │   ├── cron/                      # Vercel cron jobs
│   │   │   ├── checkin-reminders/     # Daily reminder dispatch (19:00 UTC)
│   │   │   └── purge-deleted-accounts/ # Account deletion purge
│   │   └── dev/                       # Dev-only test endpoints (SMS smoke)
│   │
│   ├── generated/prisma/             # Auto-generated Prisma client
│   │
│   ├── about/                        # About page
│   ├── privacy/                      # Privacy policy
│   ├── terms/                        # Terms of service
│   └── sms-policy/                   # SMS/messaging policy
│
├── components/                        # ── React Components ──
│   ├── ui/                            # Shared UI primitives
│   │   ├── nav-bar.tsx                # Top navigation bar (role-aware)
│   │   ├── mobile-bottom-nav.tsx      # Mobile bottom tab bar
│   │   ├── role-switcher.tsx          # Coach ↔ Client role toggle
│   │   ├── sf-surface-card.tsx        # Glass surface card component
│   │   ├── sf-glass-card.tsx          # Frosted glass card
│   │   ├── sf-section-label.tsx       # Section label component
│   │   ├── export-pdf-button.tsx      # PDF export trigger
│   │   ├── theme-provider.tsx         # Theme context provider
│   │   ├── reveal.tsx                 # Scroll-reveal animation wrapper
│   │   ├── toggle.tsx                 # Toggle switch
│   │   ├── weight-sparkline.tsx       # Inline weight sparkline
│   │   ├── TeamBadge.tsx              # Team badge display
│   │   └── landing-theme-toggle.tsx   # Landing page theme toggle
│   │
│   ├── coach/                         # Coach-specific components
│   │   ├── meal-plan/                 # V2 meal plan editor tree
│   │   │   ├── meal-plan-editor-v2.tsx # Main editor (MealGroup[] state)
│   │   │   ├── meal-card.tsx           # Individual meal section
│   │   │   ├── food-row.tsx            # Food item row with inline editing
│   │   │   ├── food-search-dropdown.tsx # Food library autocomplete
│   │   │   ├── portion-editor.tsx      # Quantity/unit editor
│   │   │   ├── macro-toggle.tsx        # Show/hide macro columns
│   │   │   ├── meal-plan-actions.tsx   # Save/publish/duplicate actions
│   │   │   ├── ai-plan-assistant.tsx   # AI plan modification chat
│   │   │   ├── ai-thinking-animation.tsx # AI loading animation
│   │   │   └── plan-extras-display.tsx # Supplements/day overrides/rules
│   │   ├── meal-plan-import/          # OCR import flow
│   │   │   ├── import-flow.tsx         # Multi-step import wizard
│   │   │   ├── upload-step.tsx         # File upload step
│   │   │   ├── paste-text-step.tsx     # Text paste alternative
│   │   │   ├── processing-indicator.tsx # OCR processing state
│   │   │   └── draft-review.tsx        # AI draft review/edit
│   │   ├── training/                  # Training program components
│   │   │   ├── training-program-editor.tsx # Full program editor
│   │   │   ├── training-day-card.tsx   # Individual day editor
│   │   │   ├── block-card.tsx          # Exercise block card
│   │   │   ├── training-program-actions.tsx # Save/publish actions
│   │   │   ├── template-editor.tsx     # Template editor
│   │   │   └── create-template-button.tsx # Create template trigger
│   │   ├── training-import/           # Workout import flow (mirrors meal-plan-import)
│   │   ├── review/                    # Check-in review components
│   │   │   ├── check-in-summary.tsx   # Check-in metrics display
│   │   │   ├── mark-reviewed-button.tsx # Mark as reviewed action
│   │   │   └── photo-lightbox.tsx     # Full-screen photo viewer
│   │   ├── inbox/                     # Dashboard inbox
│   │   │   ├── coach-inbox.tsx        # Inbox list with filters
│   │   │   └── inbox-client-card.tsx  # Client status card
│   │   ├── marketplace/               # Marketplace profile components
│   │   │   ├── profile-form.tsx       # Coach profile editor form
│   │   │   ├── portfolio-manager.tsx  # Portfolio CRUD
│   │   │   ├── marketplace-stats.tsx  # Profile analytics
│   │   │   ├── profile-completion.tsx # Completion checklist
│   │   │   ├── visibility-guide.tsx   # Publishing guide
│   │   │   ├── share-link-card.tsx    # Shareable profile link
│   │   │   └── share-profile-button.tsx # Share CTA
│   │   ├── intake/                    # Coach intake review components
│   │   ├── client-workspace/          # Client detail tabs
│   │   ├── clients/                   # Client list components
│   │   ├── settings/                  # Coach settings components
│   │   ├── onboarding/                # Coach onboarding editor
│   │   └── ... (misc: add-lead, cadence-editor, coach-notes, etc.)
│   │
│   ├── client/                        # Client-specific components
│   │   ├── plan-tab.tsx               # Plan view (meal plan + training toggle)
│   │   ├── simple-meal-plan.tsx       # Client plan shell (T-802a) — both modes, one screen
│   │   ├── macro-plan-view.tsx        # MacroMealList — macro-mode meal list (mounted by the shell)
│   │   ├── daily-totals-card.tsx      # DailyTotalsCard / MacroStackedBar — shared totals card
│   │   ├── training-program.tsx       # Read-only training program
│   │   ├── today-adherence.tsx        # Daily meal/workout check-offs
│   │   ├── status-card.tsx            # Check-in status card
│   │   ├── recent-check-ins.tsx       # Check-in history list
│   │   ├── weight-trend-chart.tsx     # Weight history chart
│   │   ├── my-requests-card.tsx       # Marketplace request status
│   │   ├── testimonial-prompt.tsx     # Testimonial request prompt
│   │   ├── testimonial-form.tsx       # Review submission form
│   │   ├── notification-settings.tsx  # Notification preferences
│   │   ├── intake/                    # Client intake form components
│   │   ├── onboarding/                # Client onboarding questionnaire
│   │   └── ... (misc: leave-coach, delete-check-in, etc.)
│   │
│   ├── coaches/                       # Marketplace components
│   │   ├── request-form.tsx           # Coaching request submission form
│   │   └── waitlist-form.tsx          # Waitlist form
│   │
│   ├── public/                        # Public-facing components
│   │   ├── coach-filters.tsx          # Marketplace filter bar
│   │   ├── rating-summary.tsx         # Star rating display
│   │   ├── testimonial-card.tsx       # Testimonial display card
│   │   └── save-coach-button.tsx      # Save/bookmark coach
│   │
│   ├── messages/                      # Shared messaging
│   │   └── message-thread.tsx         # Chat thread (used by both roles)
│   │
│   ├── charts/                        # Chart components
│   ├── check-in/                      # Check-in form components
│   ├── profile/                       # Profile photo/banner upload
│   ├── shared/                        # Shared components
│   │   └── delete-account-section.tsx # Account deletion UI
│   └── footer.tsx                     # Site footer
│
├── lib/                               # ── Server-side Libraries ──
│   ├── db.ts                          # Prisma client singleton (PrismaPg adapter + Proxy)
│   ├── auth/
│   │   └── roles.ts                   # getCurrentDbUser(), checkRole(), JIT user creation
│   ├── queries/                       # Server-only data fetching (20 files)
│   │   ├── meal-plans.ts              # Meal plan queries
│   │   ├── training-programs.ts       # Training program queries
│   │   ├── check-ins.ts               # Check-in queries
│   │   ├── messages.ts                # Message queries
│   │   ├── marketplace.ts             # Coach marketplace listings
│   │   ├── testimonials.ts            # Testimonial queries
│   │   ├── adherence.ts               # Daily adherence queries
│   │   ├── intake.ts                  # Intake packet queries
│   │   └── ... (12 more)
│   ├── coach-client/
│   │   ├── end-relationship.ts        # T-2058: the one CoachClient teardown (removeClient, leaveCoach, DELETE /api/coach/clients/[clientId])
│   │   ├── episodes.ts                # T-2060: open/close the CoachClientEpisode in the caller's CoachClient create/delete transaction
│   │   └── plan-visibility.ts         # T-2060: the client plan visibility rule (episodes + authorship) and its shared where-fragment
│   ├── intake/
│   │   ├── completion.ts              # Shared intake answer merge + completeness rule (REST + action)
│   │   └── notify-completion.ts       # T-2060: intake completion email to the client's current human coach
│   ├── ocr/
│   │   └── google-vision.ts           # Google Cloud Vision OCR extraction
│   ├── llm/
│   │   ├── parse-meal-plan.ts         # OpenAI: raw text → structured meal plan JSON
│   │   ├── parse-workout-plan.ts      # OpenAI: raw text → structured workout JSON
│   │   └── modify-meal-plan.ts        # OpenAI: AI plan modification assistant
│   ├── supabase/
│   │   ├── server.ts                  # Supabase client (service role, server-only)
│   │   ├── storage.ts                 # Generic storage helpers
│   │   ├── meal-plan-storage.ts       # Meal plan file storage
│   │   ├── workout-storage.ts         # Workout file storage
│   │   ├── profile-photo-storage.ts   # Profile photo signed URLs
│   │   ├── portfolio-storage.ts       # Portfolio media storage
│   │   ├── testimonial-storage.ts     # Testimonial image storage
│   │   └── document-storage.ts        # Coach document storage
│   ├── email/
│   │   ├── sendEmail.ts               # Resend email client
│   │   └── templates.ts               # Email templates (welcome, check-in reminder, etc.)
│   ├── sms/
│   │   ├── sendSms.ts                 # Twilio SMS client
│   │   ├── notify.ts                  # Multi-channel notification dispatcher
│   │   └── templates.ts               # SMS templates
│   ├── notifications/
│   │   ├── apns.ts                    # APNs JWT + HTTP/2 push sender
│   │   ├── push.ts                    # Push notification orchestrator
│   │   └── ai-coach-plan.ts           # T-502: the only seam that turns an accepted AI plan into a push
│   ├── pdf/
│   │   ├── meal-plan-pdf.tsx          # Meal plan PDF renderer
│   │   └── training-program-pdf.tsx   # Training program PDF renderer
│   ├── scheduling/
│   │   ├── cadence.ts                 # Check-in cadence logic
│   │   └── periods.ts                 # Schedule period calculations
│   ├── account-deletion/
│   │   └── purge.ts                   # FK-safe account data purge logic
│   ├── validations/                   # Zod schemas (7 files)
│   ├── utils/
│   │   ├── date.ts                    # normalizeToMonday(), date helpers
│   │   ├── diff-meal-plan.ts          # Meal plan diff engine
│   │   └── zip-lookup.ts              # ZIP code → city/state lookup
│   ├── hooks/
│   │   └── useProfilePhoto.ts         # Client hook for profile photo URL
│   ├── status.ts                      # Check-in status computation
│   ├── plan-clipboard.ts              # Plan copy/paste utilities
│   └── intake-form-defaults.ts        # Default intake form question config
│
├── types/                             # ── TypeScript Type Definitions ──
│   ├── globals.d.ts                   # Clerk session claim types (Roles)
│   ├── meal-plan.ts                   # MealPlanItem, MealGroup interfaces
│   ├── meal-plan-extras.ts            # PlanExtras, DayOverride, Supplement types
│   ├── training.ts                    # Training type extensions
│   └── team.ts                        # Team interfaces
│
├── design-system/steadfast/           # Design system documentation (MASTER.md + page overrides)
├── tests/
│   ├── unit/                          # Vitest unit tests
│   ├── smoke/                         # Smoke tests (SMOKE=1)
│   └── e2e/                           # Playwright E2E tests
│
├── public/brand/                      # Brand assets (logo, icons)
├── scripts/                           # Utility scripts
├── docs/                              # Additional documentation
│   └── migrations/                    # READ-ONLY preview SQL sizing a data migration before a human
│                                      # applies it on a Neon branch — never part of a deploy
│
├── CLAUDE.md                          # AI assistant context & constraints
├── STYLING_GUIDE.md                   # CSS/design conventions
└── README.md                          # Project overview & setup
```

---

## Architecture

### App Entry & Routing

```
proxy.ts (Clerk middleware — protects all routes except public)
  └── app/layout.tsx (ClerkProvider, fonts, Footer, Analytics)
        ├── / (page.tsx)                  → Public landing page
        ├── /sign-in, /sign-up            → Clerk auth pages
        ├── /coaches, /coaches/[slug]     → Public marketplace (no auth required)
        ├── /dashboard                    → Auth redirect router (→ /coach or /client)
        ├── /account-deletion-pending     → Deactivated user holding page
        │
        ├── /coach/* (layout.tsx)         → Coach shell (NavBar + MobileBottomNav)
        │     ├── Role gate: redirects non-coaches → /client
        │     └── Deactivation gate: redirects → /account-deletion-pending
        │
        └── /client/* (layout.tsx)        → Client shell (NavBar + MobileBottomNav)
              ├── Role gate: redirects non-clients → /coach/dashboard
              ├── Deactivation gate: redirects → /account-deletion-pending
              └── Onboarding gate: redirects to /onboarding if questionnaire incomplete
```

**`/client` provider routing (S-34).** `/client` and its four tabs
(`/client/plan`, `/client/training`, `/client/meal-plan`, `/client/check-in`)
derive what to render from `getClientProvider()` (`lib/queries/client-provider.ts`)
via two shared predicates, `rendersAiWorkspace()` and `rendersCoachingChooser()`
— never a per-page copy of the condition. Evaluation order is the order below;
the first match wins.

| # | State | Condition | `/client` renders | The four tabs |
|---|---|---|---|---|
| 1 | Provider resolution required | `provider.resolutionRequired` | `<ProviderResolution />` | same |
| 2 | AI active (enrolled) | `provider.origin === "AI"` | AI workspace (`AiClientSurface`) | AI workspace |
| 3 | Synthetic fixture preview (non-production only) | `rendersAiWorkspace` — `aiPreviewAvailable && !aiDiscovery` | AI workspace | AI workspace |
| 4 | AI offered, preparation available | `rendersCoachingChooser` and `getGenerationDeliveryState() === "ENABLED"` | `<AiCoachingChooser />` (AI card → `/client/ai-coach/start`, human card → `/coaches`) | each tab's existing NONE branch |
| 5 | AI offered, preparation paused | `rendersCoachingChooser` and the delivery state is not `"ENABLED"` | `<AiCoachingChooser />` with one neutral `role="status"` notice | each tab's existing NONE branch |
| 6 | HUMAN assigned | `provider.origin === "HUMAN"` | today's client dashboard | the plan/training/meal-plan/check-in content |
| 7 | No provider / offer, or ineligible/gates-closed (indistinguishable by design) | `origin === "NONE"`, `aiDiscovery === null`, `aiPreviewAvailable === false` | "Find Your Coach" | each tab's existing NONE branch |

**Client plan visibility (T-2060, `lib/coach-client/plan-visibility.ts`).** For a HUMAN provider, every client plan
read (web pages, `/api/client/home`, `/api/client/meal-plan/current`, `/api/client/training/current`,
`/api/client/plan/current`, the daily checklist) computes `getPlanVisibility(clientId, provider)` once, after
`getClientProvider`, and filters with `publishedPlanVisibilityWhere`. The rule reads only recorded facts:
`CoachClientEpisode` rows, `MealPlan`/`TrainingProgram.publishedByCoachId`, the latest
`AiCoachProviderTransitionReceipt.createdAt` and `AiCoachProfile.consentedAt` (three indexed reads). Let C be the
current coach and S the current `CoachClient.createdAt` (`relationshipStartedAt`, unchanged and still on the wire via
`/api/client/coaching-context`).
- **Unknown author** (`publishedByCoachId` NULL: every plan published before T-2060; drafts and forks): visible
  from S, narrowed past the end of any other provider's episode that overlapped the current link (an open one counts
  to now). Decision 4: a legacy unknown-author plan published while another coach's row overlapped is hidden.
- **Authored by C:** visible from the start of C's uninterrupted recorded run of episodes. Any other coach's episode,
  an anonymised (purged) one, an AI transition receipt or an AI consent ends the run, so A->B->A and A->AI->A stay
  strict (decision 2). If the current link has no matching open episode (an un-backfilled row), the bound is S.
- **Authored by anyone else:** never visible (decision 3), even if published after the current link. This holds
  after the author's account is purged: `publishedByCoachId` is a plain id with no FK, and purge rewrites it to the
  `'purged'` sentinel (`PURGED_PUBLISHER_ID`), never to NULL, so a purged author's plan can never fall into the
  unknown-author arm (review r1). Both publish services also re-check, inside their transaction, that the author
  still has a `CoachClient` row for the client (`SELECT ... FOR SHARE`, else `NOT_ASSIGNED`, mapped to each caller's
  not-authorized response), so an authored PUBLISHED row always lies inside an open episode of its author.

Invariant: `sameCoachSince <= S <= unknownAuthorSince`, so the only widening admits plans C published, and every
inconsistency falls back to S. A same-coach re-link (remove, re-add) therefore keeps the coach's authored plan; a
pre-T-2060 plan still needs one republish (no authorship is backfilled, decision 1). Rollback is a revert of the
reader commit, which restores the strict S bound. T-2058's evidence-based "Rule R" was withdrawn in favour of this.

A live discovery *offer* (row 4/5) is never a provider switch — only rows 2
and 3 replace the client shell. `getGenerationDeliveryState()`
(`lib/ai-coach/operations.ts`) is read only inside the chooser branch, so a
client with no offer costs nothing extra.

### Two Roles, One App

The app serves two distinct user roles from one codebase:

**Coach** (top-level nav: Dashboard → Clients → Leads → Messages → Templates → More):
- Client management, check-in review, meal plan & training program editing
- Leads pipeline (marketplace requests + external leads)
- Template library (meal plans, workouts, intake forms, documents)
- Marketplace profile management
- AI-assisted plan import (OCR → LLM → draft)

**Client** (top-level nav: Home → Plan → Check-In → Messages → Profile):
- Weekly check-in submission with photos
- View current meal plan & training program
- Daily adherence tracking (meal/workout check-offs)
- Exercise progress logging (reps/weight)
- Browse coaches marketplace (when no coach assigned)

Role switching: `setActiveRole()` server action → updates `User.activeRole` → client revalidates.

### Data Layer

```
lib/db.ts (Prisma singleton)
├── PrismaPg adapter (pooled Neon connections)
├── Lazy-initialized via Proxy pattern
└── Cached on globalThis in dev (prevents hot-reload connection leaks)

lib/auth/roles.ts
├── getCurrentDbUser() — auth + DB lookup + JIT user creation
├── checkRole() — Clerk session claim check
└── JIT: if webhook hasn't synced yet, creates user from Clerk data

lib/queries/ (20 server-only query files)
├── Called from Server Components (SSR)
├── Return typed Prisma results with explicit select
└── Never exposed to client-side code

app/actions/ (34 server action files)
├── "use server" mutations with Zod validation
├── All verify auth + role + relationship ownership
└── Coach endpoints call verifyCoachAccessToClient(clientId)
```

### Week-Based Data Model

All core data is scoped by `weekOf` (DateTime), canonicalized to **Monday midnight UTC** via `normalizeToMonday()` in `lib/utils/date.ts`. Check-ins, macro targets, meal plans, training programs, and messages are all keyed by `(clientId, weekOf)`.

### State Management

- **Server Components** (default): Data fetched at request time via `lib/queries/`, no client-side state needed
- **Client Components** (`"use client"`): Local state via `useState` / `useReducer` for interactive editors
- **Forms**: React Hook Form with Zod resolvers
- **Mutations**: Server Actions invoked from client components, triggering `revalidatePath()`

### Key Data Flows

**Check-in submission:**
1. Client fills form → `createSignedUploadUrls()` generates Supabase signed URLs
2. Browser uploads photos directly to Supabase (service key never reaches client)
3. `createCheckIn()` server action creates CheckIn + CheckInPhoto records
4. Coach inbox auto-updates on next page load

**Meal plan import (OCR → AI → draft):**
1. File uploaded to private Supabase bucket via signed URL
2. Server calls Google Cloud Vision OCR → extracts text
3. OpenAI structures text into JSON (meal plan or training program)
4. Schema validation + normalization
5. Draft created in DB → coach reviews and publishes

**AI plan assistant:**
1. Coach describes desired changes in natural language
2. `modify-meal-plan.ts` sends current plan + instructions to OpenAI
3. Returns diffed changes for coach review
4. Coach accepts/rejects individual modifications

**Leads pipeline:**
1. Prospect submits coaching request via marketplace (or coach adds external lead)
2. Coach manages through stages: Pending → Contacted → Call Scheduled → Accepted
3. Intake packet sent (token-gated, no login required)
4. Prospect signs documents + completes intake → converted to client

---

## Data Model (Prisma Schema — 40+ models)

### Core Entities

| Model | Purpose |
|---|---|
| `User` | All users (coaches + clients). Contains role flags, notification preferences, APNs token |
| `CoachClient` | Many-to-many coach↔client assignment. Carries per-client overrides (cadence, adherence, notes). Hard-deleted on removal; unique per (coach, client) |
| `CoachClientEpisode` | T-2060: the recorded history of each `CoachClient` row (`coachClientId` is a plain id, no FK). Opened in the same transaction as every `CoachClient` create (`lib/activation.ts`) and closed in the same transaction as every delete (`lib/coach-client/end-relationship.ts`, `COACH_REMOVED`/`CLIENT_LEFT`), via `lib/coach-client/episodes.ts`; `startedAt` is copied from `CoachClient.createdAt`. Account purge closes and anonymises the coach's episodes (`coachId` NULL, `COACH_ACCOUNT_DELETED`) and deletes the purged user's own client episodes. Raw SQL adds a partial unique index (one open episode per `coachClientId`) and a CHECK that `endedAt`/`endReason` are both set or both null. `tests/unit/coach-client-writers.test.ts` pins the CoachClient writers across `app/`, `lib/`, `scripts/` and `prisma/` (the three product writers plus `scripts/purge-now.mjs`; `prisma/seed.ts` is a documented exception) and counts each write site against its episode write. Backfill (migration + `scripts/sql/T-2060-episode-reconcile.sql`) is facts only: an open `BACKFILL` episode per live row |

### Check-Ins & Progress

| Model | Purpose |
|---|---|
| `CheckIn` | Weekly client submission (weight, body fat, compliance, notes, custom responses) |
| `CheckInPhoto` | Progress photos (Supabase storage paths) |
| `CheckInTemplate` | Custom check-in forms with configurable questions (JSON) |
| `MacroTarget` | Weekly macro targets set by coach (calories, protein, carbs, fats) |
| `DailyAdherence` | Daily tracking container (date-keyed) |
| `DailyMealCheckoff` | Individual meal completion tracking |
| `ExerciseCheckoff` | Individual exercise completion tracking |
| `ExerciseResult` | Set-by-set weight/rep logging |

### Meal Plans

| Model | Purpose |
|---|---|
| `MealPlan` | Week-scoped plan with DRAFT/PUBLISHED status + planExtras (JSON). `publishedByCoachId` (T-2060, nullable, plain id with **no FK**) is stamped only by the DRAFT→PUBLISHED flip in `lib/meal-plans/publish.ts`, after an in-transaction check that the author still coaches the client; NULL means unknown author (every pre-T-2060 plan, drafts and forks); `'purged'` means the author's account was purged (never visible) |
| `MealPlanItem` | Individual food items within a plan (name, quantity, macros) |
| `MealPlanUpload` | File upload tracking for OCR import pipeline |
| `MealPlanDraft` | AI-parsed draft (extracted text + structured JSON) |
| `FoodLibraryItem` | Coach's personal food library for autocomplete |
| `PlanSnippet` | Reusable plan sections (supplements, day overrides, rules) |

### Training

| Model | Purpose |
|---|---|
| `TrainingProgram` | Client-specific, week-scoped program (DRAFT/PUBLISHED). `publishedByCoachId` as on `MealPlan`, stamped only by `lib/training-programs/publish.ts` |
| `TrainingDay` | Named day within a program |
| `TrainingExercise` | Exercise within a day (sets, reps, intensity, notes) |
| `TrainingProgramBlock` | Structured block (EXERCISE, ACTIVATION, SUPERSET, CARDIO, etc.) |
| `TrainingProgramCardio` | Program-level cardio prescription |
| `TrainingTemplate` | Reusable coach-owned template (mirrors program structure) |
| `WorkoutImport` / `WorkoutImportDraft` | Import pipeline (mirrors meal plan import) |

### Marketplace & Leads

| Model | Purpose |
|---|---|
| `CoachProfile` | Public marketplace profile (slug, bio, specialties, pricing, location) |
| `CoachingRequest` | Lead/prospect through the pipeline (9-stage `ConsultationStage`) |
| `ConsultationMeeting` | Scheduled consultation details |
| `ClientInvite` | Direct invite tokens (email-based) |
| `PortfolioItem` | Coach portfolio entries (before/after, case studies) |
| `Testimonial` | Client reviews (1-5 stars, text, up to 4 images) |
| `SavedCoach` | Client bookmarks |

**T-978 — the activation invariant (I1).** A `CoachingRequest` at `consultationStage = 'ACTIVE'` always
leaves, in the same committed transaction, either a `CoachClient` row for that coach and prospect, or a
live, unexpired `ClientInvite` addressed to someone other than the coach themselves (a self-addressed
invite is permanently unredeemable — `acceptClientInviteForUser` refuses it — so it would satisfy the
letter of the invariant while still stranding the lead). `lib/leads/activate-lead.ts#activateLead` is the
only writer of that value anywhere in the repo; a static guard
(`tests/unit/single-activation-writer.test.ts`) and the funnel matrix
(`tests/integration/lead-activation-funnel-matrix.test.ts`) both enforce it. Design write-up:
`docs/onboarding-funnel.md`.

**T-987 — invite acceptance matches any verified address, not exact equality.** `acceptClientInviteForUser`
(`lib/activation.ts`) is the only `coachClient.create` call in the repo, so this rule lives there once and
every acceptance surface (`redeemInvite`, `POST /api/client/connect-coach`) inherits it. The invite token is
treated as the credential (random, single-use, 7-day expiry, delivered to the invited inbox); the invited
address is a confirmation step. Any VERIFIED address on the signed-in Clerk account matches, via
`lib/auth/invite-email-match.ts#accountOwnsEmail` (provider-aware: Gmail dots/+tags, Apple icloud/me/mac
aliases). When nothing matches, the caller must explicitly confirm (`confirmDifferentEmail: true`) before a
`CoachClient` row is created; CB01 still holds — no coach-controlled input reaches that flag, only the
signed-in client's own request does. Three additive columns on `ClientInvite` (`mismatchSeenAt`,
`mismatchEmail`, `acceptedWithMismatch`) record whether and from what address a mismatch occurred, so a coach
can be shown it (T-988) without parsing `CoachClient.coachNotes`. Rows accepted in production before this
column existed (under `7ce26a4`) read `acceptedWithMismatch = false`; that means "no mismatch recorded", not
"accepted from the invited address" — no backfill is possible.

### Onboarding & Intake

| Model | Purpose |
|---|---|
| `OnboardingForm` | Coach-defined onboarding questionnaire (JSON questions) |
| `OnboardingResponse` | Client's answers to onboarding form |
| `ClientIntake` | Structured health/fitness intake (specific fields, not JSON). `coachId` is nullable since T-2060, and NULL only after a sole-coach account purge kept the client's COMPLETED answers; every read keys on `clientId`. The completion email goes to the client's current human coach (`lib/intake/notify-completion.ts`), never to `coachId` |
| `IntakeFormTemplate` | Customizable intake form template per coach |
| `IntakePacket` | Token-gated intake bundle (form + documents for leads). `formAnswers` can hold answers from two surfaces at once (flat keys from the app's REST saves, the nested `sections` shape from the web token form), so every writer merges through `mergePacketSubmission` / `mergePacketAnswers` in `lib/intake/completion.ts` rather than replacing it, and `/onboarding/intake/[token]` prefills from it. |
| `IntakePacketDocument` | Documents included in an intake packet |
| `CoachDocument` | Coach-owned documents (text or file) |
| `ClientFormSubmission` | Form answers within intake flow |
| `ClientFormSignature` / `DocumentSignature` | E-signature records |

### Teams & Settings

| Model | Purpose |
|---|---|
| `Team` | Coaching team/org |
| `TeamInvite` | Team invite tokens |
| `CoachSettings` | Coach preferences (auto-accept, consultation required, etc.) |

### System

| Model | Purpose |
|---|---|
| `NotificationLog` | Deduplication log for check-in reminders |
| `Message` | Coach↔Client DM messages (keyed by clientId + weekOf) |
| `AccountDeletionRequest` | GDPR-compliant deletion with 30-day grace period |

### AI Coach — live-launch and governance (T-989)

31 models (`rg -c '^model Ai' prisma/schema.prisma`). The 7 migrations of the
T-989 fold (`20260921000000`…`20260922010000`) create 15 of those 31 tables;
T-995 (`20260925000000`) added one more, `AiCoachAccessGrantEvent`; S-23
(`20260929000000`) added `AiNutritionLog`; the remaining 14 — including
`AiCheckInObservation` and `AiOperationReceipt`, both `ON DELETE CASCADE` to
`User` and grouped in "Not listed above" below — predate all three
(15 + 1 + 1 + 14 = 31). `docs/ai-coach/04-Architecture-and-Data.md`
and `docs/ai-coach/14-Handoff-Status.md` are the authoritative, kept-current
source for the full model list; the groups are:

| Group | Models | Purpose |
|---|---|---|
| Intake, profile, safety | `AiIntakeDraft`, `AiCoachProfile`, `AiCoachEntitlement`, `AiSafetyDisclosureEvent`, `AiNutritionSafetyDecision` | Client-facing AI Coach identity and the pre-generation safety gate |
| Autonomy gate & provider boundary | `AiAutonomyGateDecision`, `AiProviderBoundaryAudit`, `AiAutomaticPlanApproval` | The fixed-order gate that must approve a candidate plan automatically before it can activate, and the audit of the constrained-provider call that fed it |
| Plans, sessions, review | `AiPlanVersion`, `AiPlanReviewerApproval`, `AiCoachReviewerGrant`, `AiPlanAcceptanceReceipt`, `AiPlanAcceptanceOutbox` (T-502: also push delivery state — attempts/nextAttemptAt/deliveryOutcome/lastErrorCode), `AiAdjustmentSlot`, `AiWorkoutSession`, `AiCoachRun`, `AiPlanActivationAttempt` | Plan lifecycle, human-reviewer grants, and idempotent acceptance |
| Provider transition | `AiCoachProviderTransitionReceipt`, `ClientCoachingContext` (mode/origin, not new) | Immutable record of a client's HUMAN↔AI provider switch |
| Reviewed artifacts | `AiCoachArtifactVersion`, `AiCoachArtifactLifecycleEvent` | Versioned, append-only policy/catalog artifacts and their publish/revoke history |
| Live-launch governance | `AiCoachLiveLaunchPacket`, `AiCoachLiveLaunchLifecycleEvent`, `AiCoachGovernanceGrant`, `AiCoachOperationalControl`, `AiCoachOperationalEvent`, `AiCoachAccessGrantEvent` | The approval packet for a release and the kill-switch/grant infrastructure that gates it, plus the append-only provisioning history for all three grant tables (T-995) |
| Live activation | `AiCoachLiveActivation`, `AiCoachLiveActivationEvent` | The single server-selected active release (partial-unique "only one ACTIVE row") and its append-only activate/deactivate history |
| Client-reported nutrition (S-23) | `AiNutritionLog` | One row per client per calendar day (`@@unique([clientId, loggedOn])`, which is also the index the rolling-window read uses). `source`/`completeness` are the client's own declaration, and four CHECK constraints in `20260929000000_ai_nutrition_log` keep `SKIPPED`/`NONE` (a declared "I did not log") distinguishable from a day with no row: a NONE day carries no numbers, a covered day carries an energy value, `source = SKIPPED` and `completeness = NONE` may not disagree, and no value is negative. `ON DELETE CASCADE` to `User` plus an explicit purge statement. Nothing reads it yet — the adaptive estimator in `lib/ai-coach/adaptive/` is phases 1-2 only and is wired to no request path |
| Not listed above (pre-existing) | `AiCheckInObservation`, `AiOperationReceipt` | `ON DELETE CASCADE` to `User`, and also deleted explicitly in lib/account-deletion/purge.ts (T-509) so a later relation change cannot leave them behind |

Catalog item references inside an `AiPlanVersion.payload` are resolved **by
catalog key**: `lib/ai-coach/catalog/loader.ts` holds an explicit registry of
the fixture catalogs this build carries in code, and reports a key it does not
carry as `CATALOG_VERSION_NOT_SERVED` rather than as an invalid reference
(T-2040). A payload bound to a published reviewed catalog is therefore
validated by `lib/ai-coach/autonomy/gate.ts`'s artifact-backed
`catalogItemsValid` — which also owns the exercise-modality check — rather than
by `lib/ai-coach/plan-contract.ts`, whose `superRefine` still rejects an unknown
ID, a version mismatch or a plan-binding mismatch inside a catalog this build
does serve.

Every model above with a `User` foreign key has a purge line in
`lib/account-deletion/purge.ts` and a case in
`tests/integration/account-deletion.test.ts`, including the two that also cascade.

**T-2060 purge lines.** In the purge transaction, before the `CoachClient` delete: any of the purged coach's own
rows still without an open episode gets its `BACKFILL` episode; the purged user's own client episodes are deleted;
every episode they coached is closed (`COACH_ACCOUNT_DELETED`, keeping an earlier end and reason) and anonymised
(`coachId` NULL), so the client keeps the fact that another provider existed; and `MealPlan`/`TrainingProgram`
`publishedByCoachId` pointing at them is rewritten to the `'purged'` sentinel, never NULL (the plans are the
client's and stay; NULL would move them into the unknown-author arm). Intakes the purged coach
sent: re-homed to the client's other coach when there is one (T-2056); otherwise a COMPLETED intake is kept with
`coachId` NULL (decision 6) and PENDING/IN_PROGRESS rows and the coach's own self row are deleted. A later purge of
that client deletes the orphaned intake by `clientId`.
`scripts/purge-now.mjs` runs the same backfill, episode close and `'purged'` author rewrite in one transaction with
its `CoachClient` delete, and leaves the rest to the FKs (`CoachClientEpisode.coachId` SET NULL, `clientId`
CASCADE). Cases live in
`tests/integration/coach-client-episodes.test.ts`.

**T-2041 (2026-09-27), no migration:** `AiCoachRun.inputSnapshot` (JSON) gains one **optional** key, `runtimeBinding` — the runtime artifact set the run was prepared against: `mode`, `engineVersion`, `synthetic`, `contentKind`, `modelConfiguration`, `policyVersion`, `catalogVersions` and the five exact `artifactRefs` (`id`/`artifactKey`/`version`/`kind`/`digest`, one per artifact kind, sorted by kind). `POST /api/client/ai-coach/runs` (`requestAiRun`) resolves and freezes it before its transaction opens; the executor re-loads those exact references under its lock, and `plans/[id]/finalize` compares them against the set it loads for the account. The key is never defaulted, so a snapshot written before this change parses — and content-hashes — exactly as before. No column, no table, no purge line; the REST contract is unchanged.

**T-2033 (2026-09-26), no migration:** `AiPlanVersion.payload` (JSON) widens additively — `nutrition.method` is now `"SYNTHETIC_CATALOG_MATCH" | "REVIEWED_PRESCRIPTION_V1"` and every payload gains an optional `prescriptionOutcome` object (`lib/ai-coach/plan-contract.ts`). A historical row with neither is read as a legacy candidate everywhere (`readNutritionHistory`, the autonomy gate's `prescription` fact); see `docs/ai-coach/14-Handoff-Status.md`'s T-2033 entry for the full read-path list.
**T-2006/T-2030 bounded explanation prose:** `AiProviderBoundaryAudit` gains
one additive nullable column, `explanationValidation Json?` — reason codes
and a character count for the model's optional `explanationText`/
`clarificationText`, never the text itself (rejected text is sanitized to
`null` in `validatedOutput` too, so no rejected string reaches any column).
Accepted prose is stored inside the existing
`AiAutomaticPlanApproval.providerSelection.explanation.text` (added only
when accepted, so every pre-existing row's `stateDigest` is unchanged) — no
new table. `GET /api/client/ai-coach/workspace` (`getAiWorkspace`) projects
two new fields inside each `proposals[].authorization`: `explanation:
{text, kind} | null` and `clarification: {text, clarificationId, kind} |
null`, both `null` unless the proposal is automatically approved with
validated prose. See `docs/ai-coach/14-Handoff-Status.md`'s T-2030 entry.

Every model above with a `User` foreign key and no `CASCADE` has a purge line
in `lib/account-deletion/purge.ts` and a case in
`tests/integration/account-deletion.test.ts`.
`AiCoachOperationalControl` is global control state (one row per
`AiCoachOperationalScope`), not user data — it has no purge line by design
(see the schema comment on `updatedByGrantId`).

**Grant provisioning (T-995).** Before this ticket, nothing in `lib/`, `app/`
or `scripts/` ever wrote `AiCoachGovernanceGrant`, `AiCoachReviewerGrant` or
`AiCoachEntitlement` — only test factories against the disposable local
database did. `lib/ai-coach/grants.ts` is now the single shared writer for
all three, called from two CLI-only scripts (no HTTP route, matching
`ai-coach:activate`/`ai-coach:deactivate`). Every create/revoke runs inside
one `db.$transaction`, under the lock order in
`docs/ai-coach/05-API-and-State-Contracts.md`, and writes exactly one
append-only `AiCoachAccessGrantEvent` audit row on success (nothing on
refusal).

The very first governance grant has no authority above it, so it gets its
own once-ever script:

```sh
DATABASE_URL='<approved database>' pnpm run ai-coach:bootstrap-governance -- \
  --confirm-bootstrap \
  --user-id '<internal User.id of the operational owner>' \
  --grant-ref '<signed OPERATIONAL_OWNER governance record id>' \
  --actor-ref '<named human who ran this command, e.g. "Jaden Wong, operational owner, G04">' \
  --reason-code 'GOVERNANCE_BOOTSTRAP'
```

It refuses (`ALREADY_BOOTSTRAPPED`) if any `AiCoachGovernanceGrant` row
exists at all, revoked included — including after the first grant is later
revoked — so it can never run a second time against the same database. The
bootstrap grant always receives all eight `GOVERNANCE_SCOPES`; there is no
`--scopes` argument on it. Every later grant is created by a
`CONTROL_OPERATIONS` holder through the second script, whose first non-flag
argument selects the operation:

```sh
DATABASE_URL='<approved database>' pnpm run ai-coach:grant -- grant-governance   --actor-user-id '<id>' --user-id '<id>' --scopes 'PUBLISH_ARTIFACTS,REVOKE_ARTIFACTS' --grant-ref '<id>' --actor-ref '<name>' --reason-code '<CODE>'
DATABASE_URL='<approved database>' pnpm run ai-coach:grant -- revoke-governance  --actor-user-id '<id>' --user-id '<id>' --actor-ref '<name>' --reason-code '<CODE>'
DATABASE_URL='<approved database>' pnpm run ai-coach:grant -- grant-reviewer    --actor-user-id '<id>' --user-id '<id>' --client-ids '<id>,<id>' --domains 'NUTRITION,STRENGTH,CARDIO' --qualification-note '<note>' --actor-ref '<name>' --reason-code '<CODE>'
DATABASE_URL='<approved database>' pnpm run ai-coach:grant -- revoke-reviewer   --actor-user-id '<id>' --user-id '<id>' --actor-ref '<name>' --reason-code '<CODE>'
DATABASE_URL='<approved database>' pnpm run ai-coach:grant -- grant-entitlement --actor-user-id '<id>' --client-id '<id>' [--expires-at '<ISO instant>'] --actor-ref '<name>' --reason-code '<CODE>'
DATABASE_URL='<approved database>' pnpm run ai-coach:grant -- revoke-entitlement --actor-user-id '<id>' --client-id '<id>' --actor-ref '<name>' --reason-code '<CODE>'
```

`revoke-governance` refuses (`LAST_CONTROL_GRANT`) if it would leave zero
non-revoked `CONTROL_OPERATIONS` grants held by an active (non-deactivated)
account — a grant held only by a deactivated user is not a repairable
authority, so it does not count toward "another holder" (T-995 r2 MAJOR 1).
Purge is a separate, still-unguarded path: deleting the last
`CONTROL_OPERATIONS` holder's account removes their grant with no equivalent
check, and once any `AiCoachGovernanceGrant`/`AiCoachAccessGrantEvent` row has
ever existed, `bootstrapGovernanceGrant` refuses forever — recovery in that
case is a manual SQL insert against `AiCoachGovernanceGrant`
(`INSERT INTO "AiCoachGovernanceGrant" ("id","userId","scopes","grantRef")
VALUES (gen_random_uuid()::text, '<recovery user id>',
ARRAY['CONTROL_OPERATIONS','PUBLISH_ARTIFACTS','REVOKE_ARTIFACTS','VIEW_AGGREGATE_MONITORING','APPROVE_LIVE_LAUNCH','REVOKE_LIVE_LAUNCH','ACTIVATE_LIVE_LAUNCH','DEACTIVATE_LIVE_LAUNCH'],
'<incident reference>')`, recorded as an incident, never done silently. This
belongs in the release packet as a named recovery procedure (T-995 r2 MINOR 7).

**The entitlement path reads no `AiCoachReviewerGrant` row and calls no
reviewer function** (T-2000, Jaden 2026-09-24) — it evaluates the same
fail-closed *profile/synthetic/live-release* conditions `lockAiClient`
applies, in the same order (refusal rows 15-17), so a row this command writes
can never be refused by `lockAiClient` on those three grounds. This does
**not** extend to the *context* condition: the writer refuses only
`mode === "HUMAN"` or `resolutionRequired` (row 18, relaxed further at T-995
r2 MAJOR 2 — see below), while `lockAiClient` with its default
`requireAuthority = true` refuses anything that is not `mode === "AI"`,
including `NONE` and a missing context row. An entitlement granted before
enrollment — the normal case this path exists to serve — is therefore
correctly refused by every `/api/*/ai-coach/*` route (`run-command.ts`,
`retry-command.ts`, `reviewer.ts`, `managed-executor.ts`,
`lib/check-ins/ai-observation.ts`, `lib/workouts/ai-session.ts`) until the
client actually enrolls and `ClientCoachingContext.mode` becomes `"AI"`. That
is intended, not a bug: the entitlement is the invitation, not the enrollment.

**T-995 r2 MAJOR 2 — `grant-reviewer`'s context refusal (row 13) was relaxed.**
As originally frozen, row 13 refused any assigned client whose
`ClientCoachingContext.mode !== "AI"`. No real (non-synthetic) client can
reach `mode: "AI"` until T-2000 removes `requireReviewerCapacity` from
`client-commands.ts:189`'s `ENROLL` path — and that same capacity check
requires a reviewer grant to already exist for that client, a deadlock for
the first real client the ticket exists to unblock. Row 13 now refuses only
`mode === "HUMAN"` or `resolutionRequired`; a `NONE`-mode (pre-enrollment,
including no context row at all) client can be named in a reviewer grant,
since no reviewer consumer reads anything for a client before it has a
`PROPOSED` plan or a safety disposition, neither of which exists pre-enrollment.
The reviewer-grant CLI stays in scope for safety-resolution and
governance/exception tooling only; `client-commands.ts`, `run-command.ts` and
`retry-command.ts` still call `requireReviewerCapacity` for non-synthetic
profiles until T-2000 lands.

**Deploy ordering — read this before pushing.** `lib/account-deletion/purge.ts`
references `AiCoachAccessGrantEvent` unconditionally. **Migration
`20260925000000_ai_coach_access_grant_events` must be applied to the target
database before this commit is deployed**, or every account-deletion purge
run throws `relation "AiCoachAccessGrantEvent" does not exist`, which
`lib/account-deletion/sweep.ts` swallows by resetting the request to
`PENDING` and incrementing `retryCount` — every pending deletion, web- and
iOS-initiated alike, silently stalls with the statutory clock still running.
`GET /api/health` surfaces the mismatch (`migrationsApplied` must equal
`migrationsExpected`, currently **81** — `lib/health/expected-migrations.ts`)
before any purge cron run confirms it the hard way.

**T-2060 adds the same constraint for `CoachClientEpisode`.** `purge.ts`, `lib/activation.ts` and
`lib/coach-client/end-relationship.ts` now write that table, so **migration
`20261016000000_coach_client_episodes_and_plan_authorship` must be applied before the T-2060 code is promoted**, and
`scripts/sql/T-2060-episode-reconcile.sql` run immediately after promotion (it opens episodes for rows the old code
created in between and closes the ones whose row it deleted; idempotent; re-run it if any verification count is
non-zero). The migration is additive or relaxing
(`ClientIntake.coachId` DROP NOT NULL); every new FK is CASCADE or SET NULL, so the previously deployed purge keeps
working against the migrated schema.

**Feature-flag scope (`lib/flags/ai-coach.ts`, `FEATURE_AI_COACH_ENROLLMENT/
GENERATION/PUBLICATION`, all default OFF) — read this precisely, it is what an
incident responder acts on:**

- `FEATURE_AI_COACH_ENROLLMENT` gates only new enrollment: the public
  discovery offer (`lib/ai-coach/discovery.ts`, and by extension `/ai-coach`
  and the `/coaches` promo aside) and the synthetic-fixture `ENROLL` command
  branch (`lib/ai-coach/client-commands.ts:168`).
- `FEATURE_AI_COACH_GENERATION` gates only new generation runs
  (`run-command.ts`, `retry-command.ts`, `executor.ts`, `managed-executor.ts`).
- `FEATURE_AI_COACH_PUBLICATION` gates only a candidate becoming an active,
  client-visible plan (`plan-acceptance.ts:307`).
- **Setting all three to `false` does not shut down an already-enrolled
  client's AI Coach surface.** `lib/ai-coach/http.ts` (`aiHttp`, the wrapper
  for all 17 `/api/*/ai-coach/*` routes) checks no flag — workspace,
  sessions, check-ins, concerns, export and evidence-delete are gated only by
  `lockAiClient` (profile + entitlement + `mode='AI'` + active release), and
  the `/client` surface swap runs off `ClientCoachingContext.mode === 'AI'`,
  which no flag touches.
- The single **global** revert, for an already-active release, is
  `deactivateAiCoachLiveRelease` (`lib/ai-coach/live-launch/repository.ts:634`,
  run via `pnpm ai-coach:deactivate` under a signed governance grant, no HTTP
  route). That is the only lever that stops every surface at once; the three
  flags each stop one narrower thing.
- `POST /api/client/ai-coach/plans/[id]/finalize` and
  `POST /api/client/ai-coach/plans/[id]/accept` resolve FIXTURE vs LIVE from
  the account's profile and the sole ACTIVE release
  (`lib/ai-coach/runtime-binding.ts#resolveAiCoachRuntimeBinding`, T-2000) —
  a synthetic profile still requires fixture/dev mode
  (`AI_COACH_FIXTURE_MODE=true`, non-production); a real profile requires an
  ACTIVE governed live release. Either branch failing closed 503s regardless
  of the three flags above. Per-client human review (`AiCoachReviewerGrant`,
  reviewer status) is not consulted by either route for a managed candidate —
  the T-1006 deterministic gate is the sole approver; the reviewer queue
  remains synthetic-only governance/exception tooling.

**AI Coach live-provider egress (T-996):** the only outbound network call the AI
Coach code can make is `lib/ai-coach/provider/anthropic-provider.ts` calling
`api.anthropic.com` (HTTPS 443) directly with Anthropic's Messages API, gated by
`assertAiCoachOperationEnabled("PROVIDER")` and `assertActiveAiCoachLiveReleaseReady()`
— it has no route, is never reachable from `app/api/**`, and is server-only.
`@anthropic-ai/sdk` is loaded only through a dynamic `import()`, never a static one.
The credential is named `AI_COACH_PROVIDER_CREDENTIAL` (an Anthropic API key); its
presence enables nothing by itself while the operational control or the ACTIVE
release gate is off.

---

## API Surface (REST — iOS & external consumption)

### Client-facing (`/api/client/`)

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/me` | Current user profile |
| POST | `/api/me/role` | Switch active role |
| POST | `/api/me/push-token` | Register APNs token |
| DELETE | `/api/me/push-token` | Unregister APNs token |
| GET/PUT | `/api/me/notifications` | Notification preferences |
| GET | `/api/client/home` | Client home dashboard data. The active plan and `adherence.mealNames` are resolved by `lib/meal-plans/active-plan.ts` |
| GET | `/api/client/coaching-context` | S-34: returns `getClientProvider()`'s object verbatim — the route is a spread (`NextResponse.json({ data: await getClientProvider(id), requestId })`), not a field-by-field projection, so a future field added to `getClientProvider` ships to iOS the moment it lands here, with no route change. Exactly nine keys today: `origin`, `revision`, `resolutionRequired`, `activeCoachClientId`, `coachId`, `relationshipStartedAt`, `aiPreviewAvailable`, `aiDiscovery`, `aiDiscoveryReasonCode`. iOS (`team/sprint-1`) decodes `aiDiscovery` and renders its own chooser (`AICoachDiscoveryView`) from the same payload. |
| GET | `/api/client/meal-plan/current` | Active published meal plan, resolved by `lib/meal-plans/active-plan.ts` |
| GET | `/api/client/training/current` | Active published training program |
| GET/POST | `/api/client/checkin` | Check-in submission |
| GET | `/api/client/checkins` | Check-in history |
| GET/PUT | `/api/client/profile` | Profile read/update |
| GET | `/api/client/coach-photo` | Coach profile photo URL |
| GET/PUT | `/api/client/settings/notifications` | Client notification settings |
| GET/POST | `/api/client/adherence/*` | Daily adherence (today, meal, workout) |
| GET | `/api/client/adherence/today` | Today's checkoff record + `mealNames` for the active plan (`lib/meal-plans/active-plan.ts`, provider-gated) |
| POST | `/api/client/training/results` | Exercise progress logging |
| POST | `/api/client/connect-coach` | Redeem a `ClientInvite` by `coachCode` (its `inviteToken`), through the shared `acceptClientInviteForUser` service. Body: `{ coachCode: string, confirmDifferentEmail?: boolean }` (the second field is additive/optional). `200 { success: true }` on acceptance; `409 { success: false, error: "confirmation_required", message, invitedEmailHint, signedInAs, coachName }` when the invite was sent to an address not verified on the signed-in account and the caller has not yet confirmed it (T-987) — `invitedEmailHint` is masked (`maskEmail`), never the raw invited address; `409 { error: "already_connected" }`, `410 { error: "expired" }`, `403 { error: "invalid_code" }` (all other refusals), `404 { error: "invalid_code" }` (unknown token) unchanged. No live caller on the currently shipped iOS build (`connectCoach(code:)` is dead code as of T-987/T-964). |
| GET | `/api/intake/current` | The client's current intake (IntakePacket first, then ClientIntake) with its template and answers. `intake.template` is never null. |
| PUT | `/api/intake/[id]/answers` | Save one section's answers. Accepts `{ answers: [{ questionId, answer }] }` (the legacy `{ answers: { qid: value } }` object form still works); an `answer` that is empty or whitespace-only is an explicit clear — it deletes the key from `IntakePacket.formAnswers` and nulls the `ClientIntake` column, numeric columns included. A reserved `questionId` (`sections`, anything starting with `_`) is refused on write. On the `ClientIntake` branch a value that cannot be stored in its column (a non-numeric or out-of-range number) is refused with 422 `{ code: "ANSWER_UNSTORABLE", refusedQuestionIds }` before any write, for the whole request — dropping it and answering 200 read as a successful save whenever the column already held an older value. Returns the full `IntakePacketData` with a real `template`. |
| POST | `/api/intake/[id]/submit` | Submit the intake. The optional body carries the full answer set (`{ answers: [{ questionId, answer }] }`) as a safety net; it is merged before any write. Returns 422 `{ code: "INTAKE_INCOMPLETE", missingQuestionIds }` if a required question is still empty **or** a value cannot be stored in its column (e.g. a non-numeric bodyweight, or a number outside the range its column can hold), 422 `{ code: "DOCUMENTS_UNSIGNED" }` if the packet still has an unsigned document attached (the same rule the web token submit applies, worded to send the client to the emailed intake link, since the app has no signing UI), and 409 if already submitted (race-safe conditional update). On the packet branch it also advances the lead's `consultationStage` to `INTAKE_SUBMITTED`, as the web token submit does, but only from a stage that is not already `ACTIVE` or `DECLINED`. `lib/intake/completion.ts` is the single source of truth for answer normalisation, merging and completeness, shared with the two routes above and with the `submitClientIntake` Server Action. On the ClientIntake branch the completion email goes to the client's current human coach from `getClientProvider` (`lib/intake/notify-completion.ts`, T-2060), after the write and outside any transaction; no email when the client has no human coach. The response is unchanged. |

### Coach-facing (`/api/coach/`)

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/coach/clients` | Client roster |
| GET/DELETE | `/api/coach/clients/[clientId]` | Client detail / remove. DELETE calls `lib/coach-client/end-relationship.ts#endCoachClientRelationship`, the single teardown shared with the `removeClient` and `leaveCoach` Server Actions (T-2058). One transaction deletes the `CoachClient` row, deletes the client's unpublished `DRAFT` meal plans and training programs when no relationship remains (published history is kept), reconciles `ClientCoachingContext` and moves the coach's `ACTIVE` lead for that `prospectId` to `CONSULTATION_DONE` (status untouched, so the coach can re-activate it). A client leaving via `leaveCoach` sets the lead to `DECLINED`. T-2060: right after the row delete the same transaction closes the row's `CoachClientEpisode` (`COACH_REMOVED`, or `CLIENT_LEFT` for `leaveCoach`; a row with no open episode gets a closed `BACKFILL` one). Lock order: User → CoachClient → CoachClientEpisode → MealPlan/TrainingProgram → ClientCoachingContext → CoachingRequest. Response unchanged: `{ success: true }`. |
| GET/POST/PUT | `/api/coach/clients/[clientId]/meal-plan` | Client meal plan CRUD. Auth + zod wrapper only — `lib/meal-plans/drafts.ts` is the single source of truth for draft create/save/fork, shared with the `createDraftMealPlan` / `saveDraftMealPlan` Server Actions and with `/api/mealplans/import-plan`. GET also returns `clientPlanMode` (the `CoachClient.planMode` default) and `editorMode` (which editor the coach must render), both resolved by `lib/meal-plans/plan-mode.ts` — the single source of truth for coach editor-mode resolution, shared with the web query `getEffectiveMealPlanForReview`. Neither is `mealPlan.planMode`, which stays the published/draft row's own snapshot that clients read. |
| POST | `/api/coach/clients/[clientId]/meal-plan/publish` | Publish meal plan. Auth + zod wrapper only — `lib/meal-plans/publish.ts` is the single source of truth for the DRAFT→PUBLISHED transition, shared with the `publishMealPlan` Server Action and with `/api/mealplans/import-plan`. Rejections are `409` with `code` `PLAN_NOT_DRAFT`, `PUBLISH_RACE_LOST`, or `PLAN_EMPTY` (the plan has no content for its own `planMode`); `error` carries the user-facing sentence the Server Action throws verbatim. |
| GET | `/api/coach/clients/[clientId]/meal-plan/history` | T-801 — paginated version history, `lib/meal-plans/history.ts` is the single source of truth, shared with the two routes below and the `restoreMealPlanVersion` Server Action. History is `PUBLISHED` + `SUPERSEDED` only (never `DRAFT` — an unpublished draft is work in progress, not a version the client ever saw); ordered `weekOf desc, publishedAt desc NULLS LAST, createdAt desc, version desc` so a legacy `SUPERSEDED` row from the pre-supersede-backfill era with a null `publishedAt` never floats above the week's live plan. Retention: kept forever, no pruning — rows are small and `lib/account-deletion/purge.ts` already deletes them by `clientId` with no status filter. |
| GET | `/api/coach/clients/[clientId]/meal-plan/history/[mealPlanId]` | T-801 — read-only detail for one version (any status, including `DRAFT`), via `lib/meal-plans/history.ts`. Always returns both `items` and `macroTargets` — the caller picks by `planMode`, never by which array is non-empty, since a `MACROS` version routinely also carries a prior week's foods. `403` requires both the coach's `CoachClient` assignment to `clientId` **and** `mealPlan.clientId === clientId`; dropping the second check is an IDOR. |
| POST | `/api/coach/clients/[clientId]/meal-plan/restore` | T-801 — restores a `PUBLISHED`/`SUPERSEDED` version into a brand-new `DRAFT` via `lib/meal-plans/history.ts`, which calls T-101's `createMealPlanDraft` with `startBlank: true` and every field explicit so no part of the restored draft can silently carry forward from an unrelated week. Never mutates or un-publishes the source version, and never touches `lib/meal-plans/drafts.ts` or `publish.ts`. `409 SOURCE_NOT_RESTORABLE` for a `DRAFT` source; `409 DRAFT_EXISTS` when the target week already has a draft unless `replaceExistingDraft: true` is sent (create-then-delete, never a transaction). |
| GET/POST/PUT | `/api/coach/clients/[clientId]/training` | Client training program CRUD. POST and PUT are an auth + zod wrapper only (GET does its own query and shaping and deliberately never calls the service; POST additionally owns the `copyFromPublished` selection) — `lib/training-programs/drafts.ts` is the single source of truth for draft create/save/fork (CB05) on the coach draft-edit path, shared with the `saveTrainingProgram` Server Action. It is not the only writer of program days/blocks: `/api/workout-import/import` (OCR/LLM import) and `POST /api/coach/templates/[id]/apply` still create `TrainingDay`/`TrainingProgramBlock` rows directly — change those two as well when the block contract changes. Blocks accept exactly the six `BlockType` values `EXERCISE`, `ACTIVATION`, `INSTRUCTION`, `SUPERSET`, `CARDIO`, `OPTIONAL` on both surfaces (`"TEXT"` was never one and is rejected with 422); `dayName`/`title`/`content` normalize `null`/absent to `""`, and day/block `sortOrder` is renumbered dense `0..n-1` after a stable sort by `(sortOrder ?? array index)`, so a submitted `sortOrder` reorders the array rather than being stored verbatim. `weeklyFrequency` (coerced int 1..7, nullable) and `clientNotes` (max 2000, nullable) parse with the same shared schemas on POST and PUT. PUT returns `{ success, programId, forkedNewProgramId? }` — `forkedNewProgramId` is present only when the target was not a DRAFT and CB05 forked a new one. |
| POST | `/api/coach/clients/[clientId]/training/publish` | Publish training program |
| GET | `/api/coach/clients/[clientId]/intake` | Client intake data |
| GET | `/api/coach/clients/[clientId]/messages` | Client message thread |
| GET | `/api/coach/clients/[clientId]/checkins/[id]` | Specific check-in detail |
| GET/POST | `/api/coach/leads` | Leads pipeline |
| GET/PUT | `/api/coach/leads/[leadId]` | Lead detail / update |
| POST | `/api/coach/leads/[leadId]/stage` | Advance lead stage |
| POST | `/api/coach/leads/[leadId]/activate` | T-978: normal-pipeline activation (FORMS_SIGNED/INTAKE_SUBMITTED only). A thin wrapper over `activateClient` → `lib/leads/activate-lead.ts#activateLead`, the only writer of `consultationStage = 'ACTIVE'` in the repo. The stage write and the roster-or-invite write commit in one transaction (invariant I1) or neither happens; a lead with no email on file refuses (422) rather than activating with nothing behind it. |
| POST | `/api/coach/leads/[leadId]/bypass-activate` | T-978: bypass activation (any non-DECLINED stage). A thin wrapper over `bypassPipelineAndActivate` → the same `activateLead` service — no second implementation. `409` if already active, `422` for every other refusal (including no email on file), both bodies carrying `error`/`message` with the identical sentence. |
| GET | `/api/coach/leads/[leadId]/intake` | Lead intake data |
| GET/PUT | `/api/coach/profile` | Coach profile CRUD |
| POST | `/api/coach/profile-photo` | Upload coach photo |
| GET/PUT | `/api/coach/settings/notifications` | Coach notification settings |
| GET | `/api/coach/marketplace/stats` | Marketplace analytics |
| GET/POST/PUT/DELETE | `/api/coach/templates/*` | Template CRUD |
| POST | `/api/coach/templates/[id]/apply` | Apply template to client |
| GET/POST | `/api/coach/documents/*` | Document library CRUD |

### AI Coach (`/api/client/ai-coach/`, `/api/ops/ai-coach/`, `/ai-coach`)

The 17 `/api/*/ai-coach/*` routes (workspace, sessions, check-ins, concerns,
export, evidence-delete, and the two below) share one wrapper,
`lib/ai-coach/http.ts`'s `aiHttp` — it checks no feature flag. They are
gated by `lockAiClient` per request (profile + entitlement + `mode='AI'` +
an active governed release), not by `FEATURE_AI_COACH_*`. Only the *public
discovery* surface (`/ai-coach`, the `/coaches` promo, and new enrollment)
reads a flag — see the two-gate scope breakdown in the AI Coach data-model
section above; do not generalize it to this whole section. The full route
inventory lives in `docs/ai-coach/`; two of the routes this ticket's fold
adds:

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/client/ai-coach/plans/[id]/finalize` | Finalizes the client's current AI-generated plan version, via `lib/ai-coach/finalization.ts` — resolves FIXTURE vs LIVE from the account and the sole ACTIVE release (T-2000), 503s when neither applies regardless of flags |
| POST | `/api/client/ai-coach/runs` | Creates an `AiCoachRun` (`lib/ai-coach/run-command.ts`) and then (T-2009) schedules a post-response drain of **that one run id** via `after()` from `next/server` → `drainRunNow` (`lib/ai-coach/executor.ts`). `runtime = "nodejs"`, `maxDuration = 120`. The REST envelope is unchanged; the client cannot observe the kick except by the run reaching a terminal status sooner |
| POST | `/api/client/ai-coach/runs/[runId]/retry` | Same shape (T-2009): the kick targets the **new** retry run's id from the result, never the terminal original named in the path |
| GET/POST | `/api/ops/ai-coach/governance` | Governance-grant-gated kill-switch and reviewed-artifact publish/revoke operations, via `lib/ai-coach/operations.ts` and `lib/ai-coach/artifacts/repository.ts` — no route can activate a live release (see the data-model section above) |

**Intake v2 (T-2002/T-2024).** `POST /api/client/ai-coach/commands` is unchanged in
route shape; three of its operations gained a v2 branch, all validated in
`lib/ai-coach/client-commands.ts` and `lib/ai-coach/intake.ts`:
- `SAVE_INTAKE` — `answers` accepts any subset of v1 + v2 intake fields
  (`intakeAnswersSchema.partial()`, still permissive on read). Sending
  `allergies` or `allergenDeclarations` is always a 422 (allergen state only
  moves through `ALLERGIES`); sending `dietaryRestrictions` once a
  `dietaryPattern` already exists (draft or confirmed) is a 422.
- `ALLERGIES` — a two-shape command: exactly one of `allergies` (v1 string
  array, unchanged) or `allergenDeclarations` (v2 structured object) must be
  present. The v2 branch derives the legacy `allergies` token array via the
  single writer `lib/ai-coach/intake-allergens.ts#deriveLegacyAllergyTokens`
  and computes `newConcern` from a canonical content hash
  (`canonicalDeclarations` + `contentHash`) instead of the v1 lowercase
  string comparison, so a narrowing (e.g. adding a specificity under an
  already-declared category) still bumps `safetyRevision` and invalidates
  proposals.
- `CONFIRM_INTAKE` — branches on `answers.intakeVersion`. `intakeVersion: 2`
  is validated against `intakeV2ConfirmSchema` (the write-time completeness
  schema — every v1 field plus every v2 status field, `allergenDeclarations`,
  `dietaryPattern`, `dislikes`, `cuisinePreferences` required; the governed
  value fields stay conditionally required by `superRefine` against their
  status). The server sets `capturedAt` and derives `allergies`/
  `dietaryRestrictions` — a client-supplied value for any of those three is
  rejected. **S-16:** the seven bookkeeping *status* fields (`ageStatus`,
  `energyMethodPopulationCategoryStatus`, `physicalActivityCategoryStatus`,
  `bodyMeasurementStatus`, `goalStatus`, `trainingContextStatus`,
  `cookingAccessStatus`) are defaulted server-side to `UNKNOWN` when absent
  (`applyIntakeV2ConfirmDefaults`, `lib/ai-coach/intake-contract.ts`) so a
  client that was never shown a governed question is not 422'd about it.
  `UNKNOWN` is the restrictive value: the governed values must then be absent
  and personalized nutrition stays pending. The default only ever *fills* —
  an answered status is never overwritten, `CONFIRMED` is never inferred from
  the presence of a value, and no clinical or safety field
  (`allergenDeclarations`, `dietaryPattern`, `dislikes`,
  `cuisinePreferences`) is defaulted at all. A v1-shaped confirm (no `intakeVersion`) against a client whose
  profile already holds `intakeVersion: 2` is rejected `422` (`"Update
  Steadfast to change your intake."`) so an old app build can never silently
  downgrade a v2 profile.

The workspace DTO (`GET /api/client/ai-coach/workspace`, `lib/queries/ai-coach.ts`)
gained one new top-level field, `intakeSchemaVersions: [1, 2]` — a
capability list so a client newer than the backend can detect it and
degrade instead of eating an opaque 422. `schemaVersion` stays `1`; the
shipped iOS build hard-fails on anything else.

S-19 added two more top-level fields, both additive:

- `safetyDisclosureCompleted: boolean` — whether an `AiSafetyDisclosureEvent`
  row exists for the client. This is the *same* row `CONFIRM_INTAKE`'s guard
  reads (`hasRecordedSafetyDisclosure`, `lib/ai-coach/safety.ts`), so a client
  deciding whether to ask the safety questions can no longer disagree with the
  server and take a `422 "Complete the safety questions first."` it has no way
  to satisfy. Never derive this from `confirmedIntake`.
- `safetyRestriction: { disposition, restrictedDomains[], planRequestBlocked,
  clientCanResolve: false, resolvedBy: "AUTHORIZED_REVIEWER" } | null` — the client-readable projection of the gate
  `requestAiRun` enforces. `planRequestBlocked` and the run guard are the same
  function (`planRequestIsSafetyBlocked`, `lib/ai-coach/safety-restriction.ts`),
  so the UI can state the refusal instead of the client discovering it as a
  `SAFETY_RESTRICTED` 409. Nothing in this projection lifts a restriction:
  `resolveAiSafety` remains the only path, and `clientCanResolve` is a `false`
  literal on purpose — a client asserting they are safe would turn the gate
  into a checkbox.

`/ai-coach` (`app/ai-coach/page.tsx`, added to `proxy.ts`'s public routes) is
the public, unauthenticated discovery page — `notFound()` unless both the
enrollment flag and the governed activation row are satisfied. The
`/coaches` directory also renders a promo aside under the same two-gate
condition (`lib/ai-coach/discovery.ts`).

### Shared & Public

| Method | Endpoint | Purpose |
|---|---|---|
| GET/POST | `/api/messages` | DM thread messages |
| DELETE | `/api/messages/[messageId]` | Delete message |
| GET | `/api/messages/weeks` | Available message weeks |
| POST | `/api/actions/account-deletion` | Request account deletion |
| POST | `/api/actions/account-deletion/cancel` | Cancel deletion |
| POST | `/api/app-events` | Authenticated, bounded iOS handled-error diagnostics; no response or request content is accepted or persisted |
| GET | `/api/health` | Unauthenticated liveness: build sha, DB reachability and migration ledger; no auth or PII |
| GET | `/api/public/coaches` | Public coach listings (marketplace) |
| GET | `/api/public/coaches/[slug]` | Public coach profile |
| POST | `/api/public/coaching-request` | Submit coaching request (no auth required) |
| POST | `/api/webhooks/clerk` | Clerk user sync webhook |
| GET | `/api/cron/checkin-reminders` | Cron: daily reminder dispatch |
| GET | `/api/cron/ai-coach-executor` | Cron: AI Coach durable job executor sweep (A05, T-503) |
| GET | `/api/cron/purge-deleted-accounts` | Cron: account purge execution |

### Import Pipeline

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/mealplans/upload-url` | Generate signed upload URL |
| POST | `/api/mealplans/parse` | OCR → text extraction |
| POST | `/api/mealplans/parse-text` | Text → AI structured JSON |
| POST | `/api/mealplans/import-plan` | Finalize import into meal plan. Routes through `lib/meal-plans/drafts.ts` + `lib/meal-plans/publish.ts`; a rejected publish returns the same 409 bodies as the coach publish route — `PLAN_NOT_DRAFT`, `PUBLISH_RACE_LOST`, or `PLAN_EMPTY` (an import that parsed no meals). The draft row it just created is deliberately left in place on rejection. |
| POST | `/api/mealplans/modify-plan` | AI plan modification |
| GET | `/api/mealplans/draft` | Get meal plan draft |
| GET | `/api/mealplans/[id]/export` | Export meal plan as PDF |
| POST | `/api/workout-import/upload-url` | Workout signed upload URL |
| POST | `/api/workout-import/parse` | Workout OCR extraction |
| POST | `/api/workout-import/parse-text` | Workout AI structuring |
| POST | `/api/workout-import/import` | Finalize workout import |
| GET | `/api/workout-import/draft` | Get workout draft |
| GET | `/api/training-programs/[id]/export` | Export training program PDF |

---

## External Services

| Service | Usage | Keys |
|---|---|---|
| **Clerk** | Authentication (sign-in/up, JWT sessions, webhooks) | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` + `CLERK_SECRET_KEY` |
| **Neon (PostgreSQL)** | Primary database | `DATABASE_URL` |
| **Supabase** | File storage (photos, documents, imports) | `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` |
| **Google Cloud Vision** | OCR text extraction from meal plan images/PDFs | `GOOGLE_CLOUD_VISION_API_KEY` |
| **OpenAI** | Meal plan/workout structuring, AI plan assistant | `OPENAI_API_KEY` |
| **Twilio** | SMS notifications | `TWILIO_ACCOUNT_SID` + `TWILIO_AUTH_TOKEN` + `TWILIO_PHONE_NUMBER` |
| **Resend** | Transactional email | `RESEND_API_KEY` |
| **Vercel** | Hosting, cron jobs, analytics | Managed via Vercel dashboard |
| **APNs** | iOS push notifications | `APNS_KEY_ID` + `APNS_TEAM_ID` + `APNS_AUTH_KEY` (P8) |

> **Security:** Service-role keys, API secrets, and AI keys live server-side only. The only `NEXT_PUBLIC_*` keys are Clerk's publishable key and Supabase's public URL. No secrets in client code.

---

## Key Conventions

### Permanent Dark Mode
- No light-mode conditionals — always `dark` class on `<html>`
- Background: pure black (`bg-black`)
- Typography: white text, Sora (body) + Chakra Petch (headings) + Geist Mono (code)

### Design System
- Design tokens documented in `design-system/steadfast/MASTER.md`
- Page-specific overrides in `design-system/steadfast/pages/`
- Custom CSS components in `globals.css` (~52KB, extensive)
- Glass cards: `sf-surface-card`, `sf-glass-card` components
- Accent: Orange/ember palette

### Prisma Patterns
- Import `PrismaClient` from `@/app/generated/prisma/client`
- Import enums from `@/app/generated/prisma/enums`
- **Always use explicit `select:`** on CoachClient queries (never `include` without `select` — Neon adapter crashes on `Int[]/Json` columns)
- DB singleton via Proxy in `lib/db.ts`

### Auth Pattern
- All protected pages call `getCurrentDbUser()` → returns full User record
- Coach actions call `verifyCoachAccessToClient(clientId)` → checks CoachClient table
- JIT user creation if Clerk webhook hasn't synced yet
- Roles stored in both Clerk `publicMetadata` and DB `User.activeRole`

### Server Actions
- All in `app/actions/` with `"use server"` directive
- Zod validation on all inputs
- Auth + role + ownership verification before any mutation
- Return typed results (not throwing — caller handles)

### Release Discipline
- `release.sh` runs: build → lint → localhost check → test key scan → console.log audit → Prisma include audit
- Failing checks block deploy
- Vercel auto-deploys from `main` branch

### Observability
No error-monitoring SDK is wired in yet (T-924 adds Sentry). Until then, `lib/observability/` (T-920) is the
one place a "silently degraded" code path — content that disagrees with its own mode, a lookup that misses
with no fallback, a merge that drops keys — announces itself. It exists because three production incidents
(a mislabelled meal plan, dropped `planExtras`, an empty training tab) threw no exception at all, so a stock
error tracker would have caught none of them.

- `lib/observability/report.ts` — `reportAnomaly(evt, opts)` (level `warning`) and `reportServerError(evt,
  error, opts)` (level `error`) are the only two entry points. Both are synchronous, never throw, never
  `await`, and never run inside a `db.$transaction`. A branch that knowingly degrades calls `reportAnomaly`
  from the shared service it lives in (never from a route handler or component) — never a hand-rolled
  `console.error`.
- `ObservabilityEvent` (same file) is a **closed** type — no `extra: Record<string, unknown>` map, no index
  signature. A new field is an architect decision, not a cast.
- `lib/observability/redact.ts` — `redactContext(context, allow)` keeps only allow-listed keys whose value is
  a string/number/boolean, scrubbing every string against emails, E.164 phones, JWTs, `sk_`/`pk_`/`whsec_`
  keys, any URL with a query string, and any base64-looking run over 64 chars (truncated to 120 chars).
  `sanitizeErrorMessage(error)` returns the message **only** for `AiCoachError`, `Prisma.PrismaClientKnownRequestError`
  and `ZodError` (200-char cap); anything else emits only the constructor name. `routePattern(pathname)` strips
  the query string and replaces id-shaped segments with `[id]`. `safeFrames(stack)` reduces a stack trace to
  our own `"file:line"` frames, dropping every `node_modules` line.
- `lib/observability/sinks.ts` — `activeSinks()` returns `[consoleSink]`, which writes one line of JSON to
  `console.error`, greppable by its `sf.`-prefixed `evt`. This is the single extension point T-924 edits to
  add Sentry; nothing else in the codebase may know a third-party sink exists.
- `instrumentation.ts` reports uncaught route, Server Action and RSC errors through `reportServerError`.
  It reads only the request path and method; request headers are never read or forwarded.
- `lib/observability/events.ts` — owns the frozen event names and their `context` allow-lists, so a call
  site cannot typo an event name or widen an allow-list inline:

  | `evt` | fires from | meaning |
  |---|---|---|
  | `sf.training.week_empty_with_history` | `getTrainingProgramForReview` (`lib/queries/training-programs.ts`), called from the two **web** coach training pages under `app/coach/clients/[clientId]/**` | the requested week has no DRAFT/PUBLISHED program but the client has one in another week — the T-803 shape (no cross-week fallback). **Not wired to iOS**: `app/api/coach/clients/[clientId]/training/route.ts` re-implements this lookup inline rather than calling the shared query, so an iOS coach hitting the same empty state emits no beacon today. Coverage extends to iOS once that route is reconciled onto `hotfix/T-803-training-week-fallback`, which rewrites it to call the shared function. |
  | `sf.mealplan.mode_payload_disagreement` | `publishMealPlanTarget` (`lib/meal-plans/publish.ts`) | publish rejected as empty for its own `planMode` while the other representation on the row has content — the T-800 shape |
  | `sf.mealplan.save_dropped_keys` | `saveMealPlanDraftContent` (`lib/meal-plans/drafts.ts`) | a save's `planExtras` payload omits a top-level key the stored row has — the T-841 shape |
  | `ios.api.decode_failed` | iOS `APIService.request<T>` | a typed response could not be decoded; route pattern and schema coding path only, never response content |
  | `ios.api.server_error` | iOS `APIService.request<T>` | a non-401 response failed; route pattern and status code only, never response content |
  | `sf.server.unhandled` | root `instrumentation.ts` | an uncaught server route, Server Action or RSC error |
  | `sf.route.failed` | caught 5xx branches on critical coach/client routes | a route returned its existing generic failure response after reporting the thrown error |
  | `sf.webhook.failed` | Stripe and Clerk webhook catches | signature or event-processing failure, with provider/phase and event type only |
  | `sf.cron.failed` | reminder, purge and storage-cleanup catches | an independent cron phase failed while the remaining phases kept running |
  | `sf.aicoach.envelope_failed` | `aiHttp` unknown-error branch | an unexpected error was converted to the existing `TEMPORARILY_UNAVAILABLE` response |
- `lib/observability/critical-paths.ts` owns the route patterns where a 5xx means a coach or client cannot
  complete their work: meal-plan and training save/publish, check-in submit, messages and meal-plan import.
  T-923 consumes this list as alerting policy instead of maintaining another copy.
- Server Actions that catch their own error and return `{ error }` are not captured; only those that throw.
- `POST /api/app-events` accepts the two closed `ios.*` event names from authenticated app sessions. It
  bounds and validates every scalar, rewrites route IDs server-side, applies a per-user quota, and emits
  through the same sinks with `platform: "ios"`. Nothing is stored in Postgres. Set
  `APP_EVENTS_INGEST_DISABLED=true` for an emergency 204 no-op without an app update.
- `lib/observability/release.ts` — `releaseId()` and `deployEnv()`, memoized at module scope, read two
  Vercel-injected environment variables (never set locally, never in `.env.example`):

  | Variable | Injected by | Read as |
  |---|---|---|
  | `VERCEL_GIT_COMMIT_SHA` | Vercel (build time) | `release` — first 7 chars, or `"local"` when unset |
  | `VERCEL_ENV` | Vercel (build + runtime) | `env` — `"production"` \| `"preview"` \| `"development"` (default) |
- `GET /api/health` is public and returns only nine bounded scalars: status, short release, deploy class,
  DB reachability, migration-ledger state/counts, elapsed milliseconds and timestamp. It never returns a
  database host/name/user/URL, migration name, runtime/package version, environment variable, stack trace,
  driver message, business count, user identifier, deployment URL or feature flag. The single ledger query
  is shared in-process for 10 seconds and times out after 2 seconds.

### Font Size
- All inputs: `font-size: max(1rem, 16px)` (prevents iOS zoom)
- Minimum 48px tap targets for interactive elements

---

## Cron Jobs

| Schedule | Endpoint | Purpose |
|---|---|---|
| Daily 19:00 UTC | `/api/cron/checkin-reminders` | Sends check-in reminders (email, SMS, push) based on cadence config; also runs the account-purge and storage-cleanup sweeps piggybacked in the same invocation (F08) |
| Daily 04:05 UTC | `/api/cron/ai-coach-executor` | AI Coach durable job executor (A05) — reconciles expired leases/due retries and claims up to 3 QUEUED runs per sweep; inert (zero database access) while `FEATURE_AI_COACH_GENERATION` is unset (T-503). `vercel.json`: `5 4 * * *` |
| Daily 04:00 UTC | `/api/cron/purge-deleted-accounts` | Purges accounts past 30-day grace period (FK-safe deletion order) — a second, independent daily drain pass alongside the 19:00 piggyback above (T-503) |

A fourth entry, `/api/cron/ai-coach-alerts` at `:35` hourly, is reserved for T-998 (alert evaluator);
it must not renumber or reorder the three entries above.

The executor route always returns 200. A healthy inert sweep body has no `paused` key
(`{"disabled":true,...}`); `{"paused":true,"reason":"TEMPORARILY_UNAVAILABLE"}` means generation is
blocked (kill switch or no ready live release) and needs investigating despite the 200 status.

`/api/cron/ai-coach-executor` is scheduled by T-503 (owns `vercel.json`'s entry and the exact
cadence, currently `5 4 * * *`). `runExecutorSweep` advances QUEUED `AiCoachRun`s one
stage at a time, and (T-502) runs the acceptance-notification drain
(`lib/ai-coach/acceptance-notifications.ts`) as its first phase, gated independently on
`FEATURE_AI_COACH_PUBLICATION`.

**The sweep is the only guaranteed drain (T-2009).** The two run-creating routes above also schedule
an enqueue-time kick, which is what makes a freshly requested plan start within seconds instead of at
the next sweep — but it is *best-effort*: a kick that never scheduled (no `waitUntil` in the runtime),
or whose invocation was torn down mid-drain, leaves the run for the next sweep to reconcile and
finish. Nothing in the system may depend on the kick having run, and nothing but the sweep may
reconcile. `drainRunNow` claims through the same `claimQueuedRun` conditional update the sweep uses,
so a run can never be executed twice; it never reconciles, never selects rows and never touches an id
but its own; and it never writes FAILED itself — every terminal transition goes through the same
`lib/ai-coach/runs.ts` accounting. One `sf.aicoach.run_kick` beacon is emitted per scheduling attempt
(`outcome` only; no client, plan or failure detail).

---

## Testing

| Layer | Tool | Location |
|---|---|---|
| Unit | Vitest | `tests/unit/` |
| Smoke | Vitest (SMOKE=1) | `tests/smoke/` |
| E2E | Playwright | `tests/e2e/` |

```bash
pnpm test                  # Unit tests
pnpm run test:smoke        # Smoke tests
pnpm exec playwright test  # E2E tests
```

### Client shopping list

`/client/shopping-list` projects the authenticated client's active, visible human
meal plan or accepted AI meals into a daily checklist. AI labels resolve against
the matching reviewed food catalog; paused nutrition and unavailable plans remain
empty. The shared day resolver keeps human plan overrides consistent. No data is
persisted, and shopping checkboxes do not change adherence. See
[client-shopping-list.md](docs/client-shopping-list.md) for quantity and privacy rules.
