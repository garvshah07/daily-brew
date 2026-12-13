# Daily Brew — AI Customer Assistant & Order Support Console

Full-stack customer support platform for **Daily Brew** (Indian D2C specialty coffee brand):
- **Part B (Mandatory — Brew Buddy AI)**: Curated 18-article Markdown Knowledge Base (`kb/`), Okapi BM25 top-3 retrieval (`optimized.py` + `server/src/retrieval/bm25.js`), Groq API integration (`openai/gpt-oss-120b`), and a 15-question Python evaluation harness comparing full-KB baseline vs. BM25-optimized retrieval.
- **Part C (Optional Selected — "Where is my order?" Support Desk)**: 1,000-order & 45-ticket support tool with instant lookup by phone number, Order ID, or courier AWB, newest-first order history, delayed (`>7d shipped`) and multi-ticket (`>1 open`) flags, status-tailored suggested replies, and one-click ticket resolution.

---

## Run in Under 5 Minutes

### Prerequisites
- Node.js 18+ (tested on Node 22)
- Python 3.10+
- Groq API key (required only for live Part B AI chat & Python evaluation scripts; Part C works immediately without an API key)

### 1. Start the Backend (`server/`)
```bash
cd server
npm install
cp .env.example .env   # Optional: add GROQ_API_KEY for /api/chat, MONGODB_URI for MongoDB
npm run dev
```
- Runs on `http://localhost:5000` (`GET /api/health`).
- **Zero-DB Quick Start**: If `MONGODB_URI` is omitted, `orderRepository.js` automatically loads and indexes `data/orders.csv` (1,000 rows) and `data/tickets.csv` (45 rows) into memory via `Map` indexes.
- **Optional MongoDB Seeding**: Set `MONGODB_URI` in `server/.env` and run `npm run seed` inside `server/` to upsert all orders and tickets into MongoDB with schema indexes.

### 2. Start the Frontend (`client/`)
```bash
cd client
npm install
cp .env.example .env   # Defaults VITE_API_BASE_URL=http://localhost:5000
npm run dev
```
- Open `http://localhost:5173` to use both **Order & Ticket Support (Part C)** and **Brew Buddy Assistant (Part B)**.

### 3. Run the Part B Python Evaluation Suite (Root)
```bash
pip install -r requirements.txt
cp .env.example .env   # Set GROQ_API_KEY=...
python baseline.py
python optimized.py
python scripts/summarize_eval.py
```

---

## Part B: Optimization Strategy & Measured Results

### Why BM25 Top-3 Retrieval
- **Zero external embedding cost or network hop**: Indexes all 18 KB files locally in `<2 ms` at startup with deterministic Okapi BM25 scoring (`k1 = 1.5`, `b = 0.75`).
- **Token & latency reduction**: Injecting only the top 3 matching KB articles (`score > 0`) instead of all 18 files cuts prompt size by nearly 70%.
- **Stopword filtering & Hinglish/colloquial normalization**: Query-only synonym expansion (`kitne din chalega`, `kaise banaye`, `arrived`, `where`) bridges customer phrasing to canonical KB terms without polluting corpus document lengths.

### Cost Formula
```text
Cost per 1,000 queries (₹) = 1000 * ((avg_input_tokens * $0.15 / 1,000,000) + (avg_output_tokens * $0.60 / 1,000,000)) * ₹92.40
```
*(Measured using Groq `openai/gpt-oss-120b` at \$0.15/1M input tokens, \$0.60/1M output tokens, ₹92.40/USD across `eval/questions.txt`.)*

### Baseline vs. Optimized Comparison (15 Questions)

| Metric | Baseline (`baseline.py`) | Mine (`optimized.py` — BM25 Top-3) | Delta |
| --- | ---: | ---: | ---: |
| Avg Input Tokens / Query | `1256.8` | `383.87` | **-69.5%** |
| Avg Output Tokens / Query | `159.33` | `147.87` | **-7.2%** |
| Est. Cost / 1,000 Questions (₹) | `₹26.25` | `₹13.52` | **-48.5%** |
| Avg Latency (s) | `6.05s` | `2.16s` | **-64.3%** |
| Good Answers (out of 15) | `15 / 15` | `15 / 15` | **0 (maintained)** |

---

## Part B Bonus — Scaling Daily Brew to Dubai (Multi-Country Setup)

To launch Daily Brew in **Dubai (UAE)** without duplicating the codebase or prompt logic:
1. **Country/Tenant Configuration (`config/regions.json`)**: Store per-market metadata keyed by region code (`IN`, `AE`), including `currency: "AED"`, shipping thresholds, courier partners, and localized delivery SLAs.
2. **Region-Scoped Knowledge Base (`kb/in/*.md`, `kb/ae/*.md`)**: Load and build one BM25 index per region at startup (`getBM25Index(region)`), keeping shared product/brewing facts cleanly separated from country-specific pricing, VAT, and delivery rules.
3. **Locale-Aware System Prompt**: Inject the resolved region's `currency`, `supportChannel`, and language instruction (e.g., respond in English or Arabic matching the customer's query) into the existing `{kb}` prompt template via a `region` parameter on `POST /api/chat`.

---

## Part C: Scaling to 1 Lakh (100,000) Orders

A linear scan over `orders.csv` (`O(N)`) degrades rapidly at 100,000+ rows—both in search latency and in memory footprint when loading full CSVs on cold start.

To keep lookups consistently under **5 ms** at 1 lakh+ orders:
1. **Single-Field B-Tree Indexes**: Maintain explicit B-tree indexes in MongoDB (`server/src/models/Order.js`)—or PostgreSQL/SQLite—on `order_id` (`unique`), `awb`, and `customer_phone`, turning arbitrary lookups into `O(log N)` operations instead of collection scans.
2. **Compound Index `{ customer_phone: 1, created_at: -1 }`**: Because Part C fetches *all* orders for a matched customer sorted **newest first**, this compound index satisfies both the filter and sort order directly from the index without an in-memory sort stage.
3. **Ticket Queue Index `{ status: 1, created_at: -1 }`**: Keeps the `GET /api/tickets?status=open` queue fast with cursor/limit pagination as resolved ticket history grows.

---

## What I Would Do Next With Another Week

1. **Hybrid BM25 + Lightweight Embedding Fallback**: Trigger semantic vector similarity only when BM25 returns zero positive matches (`score === 0`) or low-confidence ties on paraphrased queries.
2. **Automated LLM-as-a-Judge CI Eval**: Extend `scripts/summarize_eval.py` with automated rubric checks against `eval/expected.md` in GitHub Actions on any `kb/` or prompt edit.
3. **Real-Time Courier Webhook Updates**: Ingest Delhivery/BlueDart/XpressBees tracking webhooks to update order statuses and surface live AWB scan events inside the support desk.
4. **Support Agent Auth & Audit Logs**: Add agent authentication, role-based access, and immutable audit timestamps (`replied_by`, `resolved_at`) persisted in MongoDB.
