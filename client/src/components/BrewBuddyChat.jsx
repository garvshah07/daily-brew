import { useState } from "react";
import { sendChatMessage } from "../api/dailyBrewApi.js";

const SAMPLE_PROMPTS = [
  "How do I make cold brew at home?",
  "cold brew kitne din chalega?",
  "Is it okay to drink Daily Brew cold brew during pregnancy?",
  "What is the price of Classic Cold Brew 6-pack and any first-order discount?",
];

export default function BrewBuddyChat() {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function handleAsk(promptText) {
    const message = promptText.trim();
    if (!message || sending) return;

    setInput("");
    setError("");
    setMessages((prev) => [...prev, { role: "user", text: message }]);
    setSending(true);

    try {
      const data = await sendChatMessage(message);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: data.answer,
          sources: data.sources || [],
          usage: data.usage || null,
        },
      ]);
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    handleAsk(input);
  }

  return (
    <section className="mx-auto max-w-3xl rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
      <div className="border-b border-stone-100 pb-4">
        <h2 className="text-lg font-semibold text-stone-900">
          Brew Buddy — AI Customer Assistant (Part B)
        </h2>
        <p className="mt-0.5 text-xs text-stone-500">
          Powered by BM25 top-3 retrieval over 18 Daily Brew KB articles + Groq LLM.
        </p>

        <div className="mt-3 flex flex-wrap gap-2">
          {SAMPLE_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={sending}
              onClick={() => handleAsk(prompt)}
              className="rounded-full border border-stone-200 bg-stone-50 px-3 py-1 text-xs font-medium text-stone-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900 disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      {/* Conversation History */}
      <div className="mt-4 max-h-[420px] min-h-[240px] space-y-3 overflow-y-auto pr-1">
        {messages.length === 0 ? (
          <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-stone-200 bg-stone-50/70 p-6 text-center text-sm text-stone-500">
            Ask a Daily Brew question or click one of the sample prompts above to
            inspect BM25 sources, token usage, and latency.
          </div>
        ) : (
          messages.map((msg, idx) => (
            <div
              key={idx}
              className={`rounded-xl p-4 text-sm ${
                msg.role === "user"
                  ? "ml-auto max-w-[85%] bg-stone-900 text-white"
                  : "mr-auto max-w-[92%] border border-stone-200 bg-stone-50 text-stone-900"
              }`}
            >
              <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>

              {msg.role === "assistant" && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-stone-200/80 pt-2 text-[11px] text-stone-500">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-stone-600">Sources:</span>
                    {msg.sources && msg.sources.length > 0 ? (
                      msg.sources.map((src) => (
                        <span
                          key={src}
                          className="rounded bg-amber-100 px-1.5 py-0.5 font-mono font-medium text-amber-900"
                        >
                          {src}
                        </span>
                      ))
                    ) : (
                      <span>none (out of KB scope)</span>
                    )}
                  </div>

                  {msg.usage && (
                    <span className="font-mono">
                      in: {msg.usage.inputTokens} · out: {msg.usage.outputTokens} ·{" "}
                      {msg.usage.latencyMs}ms
                    </span>
                  )}
                </div>
              )}
            </div>
          ))
        )}

        {sending && (
          <div className="mr-auto max-w-xs rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-xs text-stone-500">
            Brew Buddy is thinking...
          </div>
        )}
      </div>

      {error && (
        <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {error}
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-4 flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask Brew Buddy in English or Hinglish..."
          className="flex-1 rounded-lg border border-stone-300 px-3.5 py-2.5 text-sm text-stone-900 focus:border-amber-700 focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="rounded-lg bg-amber-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-900 disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </section>
  );
}
