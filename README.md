# Company Research Assistant

An AI-powered company research tool. Give it a **company name** or a **website URL**
and it will:

1. Resolve the official website (via Serper.dev, if only a name was given)
2. Crawl the site's key pages (home, about, products, services, solutions, contact, pricing)
3. Pull additional public info and competitor signals from Serper.dev
4. Ask an OpenRouter-hosted AI model to synthesize a summary, products/services,
   AI-generated pain points, and 3-5 named competitors
5. Render everything in a ChatGPT-style interface with a live progress log
6. Generate a downloadable, professional PDF report
7. (Bonus) Push the report + applicant details to a Discord channel via a bot

Built as a single unified Next.js app — one deployable project, no separate backend.

---

## 1. Tech Stack

| Concern            | Choice                                   |
|---------------------|-------------------------------------------|
| Framework           | Next.js 14 (Pages Router, API routes)    |
| Website crawling    | `node-fetch` + `cheerio`                 |
| Search              | Serper.dev REST API                      |
| AI reasoning        | OpenRouter `/chat/completions` API       |
| PDF generation      | `pdfkit`                                 |
| Discord (bonus)     | Discord Bot HTTP API (`discord.js` REST v10, via `node-fetch` + `form-data`) |
| Styling             | Plain CSS (custom design system, `styles/globals.css`) |
| Auth / DB           | None — stateless by design, per assignment requirements |

---

## 2. Project Structure

```
company-research-assistant/
├── pages/
│   ├── index.js            # Chat-style UI (input, progress log, results, PDF/Discord actions)
│   ├── _app.js / _document.js
│   └── api/
│       ├── research.js     # Orchestrates the full research pipeline (streams progress as NDJSON)
│       ├── pdf.js          # Generates and returns the downloadable PDF report
│       └── discord.js      # Bonus: posts the report + applicant info to a Discord channel
├── lib/
│   ├── serper.js           # Serper.dev search: official site lookup, company info, competitors
│   ├── crawler.js          # Website crawler (page discovery, dedup, content extraction)
│   ├── openrouter.js       # AI reasoning: summary, products, pain points, competitors (strict JSON)
│   └── pdfGenerator.js     # Builds the PDF report with pdfkit
├── components/
│   ├── ProgressLog.js      # Terminal-style live progress readout
│   ├── ResultCard.js       # Renders the structured research result
│   └── DiscordSettings.js  # Bonus: Discord settings panel (bot token, channel id, applicant info)
├── styles/globals.css
├── .env.example
└── README.md
```

---

## 3. Setup Instructions

### Prerequisites
- Node.js 18+
- A [Serper.dev](https://serper.dev) API key (free tier available)
- An [OpenRouter](https://openrouter.ai/keys) API key

### Install & run locally

```bash
git clone <your-fork-url>
cd company-research-assistant
npm install
cp .env.example .env.local
# then edit .env.local and paste in your keys
npm run dev
```

Visit `http://localhost:3000`.

> You can also skip setting server-side env vars entirely and paste your Serper /
> OpenRouter keys directly into the sidebar in the running app — they're sent
> per-request and never persisted. This is convenient for local testing or for
> an evaluator who wants to use their own keys against your deployed instance.

---

## 4. Environment Variables

See [`.env.example`](./.env.example) for the authoritative list. Summary:

| Variable                | Required | Purpose                                                                 |
|--------------------------|----------|--------------------------------------------------------------------------|
| `SERPER_API_KEY`         | Yes*     | Server-side default Serper.dev key used for search/research/competitors |
| `OPENROUTER_API_KEY`     | Yes*     | Server-side default OpenRouter key used for AI reasoning                |
| `NEXT_PUBLIC_APP_URL`    | No       | Sent as `HTTP-Referer` to OpenRouter; set to your deployed URL in prod   |

\* Not strictly required at the platform level if you expect users to supply
their own keys via the sidebar UI, but at least one of (env var *or* UI input)
must be present per request or the API will return a 400 error.

Discord Bot Token / Channel ID are **not** environment variables — they're
entered at runtime in the app's Discord Integration panel, exactly as the
assignment specifies ("the evaluator will provide the Discord Bot Token and
Channel ID").

---

## 5. How Each Requirement Is Implemented

**Company Research** — `pages/api/research.js` accepts either a company name
or a URL. Names are resolved to an official site via `findOfficialWebsite()`
in `lib/serper.js` (knowledge-graph link first, then the first non-aggregator
organic result).

**Website Crawling** — `lib/crawler.js` fetches the homepage, discovers
internal links, classifies them against `home/about/products/services/
solutions/contact/pricing`, de-duplicates by absolute URL, skips login/cart/
legal/asset links, and extracts visible text (scripts/styles/nav/footer
stripped) from up to 8 pages.

**Search Integration** — `lib/serper.js` wraps three query shapes: official
site lookup, general company info + contact details, and competitor search.

**AI Integration** — `lib/openrouter.js` sends crawled content + search
context to any OpenRouter model (selectable in the sidebar) and requires a
strict JSON response: summary, products/services, pain points, competitors.

**Competitor Analysis** — produced by the AI step above, grounded in the
Serper competitor search results passed into the prompt; each competitor
includes a name, website, and one-line reasoning.

**Interactive Chat Interface** — `pages/index.js` renders a ChatGPT-style
thread: your query appears as a user bubble, the assistant bubble streams a
live terminal-style progress log (via NDJSON streaming from `/api/research`),
then renders the structured result and PDF/Discord actions in place.

**PDF Generation** — `lib/pdfGenerator.js` (pdfkit) builds a formatted report
with company info, summary, products/services, pain points, and competitors.
`pages/api/pdf.js` streams it back as a one-click download.

**Discord Integration (bonus)** — `components/DiscordSettings.js` collects
Bot Token, Channel ID, Applicant Name/Email in the sidebar. After a report is
generated, "Send to Discord" hits `pages/api/discord.js`, which re-renders
the PDF server-side and posts it as a file attachment + embed (applicant +
company details) to the given channel via the Discord Bot REST API.

---

## 6. Deployment

Works on any Node-compatible host. Example for **Vercel**:

```bash
npm install -g vercel
vercel
# then in the Vercel dashboard, add SERPER_API_KEY and OPENROUTER_API_KEY
# under Project Settings → Environment Variables, and redeploy
```

For **Netlify**, use the official Next.js runtime (`@netlify/plugin-nextjs`)
and set the same two environment variables in Site settings → Environment.

For **Cloudflare Pages**, use `@cloudflare/next-on-pages` and set the
variables under Pages → Settings → Environment variables.

After deploying, set `NEXT_PUBLIC_APP_URL` to your live URL and redeploy once
more so it's picked up in the OpenRouter `HTTP-Referer` header.

---

## 7. Notes / Design Decisions

- **No database, no auth, no history** — by design, per the assignment. Each
  research run is fully in-memory for the duration of the request.
- **Streaming progress** — `/api/research` streams newline-delimited JSON
  events so the UI can show real crawl/search/AI steps as they happen rather
  than a single opaque spinner.
- **Bring-your-own-key support** — the sidebar lets anyone (including an
  evaluator) test the deployed instance with their own Serper/OpenRouter keys
  without needing access to the deployment's own environment variables.
- **Crawl scope** — capped at 8 pages and ~6,000 characters of text per page
  to keep AI prompt sizes predictable across models with smaller context
  windows.
