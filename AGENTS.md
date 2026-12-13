# AGENTS.md — Daily Brew Project Rules & Context

This file defines mandatory project conventions and constraints for AI-assisted coding sessions in `daily-brew`.

## Architecture & Tech Stack
- **Frontend (`client/`)**: React 19 + Vite 6 + Tailwind CSS v4 (plain JavaScript `.jsx`/`.js`, no TypeScript). Deployed to Vercel.
- **Backend (`server/`)**: Node.js + Express + Mongoose (ES Modules, plain JavaScript). Deployed to Render.
- **Database**: MongoDB via Mongoose (`Order`, `Ticket` schemas with explicit indexes), with automatic in-memory `Map` CSV fallback (`server/src/orders/orderRepository.js`) when `MONGODB_URI` is not configured.
- **AI Provider**: Groq API (`openai/gpt-oss-120b`, `temperature=0.2`) via `groq` (Python) and `groq-sdk` (Node.js).
- **Knowledge Retrieval**: Okapi BM25 over `kb/kb-001.md` ... `kb/kb-018.md` (`rank_bm25` in `optimized.py`, dependency-free JS implementation in `server/src/retrieval/bm25.js`).
- **Evaluation Runner**: Python (`baseline.py`, `optimized.py` at root; `scripts/summarize_eval.py`).

## Directory Layout
- `client/`: Standalone Vite React application (`src/api/`, `src/components/SupportDashboard.jsx`, `src/components/BrewBuddyChat.jsx`).
- `server/`: Standalone Express API (`src/app.js` configures Express & routes; `src/server.js` boots DB + HTTP server).
  - `src/routes/`: `health.routes.js`, `chat.routes.js`, `support.routes.js`.
  - `src/controllers/`: `health.controller.js`, `chat.controller.js`, `support.controller.js`.
  - `src/services/`: `brewBuddy.service.js`, `support.service.js`.
  - `src/retrieval/bm25.js`: Local BM25 index with stopword filtering & Hinglish query expansion.
  - `src/ai/groqClient.js`: Server-side Groq chat completion client.
  - `src/orders/orderRepository.js`: Dual MongoDB / CSV-Map data access repository.
  - `src/models/`: `Order.js`, `Ticket.js`.
  - `src/utils/csv.js`: Shared RFC-4180 CSV parser.
- `kb/`: 18 Markdown knowledge base entries (`kb-001.md` through `kb-018.md`).
- `eval/`: `questions.txt` (15 evaluation questions) and `expected.md` (1-line expected answers).
- `data/`: `orders.csv` (1,000 rows) and `tickets.csv` (45 rows) for Part C.
- `scripts/`: `generateData.js`, `seedDb.js`, and `summarize_eval.py`.
- `ai-logs/`: Exported AI coding session logs for submission.

## Common Commands
- Backend dev: `cd server && npm run dev`
- Backend seed (requires `MONGODB_URI`): `cd server && npm run seed`
- Regenerate CSV dataset: `node scripts/generateData.js`
- Frontend dev / build: `cd client && npm run dev` / `npm run build`
- Part B evals (root): `python baseline.py`, `python optimized.py`, `python scripts/summarize_eval.py`

## Mandatory Guardrails
1. **Language**: Use plain JavaScript (`.js`, `.jsx`) in `client/` and `server/`. Do not introduce TypeScript.
2. **Secrets**: Never hardcode API keys or commit `.env` files. Never expose `GROQ_API_KEY` or `VITE_GROQ_API_KEY` in `client/`.
3. **Root Relative Paths**: Keep `baseline.py` and `optimized.py` at the project root so relative paths (`kb/*`, `eval/questions.txt`, `results_baseline.json`, `results_optimized.json`) resolve consistently.
4. **Honesty in Evaluation**: Never fabricate evaluation numbers, latency measurements, token counts, or test outcomes. All metrics must come from actual script runs.
5. **Code Quality**: Keep modules small, readable, and decoupled (`routes` -> `controllers` -> `services` -> `repository/models`).
