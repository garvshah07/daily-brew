# AI_NOTES.md — AI Collaboration Log

Engineering log documenting **3 places where the AI got something wrong or sub-optimal (and how I caught & fixed them)** plus **1 architectural decision made against the AI's suggestion**.

---

## 3 Places Where the AI Got Something Wrong or Sub-Optimal (and How I Caught & Fixed Them)

### 1. Rewriting `baseline.py` Starter Signature & Output Schema
- **Context**: Phase 2 implementation of the mandatory root-level `baseline.py` evaluation runner.
- **What the AI got wrong**: The AI replaced the assignment starter contract—removing `answer(question)`, changing `call_llm(system, user)` from returning `(answer_text, input_tokens, output_tokens)` to returning a `dict`, moving `{kb}` out of `SYSTEM_PROMPT` into the user prompt, and renaming `latency_s` to `latency_ms`.
- **How it was caught & fixed**: Caught during Phase 2 code review before running evaluations. Directed the AI to restore the exact starter signatures (`load_kb()`, `SYSTEM_PROMPT` with `{kb}`, `call_llm(system, user)` tuple return, `answer(question)` with `latency_s`, and list output in `results_baseline.json`) while keeping `.env` and Groq client validation intact.

### 2. Hardcoding Deprecated Groq Model `llama-3.3-70b-versatile`
- **Context**: Running live Groq API calls in `baseline.py` and configuring `server/src/ai/groqClient.js`.
- **What the AI got wrong**: The AI hardcoded `llama-3.3-70b-versatile` (and initially used `$0.59 / $0.79` pricing at `₹85/USD`), which failed with a `404 model_not_found` error against the active Groq account.
- **How it was caught & fixed**: Caught immediately on live execution of `baseline.py`. Queried Groq's `/models` endpoint to confirm `openai/gpt-oss-120b` as the active model, updated `MODEL` in both `baseline.py` and `server/src/ai/groqClient.js`, and updated `scripts/summarize_eval.py` to use `openai/gpt-oss-120b` pricing (`$0.15 / 1M` input, `$0.60 / 1M` output, `₹92.40/USD`).

### 3. BM25 Stopword Noise & Hinglish / Delivery Query Misses
- **Context**: Testing BM25 top-3 retrieval (`optimized.py` and `server/src/retrieval/bm25.js`) across all 15 questions in `eval/questions.txt`.
- **What the AI got wrong**: The initial BM25 tokenizer kept common English stopwords (`the`, `is`, `my`, `in`), causing off-topic Q10 (`"Who won the IPL?"`) to match 3 unrelated KB entries on `"the"`, and missed `kb-004` (`orders`) for Q14 (`"My order hasn't arrived yet, where is it?"`) because `"arrived"` and `"where"` had no overlap with `"ship"` / `"delivery"` / `"status"`. Additionally, `optimized.py` initially fell back to returning 3 zero-score documents when no term matched.
- **How it was caught & fixed**: Caught by running a 15-question local BM25 retrieval dry-run before live API calls. Added a clean `STOPWORDS` filter, query-only synonym/Hinglish expansion (`arrived`, `where`, `delayed`, `kitne din chalega`, `kaise banaye`), and aligned `optimized.py` with `bm25.js` to return `[]` when no KB entry scores `> 0`.

---

## 1 Decision I Made Myself Against the AI's Suggestion (and Why)

### Preserving Python Evaluation Scripts Alongside a React + Node.js App With Automatic CSV-to-Map Fallback
- **AI Suggestion**: Early on, there was a choice between either running the entire evaluation inside Node.js or requiring a running MongoDB instance for all Part C endpoints.
- **Why it was rejected**: Rewriting the Python starter evaluator in Node.js breaks the assignment's mandatory `baseline.py` contract and comparability, while requiring every reviewer to boot a local MongoDB daemon or configure Atlas just to test Part C adds setup friction and risks exceeding the 5-minute run-time goal.
- **Final Decision & Tradeoffs**: Kept `baseline.py` and `optimized.py` in Python at the project root for reproducible Part B evaluation, while building `orderRepository.js` in Node.js with **dual-mode persistence**: it queries indexed Mongoose collections (`Order`, `Ticket`) whenever `MONGODB_URI` is connected, and seamlessly falls back to in-memory `Map` indexes (`byPhone`, `byOrderId`, `byAwb`) over `data/orders.csv` and `data/tickets.csv` when `MONGODB_URI` is unset. The tradeoff is that ticket resolutions in CSV fallback mode live in memory for the server session unless MongoDB is connected, which is clearly surfaced in the UI header (`MongoDB` vs `CSV Fallback`).
