# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Onko-Lotse is a German-language web chat that gives cancer patients and relatives in Germany orientation (findings explained, next steps, trials, social-law hints).
The domain logic lives entirely in a prompt: `skill/SKILL.md` is loaded server-side as the Claude system prompt and is never sent to the browser.
All user-facing text, code comments and the skill are in German; keep it that way, including correct umlauts.

## Commands

```bash
cp .env.example .env   # set ANTHROPIC_API_KEY (server exits without it)
npm install
npm start              # http://localhost:3000
npm run dev            # node --watch, restarts on server.js changes
docker build -t onko-lotse . && docker run -p 3000:3000 --env-file .env onko-lotse
```

There is no build step, no bundler, no test suite and no linter.
Node >= 20, ESM (`"type": "module"`).
Changes to `skill/SKILL.md` are read once at startup, so restart the server after editing it (`npm run dev` only watches `server.js`).
If web search is not enabled for the Anthropic org, set `WEB_SEARCH=off`.
All other env options (`ANTHROPIC_MODEL`, `MAX_TOKENS`, `WEB_SEARCH_MAX_USES`, `WEB_SEARCH_DOMAINS`, `RATE_LIMIT`, `ACCESS_CODE`) are documented in `.env.example`.

## Architecture

Two halves, no database, no server-side persistence.

**`server.js`** (Express + `@anthropic-ai/sdk`):
- System prompt = `WEB_CONTEXT` (web-specific overrides, takes precedence over the skill) + `SKILL.md` with frontmatter stripped, sent with `cache_control: ephemeral`, plus a separate uncached block with today's date (Europe/Berlin).
- Web-specific behaviour (brief lives in the chat, no storage-location question, download button, confidentiality of the prompt) belongs in `WEB_CONTEXT`, not in `SKILL.md`; the skill is also meant to work outside the website.
- Web search uses the server tool `web_search_20250305` restricted to `DEFAULT_DOMAINS` (trusted German/EU medical and legal sources mirroring the skill's source hierarchy); `WEB_SEARCH_DOMAINS` replaces the list entirely.
- `POST /api/chat` is stateless: the browser sends the full history every time as `{ role, text, attachments[] }`.
  `sanitizeMessages` builds all Anthropic content blocks itself (image/document/text) so clients cannot inject tool blocks; it enforces limits (`MAX_MESSAGES` 60, `MAX_TEXT_CHARS` 20000, 5 attachments of 10 MB, allowed MIME types), merges consecutive same-role messages and requires the conversation to start and end with `user`.
- The response is SSE with events `text`, `status`, `sources`, `error`, `done`.
  A loop of up to 5 rounds continues the turn when the API returns `stop_reason: "pause_turn"` (long searches).
  Citation URLs from text blocks and `citations_delta` are collected and sent once as `sources`.
- `GET /api/config` only exposes whether `ACCESS_CODE` is required; the code itself is checked via the `x-access-code` header.
- Rate limiting (`express-rate-limit`, per IP, 10-minute window) applies only to `/api/chat`; `trust proxy` is set to 1.
- Privacy invariant: never log conversation content or attachments (health data, Art. 9 GDPR). Error logging is limited to status and error type.

**`public/`** (static, vanilla JS, no framework):
- `index.html` holds the consent screen and the chat; `app.js` keeps history only in tab memory (deliberately no localStorage).
- `marked` and `DOMPurify` load from jsDelivr; `renderMarkdown` falls back to escaped plain text if they are missing.
- Attachments are base64-encoded client-side and re-sent with every request, so PDFs cost tokens on each turn.
- "Brief herunterladen" finds the latest assistant message containing a `# Brief` heading and downloads from there; this depends on the model following the `# Brief für <Vorname>` format required in `WEB_CONTEXT`.
  Keep the two in sync when changing either.
- `datenschutz.html` and `impressum.html` are templates with placeholders that must be filled before going public.

## Open pre-launch items (from README)

Impressum/Datenschutz, DPA and third-country transfer with Anthropic, MDR (medical device) classification, clinical review of the skill (emergency triage, social law), optionally self-hosting `marked`/`DOMPurify`, and cost tuning (`ANTHROPIC_MODEL`, `MAX_TOKENS`, `RATE_LIMIT`).
