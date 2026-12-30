# CrawlSite.si web app

Full-stack SaaS for automated Answer Engine Optimization (AEO): marketing site, auth,
Dodo Payments subscriptions, a customer dashboard, and a background worker that audits
each customer's website and writes the fixes.

**Flow:** a customer signs up → enters their website URL and picks a plan → pays on Dodo's
hosted checkout → the subscription activates (via webhook, or verified directly with Dodo
on the return page) → the worker crawls the site, scores it, and generates fixes → audits
repeat automatically on the plan's schedule for as long as the subscription is active.

## Stack

| Part | Tech |
| --- | --- |
| Frontend + API | Next.js 16 (App Router, Cache Components, Route Handlers), React 19, Tailwind CSS 4 |
| Automation | Node.js worker (`worker/index.ts`) with a Postgres-backed job queue |
| Database | PostgreSQL + Drizzle ORM (SQL migrations in `drizzle/`) |
| Auth | Email + password (scrypt) and Google OAuth, database sessions in HttpOnly cookies, password reset |
| Payments | Dodo Payments: checkout sessions, Standard Webhooks, customer portal |
| AI fixes | Anthropic Claude (optional) with structured outputs |
| Email | Resend (optional; printed to the log when not configured) |

## Run it locally

Requirements: Node.js 20.12+ and PostgreSQL 14+ (UTF-8). Commands run from this `web/` folder.

```bash
npm install
cp .env.example .env.local        # then fill in the values (see below)
docker compose up -d              # local Postgres, or point DATABASE_URL at Neon/Supabase
npm run db:migrate                # create the tables
npm run dev                       # web app on http://localhost:3000 + the worker
```

`npm run dev` starts **both** the Next.js app and the worker. Audits only run while the
worker is running.

> Windows PowerShell may block `npm` with an execution-policy error. Use `npm.cmd`
> instead (e.g. `npm.cmd run dev`) or run the commands from Command Prompt.

## Set up Dodo Payments

Start in **test mode** (`DODO_PAYMENTS_ENVIRONMENT=test_mode`) and switch to `live_mode`
when you're ready to take real payments.

1. **Products** (Dashboard → Products → Create): create seven **subscription** products: a
   monthly one for each paid plan and a yearly one for Starter, Growth and Pro:

   | Plan | Monthly product (billed every 1 month) | Yearly product (billed every 1 year) |
   |---|---|---|
   | Starter | $9 → `DODO_PRODUCT_ID_STARTER` | $90 → `DODO_PRODUCT_ID_STARTER_YEARLY` |
   | Growth | $29 → `DODO_PRODUCT_ID_GROWTH` | $290 → `DODO_PRODUCT_ID_GROWTH_YEARLY` |
   | Pro | $79 → `DODO_PRODUCT_ID_PRO` | $790 → `DODO_PRODUCT_ID_PRO_YEARLY` |
   | Agency (retired) | $800 → `DODO_PRODUCT_ID_AGENCY`. Only needed while someone is still subscribed to it | none |

   Agency plans with credits (`/dashboard/agency`) are sold once their products are set. Subscriptions, monthly:
   $49 → `DODO_PRODUCT_ID_AGENCY_STARTER`, $197 → `DODO_PRODUCT_ID_AGENCY_GROWTH`, $497 →
   `DODO_PRODUCT_ID_AGENCY_SCALE`. One-time: $39 → `DODO_PRODUCT_ID_CREDITS_25`, $139 →
   `DODO_PRODUCT_ID_CREDITS_100`. The webhook must also send `refund.succeeded` and `dispute.lost`. Changing
   or cancelling a plan needs an API key with `subscriptions:write`.

   Set the **subscription period longer than the billing frequency** (e.g. 10 years). If
   they're equal, Dodo ends the subscription after a single charge. Copy each product id
   (`pdt_...`) into the variable above. Until a yearly product is set, customers who pick
   yearly billing for that plan are asked to choose monthly instead.
   The Free plan needs no product: Free websites activate immediately, without a checkout.
   Product ids differ between test and live mode, so use the ones from the mode you're running.
2. **API key** (Developer → API Keys): put it in `DODO_PAYMENTS_API_KEY`.
3. **Webhook** (Developer → Webhooks → Add endpoint):
   - URL: `https://YOUR_DOMAIN/api/webhooks/dodo`
   - Events: all `subscription.*` events and `payment.succeeded`
   - Copy the signing secret (`whsec_...`) into `DODO_PAYMENTS_WEBHOOK_KEY`.
4. Make sure `APP_URL` is your public URL. It's used for the checkout return URL.

Prices shown on the site come from `src/lib/plans.ts`; the amount actually charged comes
from the Dodo product. Keep the two in sync, along with plan limits (pages per audit,
audit frequency, AI fixes per audit).

**Local development without a public URL:** webhooks can't reach `localhost`, but you don't
need them to test. After paying with a Dodo test card you're sent back to
`/dashboard/checkout/<websiteId>`, which verifies the payment directly with the Dodo API
and activates the subscription. Lifecycle changes made later in Dodo (renewals,
cancellations, failed payments) need the webhook, so use a tunnel (e.g. ngrok) or the Dodo
CLI (`dodo wh listen`) to receive them locally.

## Set up Google OAuth (optional)

Google sign-in is optional and only works when `GOOGLE_CLIENT_ID` and
`GOOGLE_CLIENT_SECRET` are set in `.env.local`.

1. In the [Google Cloud Console](https://console.cloud.google.com/), create a project
   and enable the Google Identity Services API.
2. **APIs & Services → Credentials → Create credentials → OAuth client ID** →
   Application type **Web application**.
3. Add an **Authorized redirect URI**:
   `https://YOUR_DOMAIN/api/auth/google/callback` (use `http://localhost:3000/api/auth/google/callback` locally).
4. Copy the client ID and client secret into `GOOGLE_CLIENT_ID` and
   `GOOGLE_CLIENT_SECRET`.
5. Run `npm run db:migrate` to add the `google_id` column and make the password
   hash optional (Google-only accounts have no password).

Users can sign up/sign in with Google from the login and create-account pages, and
connect or disconnect their Google account from **Settings**.

## Set up report domains (optional)

Agency Scale customers can show client reports on their own subdomain (e.g. `reports.agency.com`). This
needs the site to run on Vercel. Until it's set up, the feature is hidden and the pricing page says "coming soon".

1. In Vercel, open **Account Settings → Tokens** and create a token for the team that owns the project.
2. In the project's production environment variables, set `VERCEL_API_TOKEN` to it, and `VERCEL_TEAM_ID` if the
   project belongs to a team. Vercel sets `VERCEL_PROJECT_ID` itself while system environment variables are
   exposed; elsewhere, copy it from the project's settings.
3. If the site moves away from `crawlsite.si`, change the hostname in `src/proxy.ts` too.

An agency adds a CNAME and a TXT record. The TXT record proves it controls the domain; only then is the domain
added to the Vercel project. The domain serves `/r/...` and nothing else.

## How the billing integration works

- **Checkout:** `POST /api/websites` validates the URL (DNS, public IP, reachability), saves
  the website as `pending_payment`, then creates a Dodo checkout session with the website
  id, user id and plan in `metadata`, and stores the session id.
- **Activation:** `subscription.*` webhooks are signature-verified, deduplicated by
  `webhook-id`, and applied with row locks. A subscription is matched to a website by an
  existing link, by our stored checkout session (`payment.succeeded`), or by metadata.
- **Lifecycle:** `active` and `past_due` run the automation; `on_hold`, `paused`,
  `cancelled`, `expired` and `failed` stop it. Customers cancel at period end from the
  dashboard, and manage cards and invoices in the Dodo customer portal.
- **Edge cases handled:** duplicate payments for one website are flagged on the billing page,
  a website removed before its payment completed is restored, and stale or replayed
  webhooks are rejected.

## What the automation does

Each audit (worker) crawls up to the plan's page limit and checks:

- AI crawler access in robots.txt (GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot,
  PerplexityBot and others) and Googlebot/Bingbot access, sitemaps and llms.txt
- Whether a firewall or CDN (e.g. Cloudflare's "Block AI bots") turns AI crawlers away even
  when robots.txt allows them: the homepage is fetched with each AI crawler's user agent
- Titles, meta descriptions, canonical tags, noindex, H1 and heading structure, image alt text
- Broken links (with the page that links to them) and sitemap entries that error, redirect or are noindex
- Core Web Vitals (LCP, INP, CLS) and the mobile performance score from Google PageSpeed
  Insights, using real Chrome user data when Google has it
- JSON-LD validity and presence, thin content, answer-first intros, author/date signals
- Content that only appears with JavaScript (invisible to most AI crawlers)

**Real visibility:** the same tracked customer questions are asked to AI search every audit,
several times each (answers vary between runs), on every configured engine (Claude search
with `ANTHROPIC_API_KEY`, ChatGPT search with `OPENAI_API_KEY`). The report shows the
citation rate, when the brand is named without a link, the trend per question, which
third-party sites mention the brand, and which sites AI trusts that don't mention it yet.

It then writes fixes: a corrected robots.txt (keeping existing path rules), an llms.txt
built from the site's pages, Organization/WebSite JSON-LD, and (with an AI key)
AI-written titles and descriptions, answer-first summaries and FAQ sections with FAQPage
markup, all grounded in each page's text. Claims the model can't support are flagged for
review. **Fixes are suggestions only; the site is never modified.**

| Variable | Purpose |
| --- | --- |
| `PAGESPEED_API_KEY` | Google PageSpeed Insights key (free, Google Cloud console). Strongly recommended: without it Google's shared quota is usually used up and Core Web Vitals show as "not measured". |
| `VISIBILITY_ENGINES` | Optional, e.g. `anthropic` or `anthropic,openai`. Defaults to every engine with a key. Each engine multiplies visibility cost. |

The worker claims jobs with `FOR UPDATE SKIP LOCKED`, so you can run several worker
processes. It prioritizes Pro sites, re-queues audits interrupted by a crash, schedules
recurring audits, and prunes old crawl detail. Crawling is SSRF-protected: every
connection is checked against private, loopback and metadata IP ranges at connect time.

## Deploy

You need three things: the Next.js app, the always-on worker, and Postgres. Set the same
environment variables for the app and the worker.

```bash
npm ci
npm run build
npm run db:migrate      # on every deploy, before starting the new version
npm run start           # web app (PORT defaults to 3000)
npm run worker          # worker, as a separate process/service
```

- **Single server / Railway / Render / Fly.io:** run the web app and the worker as two
  services from this folder, or one service with `npm run start:all`.
- **Vercel + a worker host:** deploy the app to Vercel (root directory `web`) and run
  `npm run worker` on Railway, Render or Fly.io, sharing one database (e.g. Neon).

Production checklist: `APP_URL` uses `https://` (enables Secure cookies), the Dodo webhook
points at the production URL, `DODO_PAYMENTS_ENVIRONMENT=live_mode` with live keys and live
product ids, and `RESEND_API_KEY`/`EMAIL_FROM` are set so password resets and contact form
messages are delivered. Contact messages go to the address in
`src/lib/constants.ts`, which the site also shows, unless `CONTACT_EMAIL` names another inbox. If
you run behind Cloudflare or Fly.io, set `TRUSTED_IP_HEADER` for accurate rate limiting.
Review the Terms, Privacy and Refund pages (`src/app/(marketing)`) before going live;
Dodo checks them during merchant verification.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Next.js dev server + worker (auto-restart) |
| `npm run build` / `npm run start` | Production build / server |
| `npm run worker` | Run the automation worker |
| `npm run start:all` | Production server + worker in one process group |
| `npm run db:migrate` | Apply migrations |
| `npm run db:generate` | Create a migration after editing `src/db/schema.ts` |
| `npm run db:studio` | Browse the database |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |

## Project layout

```
src/app/(marketing)     landing, pricing, legal pages, /bot
src/app/(auth)          login, signup, forgot/reset password
src/app/dashboard       websites, website report, checkout return, billing, settings
src/app/api             auth, websites, drafts, exports, billing portal, Dodo webhook
src/lib/aeo             crawler, page analysis, scoring, AI drafts, site fixes, audit runner
src/lib/billing.ts      Dodo subscription → website sync (idempotent)
src/lib/net             SSRF-safe HTTP client
src/lib/server          sessions, passwords, API helpers, checkout
src/db                  Drizzle schema and client
worker/index.ts         job queue, scheduler, stale-job recovery, cleanup
```
