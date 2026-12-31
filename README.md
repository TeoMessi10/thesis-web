# Thesis — Web (`thesis-web`)

AI-driven research platform for Nordic retail investors. Type in a company
(e.g. Volvo) and within seconds get a **source-cited** summary of the latest
quarterly report: key figures, CEO quotes, risks, opportunities and valuation.
Users can ask free-text questions and get answers grounded **only** in the
company's actual reports (RAG with citations).

This repo is the **frontend** (Next.js). The backend lives in a separate repo,
[`thesis-api`](https://github.com/TeoMessi10/thesis-api) (Python/FastAPI), and
is reached over REST.

> **Core principle:** never hallucinate numbers. Every claim about a company
> must be traceable to a source (a page number in the report). Citations are
> both the product's credibility and its regulatory shield. This is **not**
> investment advice — it is information and decision support.

---

## What we're building

- **AI workspace.** Logged-in users land on `/dashboard` and ask about any
  indexed company in one question box. The company is identified from the
  question (`resolveQuery()` in `src/lib/companies.ts`) or picked in an optional
  filter. `/dashboard?bolag=EVO&q=...` preselects the filter and asks directly.
- **Company comparison and pages.** `/dashboard/bolag` lists the companies
  with their 1-day, 1-month and 1-year price change; `/{ticker}` (e.g. `/VOLV-B`)
  is an optional deep dive.
- **Market overview.** `/dashboard/marknad` lists all OMXS30 stocks with price
  and 1-day, 1-month and 1-year change in a sortable table, without charts.
- **AI Q&A with citations.** Questions are answered by a thin RAG pipeline in
  the backend; every statement carries a page reference (`s. 12`).
- **Report metrics.** Key figures are extracted from the latest report by the
  backend and shown with the exact value, unit and page number.
- **Live market data.** The market overview, company list and company pages use
  Yahoo Finance; the landing page uses EODHD. Both are fetched server-side only.
- **Auth-gated product.** The AI functionality lives behind login
  (Supabase auth); the landing page is public.
- **A future "thesis tracker"** will watch a user's investment assumptions and
  alert them when broken.

Target audience: Swedish retail investors on Avanza/Nordnet (B2C). UI copy is
primarily in Swedish; code and identifiers are in English.

---

## Data sources (important mental model)

| Concern | Source | Notes |
| --- | --- | --- |
| Landing page quotes and chart, OMXS30 index in the public nav | **EODHD** | Real market data, ~15 min delayed. Server-side only. |
| Company page price and chart (`/{ticker}`), market overview (`/dashboard/marknad`) and company list (`/dashboard/bolag`) | **Yahoo Finance** | Free, no key, ~15 min delayed. Server-side only. |
| Report metrics, AI Q&A answers | **The reports (RAG + Claude)** | Every figure cited to a page number. |

"Fundamentals" like P/E, P/S and dividend yield are **not** included yet — they
come from neither the report (must be computed against the live price) nor the
current EODHD free plan (fundamentals are locked there). See "Known limitations".

---

## Tech stack

- **Next.js 16** (App Router) + **React 19**, **TypeScript** (strict mode)
- **Turbopack** is the default bundler (`next dev` / `next build`). To use
  Webpack instead, opt in with `next dev --webpack` / `next build --webpack`.
- **Tailwind CSS v4** (CSS-first; configured via `@theme` in
  `src/app/globals.css`, no `tailwind.config.ts`)
- **Supabase** for authentication (`@supabase/ssr`)
- **Yahoo Finance** and **EODHD** for market data
- Backend (separate repo): Python/FastAPI, Supabase (Postgres + pgvector),
  OpenAI embeddings, Anthropic Claude. **No LangChain/LlamaIndex.**

---

## Getting started

### Prerequisites

- **Node.js 20.9+**
- The backend [`thesis-api`](https://github.com/TeoMessi10/thesis-api) running
  locally on `http://127.0.0.1:8000` (override with `NEXT_PUBLIC_API_BASE`)
- A Supabase project (URL + anon key)
- Optional: an EODHD API key. Without it the landing page shows demo quotes.

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Create a `.env.local` file in the repo root (it is git-ignored):

```bash
# Supabase — safe to expose to the browser (anon key, RLS-protected)
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key

# Optional. Backend origin without /api/v1. Default: http://127.0.0.1:8000
NEXT_PUBLIC_API_BASE=http://127.0.0.1:8000

# Optional. EODHD — SERVER ONLY. No NEXT_PUBLIC_ prefix: must never reach the browser.
EODHD_API_KEY=your-eodhd-key

# Optional, SERVER ONLY. Shares the market overview's quotes between server
# instances through the `stock_quotes` table. Without it: in-memory cache.
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

> ⚠️ Never add a `NEXT_PUBLIC_` prefix to `EODHD_API_KEY` or
> `SUPABASE_SERVICE_ROLE_KEY`, and never let either reach the browser. The service
> role key bypasses RLS and is only used by `src/lib/quote-store.ts`, for the
> `stock_quotes` table. `src/lib/market.ts` is server-only — do not import it from
> a `"use client"` component; pass fetched data down as props instead.

### 3. Run the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the dev server (Turbopack) |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npm test` | Unit, page and component tests (Node's test runner, needs Node 22.18+) |

---

## How it talks to the backend

The REST client lives in `src/lib/api.ts` (base URL `http://127.0.0.1:8000/api/v1`):

| Function | Endpoint | Purpose |
| --- | --- | --- |
| `getCompanies()` | `GET /companies` | OMXS30 list with report status; falls back to the local catalog |
| `getCompany(ticker)` | `GET /companies/{ticker}` | Company details, `null` on 404 |
| `getMetrics(ticker)` | `GET /companies/{ticker}/metrics` | Key figures extracted from the report (cited) |
| `askCompany(ticker, q)` | `POST /companies/{ticker}/ask` | RAG Q&A answer + sources |

TypeScript types in `src/lib/types.ts` **mirror the backend's Pydantic models**.
When the API contract changes, these types must be updated manually.

---

## Market overview quotes

`getOmxs30Snapshot()` in `src/lib/market.ts` serves `/dashboard/marknad`,
`/dashboard/bolag` and `/api/omxs30-quotes` (login required).
`src/lib/market-hours.ts` decides when the provider is called:

| When (Stockholm time) | Provider calls |
| --- | --- |
| Trading days 09:00–17:30 | At most one refresh per 15 minutes |
| After 17:50 on trading days | One refresh, to store the closing prices |
| Evenings, weekends, holidays | None |

Two exceptions outside trading hours: an empty cache is filled, and if nobody
visited after the last close, the missed closing prices are fetched once.

One refresh runs at a time per server instance. Instances share quotes through
the Supabase table `stock_quotes` (migration in `thesis-api`) when
`SUPABASE_SERVICE_ROLE_KEY` is set. If the key or the table is missing, each
instance uses its own memory. To use another source, implement `QuoteProvider`
(`src/lib/stock-quote.ts`) and pass it in `getOmxs30Snapshot()`.

## Company pages

- **URL:** `/volv-b` redirects to `/VOLV-B`. Unknown tickers return 404
  (`findCompanyByTicker()` in `src/lib/company-lookup.ts`).
- **Price:** the same `getOmxs30Snapshot()` as above.
- **Chart:** `getCompanyHistory()` in `src/lib/market.ts`. The page renders 6
  months; the other periods (1D, 1V, 1M, 1Å, 5Å) are fetched on click through
  `/api/price-history` (login required). History is cached in memory per company
  and period, and refreshed by the same rules as the quotes.
- **Questions about another company** are not answered from the page's report.
  `AskBox` asks which company is meant and links to the other company's page.

---

## Authentication flow

- `src/lib/supabase/client.ts` — browser client (Client Components)
- `src/lib/supabase/server.ts` — server client (Server Components, Route Handlers)
- `src/lib/supabase/middleware.ts` — `updateSession` refreshes tokens
- `src/proxy.ts` — Next.js 16 proxy (formerly `middleware.ts`) wires it all up

Protected routes (`/dashboard`, `/dashboard/bolag`, `/dashboard/marknad`,
`/{ticker}`) call
`requireUser()` server-side and redirect to `/login` when there's no session.
Logged-in users who open `/` or `/login` are redirected to `/dashboard`.

---

## Project structure

```text
thesis-web/
├── src/
│   ├── app/                      # Next.js App Router
│   │   ├── [ticker]/             # Dynamic company page (/VOLV-B, /EVO ...)
│   │   │   └── page.tsx          #   Server: company, Yahoo price + chart, metrics
│   │   ├── dashboard/
│   │   │   ├── page.tsx          # AI workspace (requires login)
│   │   │   ├── bolag/page.tsx    # Companies with price change (requires login)
│   │   │   └── marknad/page.tsx  # OMXS30 prices and performance (requires login)
│   │   ├── login/
│   │   │   └── page.tsx          # Login (redirects logged-in users)
│   │   ├── signup/
│   │   │   └── page.tsx          # Sign up (Supabase)
│   │   ├── layout.tsx            # Root layout, fonts, nav, OMXS30
│   │   ├── page.tsx              # Landing page (hero, search, showcases)
│   │   ├── globals.css           # Tailwind v4 @theme (tokens, keyframes)
│   │   └── favicon.ico
│   │
│   ├── components/               # Reusable UI components
│   │   ├── AskBox.tsx            # AI question box, shared by workspace and company page
│   │   ├── AnswerCard.tsx        # One answer: company badge, citations, key figures
│   │   ├── AnswerText.tsx        # Renders the parsed answer with clickable citations
│   │   ├── MarketTable.tsx       # Sortable, searchable OMXS30 table
│   │   ├── CompanyPrice.tsx      # Price and change in the company page header
│   │   ├── PriceHistoryPanel.tsx # Company page chart with period buttons
│   │   ├── PriceChange.tsx       # Signed, coloured price change in percent
│   │   ├── ReportPending.tsx     # "Rapport kommer snart" state
│   │   ├── KeyFigures.tsx        # Compact key-figure strip
│   │   ├── MetricValue.tsx       # Value + unit exactly as reported
│   │   ├── Nav.tsx               # Public navbar and logged-in workspace bar
│   │   ├── NavAuth.tsx           # Log in, or email + log out
│   │   ├── LoginForm.tsx         # Login form (Supabase)
│   │   ├── SignOutButton.tsx     # Sign out
│   │   ├── Hero.tsx              # Hero section with 3D terrain
│   │   ├── TerrainCanvas.tsx     # 3D terrain on canvas
│   │   ├── Ticker.tsx            # Scrolling price tape
│   │   ├── PriceChart.tsx        # Self-drawing price chart (SVG)
│   │   ├── ThesisCard.tsx        # Thesis card with sparkline
│   │   ├── QADemo.tsx            # Q&A demo on the landing page
│   │   ├── Tilt.tsx              # 3D tilt + magnetic buttons
│   │   ├── Reveal.tsx            # Scroll reveal + CountUp
│   │   ├── Grain.tsx             # Film grain effect (SVG)
│   │   └── Footer.tsx
│   │
│   ├── hooks/
│   │   ├── useMotion.ts          # useReducedMotion, useInView, useFinePointer
│   │   └── useSessionEmail.ts    # Logged-in user's email in the browser
│   │
│   ├── lib/
│   │   ├── api.ts                # Client for thesis-api (getCompany, askCompany, getMetrics)
│   │   ├── companies.ts          # Company register + question → company matching
│   │   ├── answer.ts             # Parses answer markdown and page citations
│   │   ├── metrics.ts            # Maps reported key figures to comparison columns
│   │   ├── types.ts              # TS types mirror the backend's Pydantic models
│   │   ├── company-lookup.ts     # Ticker in the URL → company, case-insensitive
│   │   ├── market.ts             # Yahoo snapshot/history + EODHD for the landing page (server-only)
│   │   ├── price-history.ts      # Chart periods and types
│   │   ├── history-service.ts    # Caching of the chart history
│   │   ├── quote-service.ts      # Caching and refresh of the OMXS30 quotes
│   │   ├── quote-store.ts        # Supabase cache, `stock_quotes` (server-only)
│   │   ├── yahoo.ts              # Yahoo Finance provider and 1D/1M/1Y calculation
│   │   ├── market-hours.ts       # Trading hours, Swedish holidays, refresh rules
│   │   └── supabase/
│   │       ├── client.ts         # Browser client (client components)
│   │       ├── server.ts         # Server client (server components)
│   │       └── middleware.ts     # updateSession — token refresh
│   │
│   ├── test/
│   │   ├── dom.ts                # Browser environment for component tests (happy-dom)
│   │   └── page-loader.mjs       # Lets `node --test` render TSX pages
│   │
│   └── proxy.ts                  # Next.js 16 proxy (session handling)
│
├── public/                       # Static SVG assets
├── .env.local                    # EODHD_API_KEY, SUPABASE_* (not in git)
├── AGENTS.md                     # Project instructions for AI agents
├── CLAUDE.md                     # Points to AGENTS.md
├── next.config.ts
├── postcss.config.mjs
├── tsconfig.json
└── package.json
```

---

## Conventions

- **TypeScript strict mode** — type everything; keep API types in sync with the
  backend.
- **Tailwind v4 is CSS-first** — design tokens, fonts, keyframes and the
  `max-w-wrap` container live in the `@theme` block of `src/app/globals.css`.
  There is no `tailwind.config.ts`.
- **Keep market data server-side.** Anything touching `EODHD_API_KEY` runs in a
  Server Component and passes plain data to client components as props.
- **Preserve citations.** Never take shortcuts in RAG-related UI that drop the
  traceability of an answer to its source.
- **This Next.js is newer than your training data.** Read the relevant guide in
  `node_modules/next/dist/docs/` before writing framework code (see `AGENTS.md`).

---

## Known limitations

- **EODHD free plan.** The current key only allows EOD data. Fundamentals and
  the earnings calendar are locked, so P/E, P/S, dividend yield and "next report
  date" are not wired up. Quotes are cached for 90 minutes during trading hours
  to respect the low daily quota.
- **Yahoo Finance is unofficial.** The endpoint has no SLA or published terms for
  commercial use, and can change without notice.
- **Metrics cache.** The backend caches extracted metrics per company in
  process; it resets on backend restart, so the first page view per company
  after a restart is a few seconds slower.

---

## Deploy

The app deploys cleanly to [Vercel](https://vercel.com/new). Remember to set the
environment variables (`NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_API_BASE` with the deployed
backend's origin, and optionally `EODHD_API_KEY` and
`SUPABASE_SERVICE_ROLE_KEY`) in the project settings.

## Link to the site (still testing it )
https://thesis-black.vercel.app
