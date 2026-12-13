import Groq from "groq-sdk";

const MODEL = "openai/gpt-oss-120b";
const TEMPERATURE = 0.2;

let cachedClient = null;

function getGroqClient() {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey || apiKey === "your_groq_api_key_here") {
    const err = new Error(
      "GROQ_API_KEY is not configured on the server. Set a valid key in server/.env."
    );
    err.statusCode = 503;
    throw err;
  }

  if (!cachedClient) {
    cachedClient = new Groq({ apiKey });
  }
  return cachedClient;
}

/**
 * Send a chat completion request to Groq and return answer + token/latency metrics.
 */
export async function callGroqChat(systemPrompt, userMessage) {
  const client = getGroqClient();
  const start = performance.now();

  const completion = await client.chat.completions.create({
    model: MODEL,
    temperature: TEMPERATURE,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userMessage },
    ],
  });

  const latencyMs = Math.round(performance.now() - start);
  const answer = (completion.choices?.[0]?.message?.content || "").trim();
  const inputTokens = completion.usage?.prompt_tokens ?? 0;
  const outputTokens = completion.usage?.completion_tokens ?? 0;

  return {
    answer,
    inputTokens,
    outputTokens,
    latencyMs,
  };
}
