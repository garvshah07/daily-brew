import { searchKB } from "../retrieval/bm25.js";
import { callGroqChat } from "../ai/groqClient.js";

const SYSTEM_PROMPT_TEMPLATE = `You are Brew Buddy, the customer support assistant for Daily Brew.
Answer the customer's question accurately, politely, and concisely using ONLY the Knowledge Base below.

Rules:
- Do not invent prices, policies, ingredients, or delivery timelines not stated in the Knowledge Base.
- For pregnancy, heart conditions, or medication questions, advise the customer to consult their doctor and never give medical advice.
- For order status or tracking inquiries, ask for the order number and hand over to the support team.
- If the answer is not in the Knowledge Base, say you do not have that information and offer to connect them with the support team.

Knowledge Base:
{kb}`;

/**
 * Retrieve top-3 KB documents via BM25 and generate a grounded Brew Buddy reply.
 */
export async function askBrewBuddy(message) {
  const docs = searchKB(message, 3);
  const kbContext =
    docs.length > 0
      ? docs.map((doc) => doc.raw).join("\n\n")
      : "No matching knowledge base entries found.";

  const systemPrompt = SYSTEM_PROMPT_TEMPLATE.replace("{kb}", kbContext);
  const completion = await callGroqChat(systemPrompt, message);

  return {
    answer: completion.answer,
    sources: docs.map((doc) => doc.id),
    usage: {
      inputTokens: completion.inputTokens,
      outputTokens: completion.outputTokens,
      latencyMs: completion.latencyMs,
    },
  };
}
