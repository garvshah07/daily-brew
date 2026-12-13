"""
optimized.py — BM25-optimized evaluation runner for Daily Brew (Part B).

Reads the same `eval/questions.txt` input as `baseline.py`, retrieves only the
top-3 most relevant KB entries using BM25 (`rank_bm25.BM25Okapi`) with
lowercasing, punctuation stripping, and coffee/Hinglish keyword normalization,
and saves comparable metrics + `retrieved_docs` to `results_optimized.json`.
"""

import glob
import json
import os
import re
import sys
import time

try:
    from rank_bm25 import BM25Okapi
except ImportError as exc:
    BM25Okapi = None
    _MISSING_BM25 = exc.name
else:
    _MISSING_BM25 = None

from baseline import SYSTEM_PROMPT, call_llm, get_groq_client, load_questions

OUTPUT_FILE = "results_optimized.json"
TOP_K = 3

STOPWORDS = {
    "a", "an", "and", "are", "at", "be", "but", "by", "can", "did", "do",
    "does", "for", "from", "had", "has", "have", "i", "if", "in", "is", "it",
    "me", "my", "of", "on", "or", "our", "so", "that", "the", "there", "this",
    "to", "was", "were", "what", "when", "which", "who", "will", "with", "you",
    "your",
}

# Lightweight coffee & Hinglish normalization map to bridge colloquial queries to KB terms.
KEYWORD_EXPANSIONS = {
    "arrived": ["delivery", "ship", "status", "orders"],
    "arrive": ["delivery", "ship", "status", "orders"],
    "where": ["status", "delivery", "ship", "orders"],
    "delayed": ["delivery", "ship", "status", "orders"],
    "kitne": ["how", "many", "days", "price", "cost", "much"],
    "kitna": ["how", "much", "price", "cost", "caffeine", "days"],
    "kitni": ["how", "much", "many", "days", "caffeine"],
    "din": ["days", "shelf", "life", "storage", "weeks"],
    "chalega": ["shelf", "life", "storage", "days", "fresh", "refrigerated", "finish"],
    "chalegi": ["shelf", "life", "storage", "days", "fresh", "refrigerated", "finish"],
    "rakhe": ["store", "storage", "refrigerated", "fridge", "airtight"],
    "rakhna": ["store", "storage", "refrigerated", "fridge", "airtight"],
    "fridge": ["refrigerated", "storage"],
    "kaise": ["how", "brew", "brewing", "ratio", "water"],
    "banaye": ["brew", "brewing", "ratio", "water", "steep"],
    "banate": ["brew", "brewing", "ratio", "water", "steep"],
    "banta": ["brew", "brewing", "ratio", "steep"],
    "daam": ["price", "cost", "mrp"],
    "kimat": ["price", "cost", "mrp"],
    "rate": ["price", "cost", "mrp"],
    "rupay": ["cost", "price", "mrp"],
    "rs": ["cost", "price", "mrp"],
    "kahan": ["order", "status", "delivery", "ship"],
    "pahunchega": ["delivery", "ship", "days", "order"],
    "aayega": ["delivery", "ship", "days", "order"],
    "wapas": ["return", "returns", "replace", "replaced"],
    "toota": ["damaged", "broken", "replaced"],
    "kharab": ["damaged", "leaking", "replaced", "storage"],
    "dawai": ["medication", "doctor", "health"],
    "pregnant": ["pregnancy", "doctor"],
    "goli": ["medication", "doctor"],
    "sasta": ["discount", "promo", "code", "brew15", "save"],
    "chhoot": ["discount", "promo", "code", "off"],
    "muft": ["free", "shipping"],
    "band": ["cancel", "cancelled"],
    "rokna": ["cancel", "cancelled"],
    "decaf": ["decaf", "caffeine"],
    "caffine": ["caffeine"],
    "hazlenut": ["hazelnut"],
    "v60": ["v60", "pour", "over"],
    "pourover": ["pour", "over", "v60"],
}


def tokenize(text, expand=False):
    """Lowercase, strip punctuation/stopwords, and optionally expand query keywords."""
    raw_tokens = [
        tok for tok in re.findall(r"[a-z0-9]+", text.lower())
        if tok not in STOPWORDS
    ]
    if not expand:
        return raw_tokens

    expanded = []
    for token in raw_tokens:
        expanded.append(token)
        if token in KEYWORD_EXPANSIONS:
            expanded.extend(KEYWORD_EXPANSIONS[token])
    return expanded


def load_kb_entries(kb_glob="kb/*"):
    """Load individual KB files as structured records for BM25 indexing."""
    entries = []
    for path in sorted(glob.glob(kb_glob)):
        if not os.path.isfile(path):
            continue
        with open(path, "r", encoding="utf-8") as f:
            raw = f.read().strip()
        if not raw:
            continue

        doc_id = os.path.splitext(os.path.basename(path))[0]
        topic = ""
        text_body = raw
        for line in raw.splitlines():
            if line.startswith("id:"):
                doc_id = line.split(":", 1)[1].strip()
            elif line.startswith("topic:"):
                topic = line.split(":", 1)[1].strip()
            elif line.startswith("text:"):
                text_body = line.split(":", 1)[1].strip()

        entries.append(
            {
                "id": doc_id,
                "topic": topic,
                "text": text_body,
                "raw": raw,
            }
        )
    return entries


class BM25Retriever:
    """BM25Okapi retriever over Daily Brew KB documents."""

    def __init__(self, entries=None):
        if _MISSING_BM25 is not None or BM25Okapi is None:
            print(
                f"Missing required Python package ({_MISSING_BM25}). "
                "Install dependencies with: pip install -r requirements.txt"
            )
            sys.exit(1)

        self.entries = entries if entries is not None else load_kb_entries()
        if not self.entries:
            raise ValueError("No knowledge base entries found to index.")

        corpus = [
            tokenize(f"{entry['topic']} {entry['text']}", expand=False)
            for entry in self.entries
        ]
        self.bm25 = BM25Okapi(corpus)

    def retrieve(self, query, top_k=TOP_K):
        """Return top_k KB entries ranked by BM25 score."""
        query_tokens = tokenize(query, expand=True)
        if not query_tokens:
            return []

        scores = self.bm25.get_scores(query_tokens)
        ranked = sorted(
            zip(self.entries, scores),
            key=lambda item: item[1],
            reverse=True,
        )
        return [
            {**entry, "score": round(float(score), 4)}
            for entry, score in ranked
            if score > 0
        ][:top_k]


def answer(question, retriever=None):
    """Retrieve top-3 KB entries via BM25, call Groq, and return metrics dict."""
    active_retriever = retriever or BM25Retriever()
    docs = active_retriever.retrieve(question, top_k=TOP_K)
    kb_context = (
        "\n\n".join(doc["raw"] for doc in docs)
        if docs
        else "No matching knowledge base entries found."
    )
    retrieved_ids = [doc["id"] for doc in docs]

    system = SYSTEM_PROMPT.format(kb=kb_context)
    start = time.time()
    text, tok_in, tok_out = call_llm(system, question)
    latency_s = round(time.time() - start, 2)

    return {
        "question": question,
        "answer": text,
        "input_tokens": tok_in,
        "output_tokens": tok_out,
        "latency_s": latency_s,
        "retrieved_docs": retrieved_ids,
    }


def main():
    retriever = BM25Retriever()
    questions = load_questions()
    if not questions:
        print(
            "No active questions found in eval/questions.txt. "
            "Add your evaluation questions before running optimized.py."
        )
        sys.exit(1)

    # Validate Groq API key upfront before running the batch
    get_groq_client()

    results = []
    for idx, question in enumerate(questions, start=1):
        try:
            result = answer(question, retriever=retriever)
        except Exception as exc:
            print(f"[{idx}/{len(questions)}] API call failed: {exc}")
            sys.exit(1)

        results.append(result)
        print(
            f"[{idx}/{len(questions)}] "
            f"in={result['input_tokens']} out={result['output_tokens']} "
            f"latency={result['latency_s']}s docs={result['retrieved_docs']}"
        )

    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2, ensure_ascii=False)

    print(f"Saved {len(results)} optimized results to {OUTPUT_FILE}")


if __name__ == "__main__":
    main()
