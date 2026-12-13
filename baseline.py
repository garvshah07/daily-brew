"""
baseline.py — Mandatory root-level baseline evaluation runner for Daily Brew (Part B).

Preserves the assignment starter contract:
- load_kb() -> combined KB string from sorted kb/*
- SYSTEM_PROMPT with {kb} placeholder
- call_llm(system, user) -> (answer_text, input_tokens, output_tokens)
- answer(question) -> {"question", "answer", "input_tokens", "output_tokens", "latency_s"}
- main() reads eval/questions.txt and writes results_baseline.json
"""

import glob
import json
import os
import sys
import time

try:
    from dotenv import load_dotenv
    from groq import Groq
except ImportError as exc:
    load_dotenv = None
    Groq = None
    _MISSING_DEP = exc.name
else:
    _MISSING_DEP = None

if load_dotenv is not None:
    load_dotenv()

MODEL = "openai/gpt-oss-120b"
TEMPERATURE = 0.2
QUESTIONS_FILE = "eval/questions.txt"
OUTPUT_FILE = "results_baseline.json"

SYSTEM_PROMPT = """You are Brew Buddy, the customer support assistant for Daily Brew.
Answer the customer's question accurately, politely, and concisely using ONLY the Knowledge Base below.

Rules:
- Do not invent prices, policies, ingredients, or delivery timelines not stated in the Knowledge Base.
- For pregnancy, heart conditions, or medication questions, advise the customer to consult their doctor and never give medical advice.
- For order status or tracking inquiries, ask for the order number and hand over to the support team.
- If the answer is not in the Knowledge Base, say you do not have that information and offer to connect them with the support team.

Knowledge Base:
{kb}"""


def load_kb():
    """Read all files matching kb/* in sorted order and return a combined string."""
    parts = []
    for path in sorted(glob.glob("kb/*")):
        if os.path.isfile(path):
            with open(path, "r", encoding="utf-8") as f:
                content = f.read().strip()
                if content:
                    parts.append(content)
    return "\n\n".join(parts)


def load_questions(path=QUESTIONS_FILE):
    """Read evaluation questions from eval/questions.txt, ignoring blanks and # comments."""
    if not os.path.exists(path):
        raise FileNotFoundError(f"Questions file not found: {path}")

    questions = []
    with open(path, "r", encoding="utf-8") as f:
        for raw_line in f:
            line = raw_line.strip()
            if not line or line.startswith("#"):
                continue
            questions.append(line)
    return questions


def get_groq_client():
    """Validate Python dependencies and GROQ_API_KEY, then return a Groq client."""
    if _MISSING_DEP is not None or Groq is None:
        print(
            f"Missing required Python package ({_MISSING_DEP}). "
            "Install dependencies with: pip install -r requirements.txt"
        )
        sys.exit(1)

    api_key = os.getenv("GROQ_API_KEY", "").strip()
    if not api_key or api_key == "your_groq_api_key_here":
        print(
            "Error: GROQ_API_KEY is missing or still set to the placeholder value.\n"
            "Copy .env.example to .env at the repository root and set your valid GROQ_API_KEY."
        )
        sys.exit(1)

    return Groq(api_key=api_key)


def call_llm(system, user):
    """Call Groq chat completions and return (answer_text, input_tokens, output_tokens)."""
    client = get_groq_client()
    response = client.chat.completions.create(
        model=MODEL,
        temperature=TEMPERATURE,
        messages=[
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
    )

    answer_text = (response.choices[0].message.content or "").strip()
    usage = response.usage
    input_tokens = getattr(usage, "prompt_tokens", 0) or 0
    output_tokens = getattr(usage, "completion_tokens", 0) or 0
    return answer_text, input_tokens, output_tokens


def answer(question):
    """Answer a single question using the full KB and return metrics dict."""
    kb = load_kb()
    system = SYSTEM_PROMPT.format(kb=kb)
    start = time.time()
    text, tok_in, tok_out = call_llm(system, question)
    latency_s = round(time.time() - start, 2)
    return {
        "question": question,
        "answer": text,
        "input_tokens": tok_in,
        "output_tokens": tok_out,
        "latency_s": latency_s,
    }


def main():
    kb = load_kb()
    if not kb:
        print("No knowledge base files found in kb/.")
        sys.exit(1)

    questions = load_questions()
    if not questions:
        print(
            f"No active questions found in {QUESTIONS_FILE}. "
            "Add your evaluation questions before running baseline.py."
        )
        sys.exit(1)

    # Validate key upfront before starting the evaluation loop
    get_groq_client()

    results = []
    for idx, question in enumerate(questions, start=1):
        try:
            result = answer(question)
        except Exception as exc:
            print(f"[{idx}/{len(questions)}] API call failed: {exc}")
            sys.exit(1)

        results.append(result)
        print(
            f"[{idx}/{len(questions)}] "
            f"in={result['input_tokens']} out={result['output_tokens']} "
            f"latency={result['latency_s']}s"
        )

    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2, ensure_ascii=False)

    print(f"Saved {len(results)} baseline results to {OUTPUT_FILE}")


if __name__ == "__main__":
    main()
