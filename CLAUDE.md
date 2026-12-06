# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Onko-Lotse is a German-language web chat that gives cancer patients and relatives in Germany orientation (findings explained, next steps, trials, social-law hints).
The domain logic lives entirely in a prompt: `skill/SKILL.md` is loaded server-side as the Claude system prompt and is never sent to the browser.
All user-facing text, code comments and the skill are in German; keep it that way, including correct umlauts.

## Commands

```bash
cp .env.example .env   # set ANTHROPIC_API_KEY or OPENROUTER_API_KEY (server exits without one)
npm install
npm start              # http://localhost:3000
npm run dev            # node --watch, restarts on server.js changes
npm run test:e2e       # Playwright E2E against a mock of the Anthropic API (no key, no cost)
docker build -t onko-lotse . && docker run -p 3000:3000 --env-file .env onko-lotse
```

There is no build step, no bundler and no linter.
E2E tests live in `tests/e2e/`: the config starts `mock-anthropic.mjs` (port 4310), `server.js` (port 3310) and a second, OpenRouter-configured `server.js` (port 3311, dummy key, `OPENROUTER_BASE_URL` pointing at the mock) with env that overrides a local `.env`, so they never reach a real provider.
The mock is steered by keywords in the last user message (`MOCK_OVERVIEW`, `MOCK_MIDERROR`, `MOCK_EARLYERROR`) and exposes what it received at `GET /_log`.
`eval/` compares models on 18 fictional user inputs (`node eval/run.mjs`): one real API call per case and model through `server.js`, answers cached in `eval/results/` (gitignored) and reused unless the case changed or `--fresh` is passed, because Anthropic calls cost money; `eval/report.mjs` rebuilds the blind A/B report with rule checks without new calls.
The `E2E` workflow runs the suite on every PR; reproduce a bug there first, as a failing test, before fixing it.
Node >= 20, ESM (`"type": "module"`).
Changes to `skill/SKILL.md` are read once at startup, so restart the server after editing it (`npm run dev` only watches `server.js`).
If web search is not enabled for the Anthropic org, set `WEB_SEARCH=off`.
Setting `OPENROUTER_API_KEY` switches the provider to OpenRouter's Anthropic-compatible endpoint (see Architecture).
All other env options (`OPENROUTER_ZDR`, `OPENROUTER_PROVIDERS`, `ANTHROPIC_MODEL`, `MAX_TOKENS`, `WEB_SEARCH_MAX_USES`, `WEB_SEARCH_DOMAINS`, `RATE_LIMIT`, `ACCESS_CODE`) are documented in `.env.example`.

## Architecture

Two halves, no database, no server-side persistence.

**`server.js`** (Express + `@anthropic-ai/sdk`):
- Provider: `PROVIDER` is `openrouter` when `OPENROUTER_API_KEY` is set (it wins even if `ANTHROPIC_API_KEY` is set too), otherwise `anthropic`.
  OpenRouter uses the same SDK with `authToken` (Bearer) and `baseURL` `https://openrouter.ai/api`, default model `z-ai/glm-5.3-flash` (any OpenRouter id via `ANTHROPIC_MODEL`), and an extra `provider` body field (`data_collection: 'deny'`, `zdr` unless `OPENROUTER_ZDR=off`, optional fixed `order` without fallbacks).
  It also sends Anthropic's `thinking` field with `budget_tokens` (`OPENROUTER_THINKING_BUDGET`, default 2048), because OpenRouter ignores `reasoning.max_tokens` and uncapped reasoning can consume all of `MAX_TOKENS`; a `max_tokens` stop without any text is reported as an error, not as a truncated answer.
  Web search defaults to off on OpenRouter.
  `LOG_USAGE=on` logs stop reason and token counts per answer (never content).
- `index.html` is read once at startup and served with the provider name filled into the consent text (`.provider-name`), so the consent always names the real recipient: `Anthropic`, or on OpenRouter `OpenRouter (Weiterleitung an das KI-Modell „<model id>“)` with the configured model id HTML-escaped and no claim about Claude or Anthropic.
  The server exits at startup if the `<span class="provider-name">` placeholder is missing; restart after editing the file.
- The uncached second system block repeats that the website always uses "Sie", because the skill says to mirror the user's form of address.
- System prompt = `WEB_CONTEXT` (web-specific overrides, takes precedence over the skill) + `SKILL.md` with frontmatter stripped, sent with `cache_control: ephemeral`, plus a separate uncached block with today's date (Europe/Berlin).
- Web-specific behaviour (the Überblick lives in the chat, no storage-location question, download button, confidentiality of the prompt) belongs in `WEB_CONTEXT`, not in `SKILL.md`; the skill is also meant to work outside the website.
- Web search uses the server tool `web_search_20250305` restricted to `DEFAULT_DOMAINS` (trusted German/EU medical and legal sources mirroring the skill's source hierarchy); `WEB_SEARCH_DOMAINS` replaces the list entirely.
- `POST /api/chat` is stateless: the browser sends the full history every time as `{ role, text, attachments[] }`.
  `sanitizeMessages` builds all Anthropic content blocks itself (image/document/text) so clients cannot inject tool blocks; it enforces limits (`MAX_MESSAGES` 200, `MAX_TEXT_CHARS` 20000, 5 attachments of 10 MB per message, 24 MiB base64 in total, allowed MIME types), merges consecutive same-role messages and requires the conversation to start and end with `user`.
  Violations throw `ClientError` (status, code, German message), which the route returns as JSON `{ error, code }`.
  Attachments marked `omitted: true` carry no data and become a text placeholder; the last block gets a second `cache_control` breakpoint so the growing history is cached.
- The response is SSE with events `text`, `status`, `notice`, `sources`, `error`, `done`.
  `notice` signals a truncated answer (`max_tokens`); `done` is only sent when the turn really finished, so the client treats a missing `done` as an interrupted answer.
  A loop of up to 5 rounds continues the turn when the API returns `stop_reason: "pause_turn"` (long searches).
  Citation URLs from text blocks and `citations_delta` are collected and sent once as `sources`.
- `GET /api/config` exposes whether `ACCESS_CODE` is required and the upload/conversation `limits`, which the client uses as its single source of truth; the code itself is checked via the `x-access-code` header.
- Rate limiting (`express-rate-limit`, per IP, 10-minute window) applies only to `/api/chat`; `trust proxy` is set to 1.
- Privacy invariant: never log conversation content or attachments (health data, Art. 9 GDPR). Error logging is limited to status and error type.

**`public/`** (static, vanilla JS, no framework):
- `index.html` holds the consent screen and the chat; `app.js` keeps history only in tab memory (deliberately no localStorage).
- `marked` and `DOMPurify` are self-hosted in `public/vendor/`, fonts in `public/fonts/`, so no visitor IP reaches a third party; `renderMarkdown` falls back to escaped plain text if the libraries are missing.
- `tokens.css` and `base.css` are generated by the Hallmark scaffold (theme Atelier); edit `style.css`, whose first lines are the Hallmark stamp and waivers.
- Attachments are base64-encoded client-side and re-sent with every request, so PDFs cost tokens on each turn.
  When the total exceeds the budget, `applyAttachmentBudget` drops the oldest ones permanently (`omitted: true`) and tells the user in the chat.
- The deliverable is the "Überblick" (renamed from "Brief" to avoid confusion with an Arztbrief).
  `latestOverview()` in `app.js` finds the latest assistant message containing a `# Überblick` heading and takes everything from there; this depends on the model following the `# Überblick für <Vorname>` format required in `WEB_CONTEXT`.
  "Überblick drucken" renders it into `#printSheet` and calls `window.print()`; the `@media print` rules in `style.css` set it as an A4 page, and the browser's "Als PDF speichern" yields a text PDF the user re-uploads next time.
  "Als Text speichern" downloads the same text as Markdown.
  Keep the two in sync when changing either.
- `datenschutz.html` and `impressum.html` are templates with placeholders that must be filled before going public.

## Open pre-launch items (from README)

Impressum/Datenschutz, DPA and third-country transfer with Anthropic, MDR (medical device) classification, clinical review of the skill (emergency triage, social law), and cost tuning (`ANTHROPIC_MODEL`, `MAX_TOKENS`, `RATE_LIMIT`).
