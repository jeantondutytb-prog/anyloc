# Admin Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a mobile-first admin dashboard at `/admin` showing live business metrics (revenue, users, funnel) in a dark premium UI, pinnable on iPhone home screen.

**Architecture:** Server-side API route `/api/admin/metrics` aggregates data from Stripe, Supabase and PostHog, keyed by time period. A thin client component fetches that endpoint on mount and when the period changes. The admin layout guards access via the existing `isAdminEmail()` check. Dark theme is scoped to the admin route via CSS variables on the layout wrapper.

**Tech Stack:** Next.js 16 App Router, Stripe SDK (existing), Supabase admin client (existing), PostHog API (personal API key), Tailwind CSS v4, no chart library (SVG line chart).

**Spec:** Verbal approval — option A (route in existing app), dark theme inspired by "Client space" reference, metrics: revenue/MRR/subscriptions/churn, users/signups/platform, visitors/funnel. Period selector: today/yesterday/week/30d/90d.

## Global Constraints

- Next.js 16.4.6 — follow `node_modules/next/dist/docs/` for any API questions
- Tailwind CSS v4 with `@theme inline` — existing CSS variables in `globals.css`
- All API keys stay server-side — the client component fetches `/api/admin/metrics`, never calls Stripe/PostHog/Supabase directly
- Admin emails in `ANYLOC_ADMIN_EMAILS` env var — use existing `isAdminEmail()` from `@/lib/subscription`
- PostHog API host: `process.env.NEXT_PUBLIC_POSTHOG_HOST` (EU), personal key: `process.env.PERSONAL_API_KEY_POSTHOG`
- UI copy in French
- `noindex` on all admin pages

## Review Focus

1. **Unauthenticated access to `/api/admin/metrics`** — the route must reject requests without a valid admin session, not just the page layout
2. **PostHog API rate limits** — the funnel query can be slow; the UI should handle loading and errors gracefully
3. **Stripe API pagination** — listing subscriptions/charges for 90 days may exceed a single page; use `auto_pagination` or handle `has_more`
4. **Period boundary timezone** — "today" and "yesterday" should use Europe/Paris, not UTC, since all users are in France
5. **Empty state on fresh deploy** — when Stripe has zero data, the dashboard should show zeros, not crash

---

### Task 1: Admin layout & auth guard

**Files:**
- Create: `src/app/admin/layout.tsx`
- Create: `src/app/admin/page.tsx` (placeholder, replaced in Task 3)

**Interfaces:**
- Consumes: `getAuthenticatedUser()` and `isAdminEmail()` from `@/lib/subscription`
- Produces: Authenticated admin layout wrapper with dark theme class, used by all `/admin/*` pages

- [ ] **Step 1: Create `src/app/admin/layout.tsx`**

Server component. Call `getAuthenticatedUser()` → if no user, `redirect("/login?next=/admin")`. Then check `isAdminEmail(user.email)` → if false, `redirect("/dashboard")`. Wrap children in a `<div className="admin-dark">` with dark CSS variables. Export `noIndexMetadata` as `metadata`.

- [ ] **Step 2: Create `src/app/admin/page.tsx`**

Placeholder server component: renders `<p>Chargement…</p>`. Will be replaced in Task 3.

- [ ] **Step 3: Verify access control manually**

Start dev server, visit `/admin` logged out → should redirect to `/login`. Visit logged in as non-admin → should redirect to `/dashboard`.

- [ ] **Step 4: Commit**

```bash
git add src/app/admin/
git commit -m "feat(admin): add admin layout with auth guard"
```

---

### Task 2: Metrics API route

**Files:**
- Create: `src/app/api/admin/metrics/route.ts`
- Create: `src/lib/admin-metrics.ts`

**Interfaces:**
- Consumes: `stripe` from `@/lib/stripe`, `createAdminClient()` from `@/lib/supabase/admin`, `PERSONAL_API_KEY_POSTHOG` env var, `getAuthenticatedUser()` and `isAdminEmail()` from `@/lib/subscription`
- Produces: `GET /api/admin/metrics?period=today|yesterday|week|30d|90d` → JSON:

```ts
type AdminMetrics = {
  period: string;
  revenue: { total: number; currency: string; byDay: { date: string; amount: number }[] };
  mrr: number;
  subscriptions: { active: number; new: number; churned: number };
  users: { total: number; new: number; ios: number; android: number };
  visitors: { total: number; byDay: { date: string; count: number }[] };
  funnel: { step: string; count: number }[];
};
```

- [ ] **Step 1: Create `src/lib/admin-metrics.ts` with period date helpers**

Export `getPeriodRange(period: string): { from: Date; to: Date }` — computes start/end dates in Europe/Paris timezone. Periods: `today` (00:00 today → now), `yesterday` (00:00 yesterday → 23:59:59 yesterday), `week` (Monday 00:00 this week → now), `30d` (30 days ago 00:00 → now), `90d` (90 days ago 00:00 → now).

- [ ] **Step 2: Add `fetchStripeMetrics(from: Date, to: Date)` to `admin-metrics.ts`**

Uses existing `stripe` client. Fetches:
- `stripe.charges.list({ created: { gte, lte } })` with auto-pagination → sum `amount` for revenue, group by day for `byDay`
- `stripe.subscriptions.list({ status: "active" })` → count for `active`
- `stripe.subscriptions.list({ created: { gte, lte } })` → count for `new`
- `stripe.subscriptions.list({ status: "canceled", canceled_at: { gte, lte } })` → count for `churned`
- MRR: active subscriptions × plan amount (use `items.data[0].price.unit_amount`)

Returns `{ revenue, mrr, subscriptions }` matching the type above. Currency is EUR (divide amounts by 100).

- [ ] **Step 3: Add `fetchSupabaseMetrics(from: Date, to: Date)` to `admin-metrics.ts`**

Uses `createAdminClient()`. Fetches:
- Total users: `profiles` count
- New users in period: `profiles` where `created_at >= from`
- iOS devices: `device_tokens` where `platform = 'ios'`, count distinct `user_id`
- Android devices: `device_tokens` where `platform = 'android'`, count distinct `user_id`

Returns `{ users: { total, new, ios, android } }`.

- [ ] **Step 4: Add `fetchPostHogMetrics(from: Date, to: Date)` to `admin-metrics.ts`**

Uses `PERSONAL_API_KEY_POSTHOG` with fetch against PostHog API (`NEXT_PUBLIC_POSTHOG_HOST`).
- Pageview trend: `GET /api/projects/@current/insights/trend` with `events=[{"id":"$pageview"}]`, `date_from`, `date_to` → extract daily counts
- Funnel: `POST /api/projects/@current/insights/funnel` with steps: `$pageview` → `onboarding_started` → `onboarding_completed` → `paywall_viewed` → `purchase_completed` → extract step counts

Returns `{ visitors, funnel }`. If PostHog key is missing or API fails, return empty arrays (dashboard still shows Stripe/Supabase data).

- [ ] **Step 5: Create `src/app/api/admin/metrics/route.ts`**

Auth guard: call `getAuthenticatedUser()` + `isAdminEmail()` → 401 if not admin. Read `period` from search params (default `today`). Call the three fetch functions in parallel with `Promise.all`. Return `Response.json(combined)`. Set `Cache-Control: private, max-age=60` (1 min cache on client).

- [ ] **Step 6: Verify the endpoint**

```bash
curl -s http://localhost:3000/api/admin/metrics?period=week | jq .
```

Expect: JSON with revenue, users, visitors data (or zeros if no local data). Unauthenticated → 401.

- [ ] **Step 7: Commit**

```bash
git add src/lib/admin-metrics.ts src/app/api/admin/metrics/
git commit -m "feat(admin): add metrics API aggregating Stripe, Supabase, PostHog"
```

---

### Task 3: Dashboard UI

**Files:**
- Replace: `src/app/admin/page.tsx`
- Create: `src/app/admin/admin-dashboard.tsx` (client component)
- Create: `src/app/admin/metric-card.tsx` (client component)
- Create: `src/app/admin/revenue-chart.tsx` (client component)

**Interfaces:**
- Consumes: `GET /api/admin/metrics?period=...` → `AdminMetrics` type from Task 2
- Produces: Full dashboard UI, no downstream consumers

- [ ] **Step 1: Create `src/app/admin/metric-card.tsx`**

Client component. Props: `{ label: string; value: string; icon: ReactNode; change?: number; color: string }`. Renders a dark card (`bg-zinc-900 rounded-2xl p-5`) with colored icon circle, large value text (`text-3xl font-bold text-white`), label in muted, optional percentage change badge (green if positive, red if negative).

- [ ] **Step 2: Create `src/app/admin/revenue-chart.tsx`**

Client component. Props: `{ data: { date: string; amount: number }[]; label: string }`. Renders an SVG line chart: dark background, purple/pink gradient line, X-axis labels (dates), Y-axis labels (amounts), hover tooltip showing date + amount. Mobile-friendly: `viewBox` scales, touch-friendly. Max height 200px.

- [ ] **Step 3: Create `src/app/admin/admin-dashboard.tsx`**

`"use client"` component. State: `period` (default `"today"`), `metrics` (AdminMetrics | null), `loading`, `error`. On mount and period change, fetch `/api/admin/metrics?period=${period}`.

Layout (top to bottom, mobile-first):
1. **Header**: "Bienvenue 👋" + period selector pills (Aujourd'hui, Hier, Semaine, 30j, 90j)
2. **Revenue overview card**: big number (€ formatted), "Revenu sur la période" subtitle, revenue chart below
3. **KPI grid** (2 columns on mobile): MRR, Abonnements actifs, Nouveaux abos, Résiliations
4. **Users grid** (2 columns): Total users, Nouveaux, iOS, Android
5. **Funnel section**: horizontal bar chart showing conversion at each step with percentages

Dark theme: `bg-zinc-950` body, `bg-zinc-900` cards, `text-white` values, `text-zinc-400` labels, purple/pink accents matching `--brand-violet` and `--brand-hot`.

- [ ] **Step 4: Update `src/app/admin/page.tsx`**

Server component. Import and render `<AdminDashboard />`. Keep metadata with noindex.

- [ ] **Step 5: Verify on mobile viewport**

Open browser dev tools, set to iPhone viewport (375×812). Check: all cards stack properly, no horizontal scroll, text is readable, chart scales, period pills are tappable.

- [ ] **Step 6: Commit**

```bash
git add src/app/admin/
git commit -m "feat(admin): add dashboard UI with KPI cards, charts and period selector"
```

---

### Task 4: Dark theme & polish

**Files:**
- Modify: `src/app/globals.css` (add admin dark theme variables)
- Modify: `src/app/admin/layout.tsx` (add admin-dark scope)

**Interfaces:**
- Consumes: Existing CSS variables from `globals.css`
- Produces: Scoped dark theme for `/admin/*` routes

- [ ] **Step 1: Add admin dark theme to `globals.css`**

Add a `.admin-dark` scope with dark CSS variables:
```css
.admin-dark {
  --background: #09090b;
  --foreground: #fafafa;
  --surface: #18181b;
  --surface-muted: #27272a;
  --border: #3f3f46;
  --muted: #a1a1aa;
  --card-bg: #18181b;
}
```

- [ ] **Step 2: Ensure layout wrapper applies the class**

The layout from Task 1 wraps children in `<div className="admin-dark min-h-screen bg-background text-foreground">`. Verify the dark variables cascade properly.

- [ ] **Step 3: Add loading skeleton**

In `admin-dashboard.tsx`, while `loading` is true, show pulsing placeholder cards (animate-pulse, bg-zinc-800 rounded blocks) matching the final layout shape. This prevents layout shift and feels polished on slow connections.

- [ ] **Step 4: Add pull-to-refresh hint**

Add a small "Dernière mise à jour: HH:mm" timestamp at the top, and a refresh button (circular arrow icon) next to the period selector. On tap, re-fetch metrics.

- [ ] **Step 5: Final visual check**

Compare side-by-side with the "Client space" reference: dark bg, big numbers, colored icon cards, line chart, period pills. Adjust spacing/sizes if needed.

- [ ] **Step 6: Commit**

```bash
git add src/app/globals.css src/app/admin/
git commit -m "feat(admin): dark theme, loading skeleton, refresh"
```

---

### Task 5: Funnel visualization

**Files:**
- Create: `src/app/admin/funnel-bars.tsx` (client component)
- Modify: `src/app/admin/admin-dashboard.tsx`

**Interfaces:**
- Consumes: `funnel` array from `AdminMetrics` (Task 2)
- Produces: Horizontal bar chart showing each funnel step

- [ ] **Step 1: Create `src/app/admin/funnel-bars.tsx`**

Client component. Props: `{ steps: { step: string; count: number }[] }`. Renders horizontal bars: first step = 100% width, each subsequent bar proportional to its count vs the first. Labels in French: Visiteurs, Onboarding, Paywall, Clic payer, Achat. Show count and percentage on each bar. Colors: gradient from violet to pink, opacity decreasing per step.

- [ ] **Step 2: Integrate in `admin-dashboard.tsx`**

Add `<FunnelBars steps={metrics.funnel} />` after the users grid. Section header: "Entonnoir de conversion".

- [ ] **Step 3: Verify with real PostHog data**

Deploy to preview or test locally with PostHog credentials. Check funnel steps render correctly and percentages match PostHog's own funnel view.

- [ ] **Step 4: Commit**

```bash
git add src/app/admin/funnel-bars.tsx src/app/admin/admin-dashboard.tsx
git commit -m "feat(admin): add funnel visualization"
```
