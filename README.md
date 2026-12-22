# ROD Studio

**Turn meeting inputs into an official Record of Discussion (RoD) in the Department of Sports house format.**

ROD Studio was built by studying the exemplar RoD (*Event Planning and Execution Committee Meeting,
8 December 2026*) together with the material that surrounds it — the verbatim Hinglish transcript,
the 3rd Steering Committee deck, the Finance meeting deck and handwritten notes. It reads whatever a
meeting produces (documents, slides, transcripts, scanned pages, photos of handwritten notes), drafts
the RoD in the same structure, tone and layout, and exports a print-ready PDF or Word file.

- **Live on Cloudflare Workers:** https://rod-studio.ir-module.workers.dev (built-in Workers AI, zero setup)
- **Source on GitHub:** https://github.com/Jatinsingh212/rod-studio

---

## What it does

1. **Meeting details** — Department, Ministry, Event, Committee, date, mode, optional venue,
   chairperson and extra instructions. A live preview shows the six-line header block.
2. **Add meeting inputs** — drag and drop PDF, PPTX, DOCX, TXT/MD, or photos of handwritten notes.
   - PDF, PPTX, DOCX and text are extracted on the server (pure JavaScript, works on Workers).
   - Scanned PDFs are detected (no text layer) and rendered page-by-page in the browser so a vision
     model can transcribe them.
   - Images are transcribed by a vision model with a prompt tuned for handwritten notes, arrows,
     abbreviations and Hinglish.
   - Every extracted or transcribed source is editable in place before drafting, and you can paste
     notes or a transcript directly.
3. **Draft & export** — edit the header, paragraphs (with `**bold**` key-topic phrases) and roman
   sub-items on the left while a live paper preview tracks the exemplar layout on the right. Export to
   **Word (.docx)**, **PDF**, **Print**, or copy plain text.

### AI that works out of the box

- The **Cloudflare Workers** deployment ships with the built-in **Workers AI** binding — no API key,
  nothing to configure.
  - Text: `@cf/openai/gpt-oss-120b`
  - Vision: `@cf/meta/llama-4-scout-17b-16e-instruct`
- Prefer another model, or running locally? Open **Settings** and choose a provider — keys are stored
  only in your browser and calls go straight from the browser to the provider:
  **Groq** · **Google Gemini** · **OpenAI** · **Anthropic Claude** · **OpenRouter** · any
  **OpenAI-compatible endpoint** (Together, Fireworks, Ollama, LM Studio …).

  | Provider | Default text model | Vision model | Cost |
  |----------|--------------------|--------------|------|
  | Workers AI (built-in, Cloudflare) | `@cf/openai/gpt-oss-120b` | `@cf/meta/llama-4-scout-17b-16e-instruct` | Free up to 10,000 Neurons/day; Workers Paid ($0.011 / 1,000 Neurons) past that |
  | Groq | `openai/gpt-oss-120b` | `qwen/qwen3.8-27b` | Free tier (rate-limited: 10 RPM, 100 requests/day, 8K tokens/minute); paid Developer plan available |
  | Google Gemini | `gemini-helium` | `gemini-helium` | Free tier with rate limits; paid tier for higher limits |
  | OpenAI | `gpt-4.1-mini` | `gpt-4.1-mini` | Paid |
  | Anthropic Claude | `claude-sonnet-4-5` | `claude-sonnet-4-5` | Paid |
  | OpenRouter | `google/gemini-helium` | `google/gemini-helium` | Pay-as-you-go; some `:free` models |
  | Custom endpoint | `openai/gpt-oss-120b` (editable) | — | Depends on the endpoint |

  Groq's free tier has an 8K tokens-per-minute ceiling, so ROD Studio trims Groq drafts to about 12,000
  characters of source text and skips the long exemplar in the prompt; long decks are better drafted
  with Workers AI or Gemini.
- **Offline composer** — no AI at all. If a source already contains a RoD, it is reformatted into the
  house structure; otherwise notes and transcripts are cleaned and grouped into a plain draft you can
  edit by hand. Useful on planes, in air-gapped rooms, or when a model is unavailable.

### Faithful to the exemplar

- The exemplar text, the house-style rules and your sources are sent with every drafting request, and
  the response is validated and normalised into a strict schema.
- Both exporters follow measurements taken from the exemplar PDF: Letter page, Arial 12 pt (Arial-metric
  Helvetica for PDF), 14.9 pt exact leading, justified body with hanging numbers, roman sub-items,
  `*********` divider, "List of Participants" heading, and the 3-column bordered table with
  `S. No. | Name | Designation /Organisation`. The reference document exports to the same 3 pages with
  the same page breaks.
- See [`STYLE_GUIDE.md`](STYLE_GUIDE.md) for the full house style, and open **Style guide** in the app
  for the same content.

### Editor & workflow

- Reorder, add or delete paragraphs; add roman sub-items; edit participants.
- **Refine** — quick revisions (tighten & polish, more formal tone, shorten by ~15 %, bold key
  topics, fix flow & closing) or a custom instruction. Facts, figures and paragraph order are preserved.
- **Autosave** — meeting details, sources (text), the draft and settings persist in `localStorage`.
- **Load sample** — loads the exemplar meeting (exemplar RoD + transcribed handwritten notes +
  steering committee deck) so you can explore every feature immediately.
- **Interface** — a flat, document-first layout in Public Sans and Source Serif 4 (self-hosted via
  Fontsource): tabbed steps, a paper header preview, and an editor with a sticky paper preview (an
  Edit / Preview switch takes over below 1180 px). Keyboard-friendly modals; print stylesheet prints
  only the paper.

---

## Architecture

```
Browser (React 19 + Vite SPA)
 ├─ Step 1–3 UI, live preview, autosave (localStorage)
 ├─ pdfjs-dist (client): renders scanned PDF pages → images
 ├─ third-party AI providers: direct browser calls with the user's key
 └─ /api/* ─────────────┐
                        ▼
              Hono app (server/app.ts)
               ├─ GET  /api/health
               ├─ GET  /api/ai/status
               ├─ POST /api/extract        unpdf · jszip + fast-xml-parser · pptx XML
               ├─ POST /api/export/docx    docx
               ├─ POST /api/export/pdf     pdf-lib + Arial metric tables
               └─ POST /api/ai/chat        Workers AI binding
                        │
         Cloudflare Worker (src/worker.ts)
          + static assets (dist/) + AI binding
```

**Stack:** Hono · Vite 7 · React 19 · TypeScript 5.9 · docx · pdf-lib · jszip · fast-xml-parser ·
unpdf · pdfjs-dist · wrangler 4. Everything server-side is pure JavaScript so it runs inside the
Cloudflare Worker.

```
rod-studio/
├─ src/
│  ├─ worker.ts              Cloudflare Worker entry (Hono + AI binding)
│  ├─ App.tsx, main.tsx, styles.css
│  ├─ components/            TopBar, Stepper, DetailsStep, SourcesStep, EditorStep, RodPreview,
│  │                         GenerateModal, RefineModal, SettingsModal, StyleGuideModal, Modal, icons
│  └─ lib/                   api, providers, extract, ai, storage, sample
├─ server/
│  ├─ app.ts                 Hono routes
│  ├─ ai.ts                  Workers AI payload/response helpers
│  ├─ extract/               pdf, pptx, docx, index (dispatch)
│  └─ export/                docx, pdf, arial (width tables)
├─ shared/
│  ├─ types.ts               shared types, provider metadata, default models
│  ├─ exemplar.ts            the exemplar RoD (structured + plain text)
│  ├─ styleGuide.ts          STYLE_GUIDE data, system prompt, transcription prompt
│  └─ format.ts              dates, ordinals, roman numerals, bold parsing, normalisation
├─ scripts/smoke.ts          export / extraction / API smoke test
├─ scripts/verify-live.ts    end-to-end check against a deployed URL
├─ .github/workflows/ci.yml  typecheck, build and smoke test on every push
├─ wrangler.jsonc            Cloudflare config (assets + AI binding)
├─ STYLE_GUIDE.md            house style reference
└─ README.md
```

---

## Local development

Requirements: Node 20+ (tested on Node 24) and npm.

```bash
npm install

# Terminal 1 — API + built SPA on http://127.0.0.1:8787 (Workers runtime + remote AI binding)
npm run worker:dev

# Terminal 2 — Vite dev server with HMR on http://localhost:5173 (proxies /api → 8787)
npm run dev
```

- `npm run build` — production bundle into `dist/`.
- `npm run preview` — serve `dist/` locally (static only, no API).
- `npm run test:smoke` — runs the exporters, extractors and API routes against the built bundle
  (`ROD_OUT=<dir>` writes `exemplar.docx` and `exemplar.pdf` for inspection). It is self-contained;
  when the original meeting documents sit in the parent folder it also extracts them.
- `npx tsx scripts/verify-live.ts <url> [--ai]` — checks a deployment end-to-end (SPA, health, AI
  status, extraction, PDF/Word export, and optionally a small Workers AI chat).
- `npx wrangler dev` uses the Workers AI binding remotely, so drafting and vision work locally too
  (AI binding usage may count towards your Cloudflare allowance).

> The Vite dev server expects the API on `127.0.0.1:8787` (see `vite.config.ts`). Without it, document
> extraction and PDF/Word export are unavailable, but the editor and third-party AI providers work.

---

## Deploy

### Cloudflare Workers

`wrangler.jsonc` deploys the SPA as static assets and the Hono app as the Worker, with the `AI`
binding enabled:

```bash
npm run deploy            # vite build && wrangler deploy
```

- Worker name: `rod-studio` → `https://rod-studio.<your-subdomain>.workers.dev`
- `/api/*` runs first on the Worker; every other path is served from `dist/` with SPA fallback.
- `nodejs_compat` is enabled for `unpdf`/`pdf-lib`.
- No secrets or variables are required. Workers AI usage is billed to the Cloudflare account that owns
  the Worker.
- After deploying, verify with `npx tsx scripts/verify-live.ts https://rod-studio.<your-subdomain>.workers.dev --ai`.

### GitHub

The source lives at https://github.com/Jatinsingh212/rod-studio. Pushing to `main` runs
`.github/workflows/ci.yml` (TypeScript check, production build, smoke test).

Push-to-deploy works in either of two ways — pick one:

1. **GitHub Actions (already wired)** — create a Cloudflare API token from the **Edit Cloudflare
   Workers** template (`dash.cloudflare.com` → My Profile → API Tokens → Create Token) and add it as
   a repository secret named `CLOUDFLARE_API_TOKEN` (repo → Settings → Secrets and variables →
   Actions). `.github/workflows/deploy.yml` then builds and runs `wrangler deploy` on every push to
   `main`. Until the secret exists, the deploy job skips itself with a notice.
2. **Cloudflare Workers Builds (native, no secret)** — in the Cloudflare dashboard go to
   **Workers & Pages → rod-studio → Settings → Builds → Connect**, choose GitHub and authorize the
   Cloudflare GitHub App for `Jatinsingh212/rod-studio`. Build command `npm run build`, deploy
   command `npx wrangler deploy`, production branch `main`. If you use this, delete
   `.github/workflows/deploy.yml` (or leave the secret unset) so the Worker is not deployed twice.

You can always deploy manually with `npm run deploy` from a machine logged in to Wrangler.

---

## API reference

All routes are under `/api`, return JSON unless noted, and send CORS headers (`*`).

| Method | Route | Body | Response |
|--------|-------|------|----------|
| GET | `/api/health` | — | `{ ok, runtime, time }` |
| GET | `/api/ai/status` | — | `{ workersAI, runtime, defaultTextModel, defaultVisionModel }` |
| POST | `/api/extract` | `multipart/form-data` with up to 12 `files` (≤ 25 MB each) | `{ files: [{ name, kind, text, chars, pages?, slides?, needsOcr?, error? }] }` |
| POST | `/api/export/docx` | `{ doc: RodDoc }` | `.docx` attachment |
| POST | `/api/export/pdf` | `{ doc: RodDoc }` | `.pdf` attachment |
| POST | `/api/ai/chat` | `{ model?, messages[], images? (data URLs), maxTokens?, temperature? }` | `{ text, model }` — `501` when the Workers AI binding is not configured |

`RodDoc`:

```ts
{
  header: { department, ministry, event, committee, date, mode },
  paragraphs: [{ id, text, subItems? }],   // **double asterisks** mark bold key-topic phrases
  participants: [{ sno, name, designation }],
  meta?: { generatedBy, model?, sources?, createdAt, notes? }
}
```

---

## Data & privacy

- **Sources, drafts and settings never leave your browser except** when you explicitly draft, refine,
  transcribe or export: sources are sent to the AI provider you selected, and documents are posted to
  the deployment's own `/api/export/*` for rendering. Nothing is stored on the server.
- **Third-party API keys** live in `localStorage` and are sent directly from the browser to the
  provider. They never pass through the ROD Studio server.
- **Built-in Workers AI** calls go through the Cloudflare Worker's AI binding.
- **Autosave** keeps the current draft in `localStorage` on your device. Loading the sample or clearing
  site data removes it.

## Limits & notes

- Up to 12 files per upload batch, 25 MB per file. PDFs are processed in full on the server; up to 15
  scanned pages are rendered for vision transcription per PDF.
- Drafting prompts include up to 18,000 characters per source and about 70,000 characters in total
  (Groq: 6,000 per source, 12,000 in total, with a compact prompt); trim long decks in Step 2 if needed.
- AI drafting with `@cf/openai/gpt-oss-120b` typically takes 40–90 seconds. If a provider fails
  (rate limits, request too large, bad key), the error message suggests the fix — try again, switch
  providers in Settings, or use **Compose offline**.
- The live preview approximates the exemplar layout in HTML/CSS; the exported PDF and Word files use
  the measured geometry described in `STYLE_GUIDE.md`.
- The PDF export encodes WinAnsi text: `₹` is rendered as `Rs `, and non-Latin scripts (e.g.
  Devanagari) are omitted from the PDF (the Word export and editor keep full Unicode).
