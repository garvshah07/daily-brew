const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL || "http://localhost:5000").replace(/\/+$/, "");

async function requestJson(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || `Request failed with HTTP ${response.status}`);
  }
  return payload;
}

export function checkHealth() {
  return requestJson("/api/health");
}

export function sendChatMessage(message) {
  return requestJson("/api/chat", {
    method: "POST",
    body: JSON.stringify({ message }),
  });
}

export function searchOrders(query) {
  return requestJson(`/api/orders/search?q=${encodeURIComponent(query)}`);
}

export function fetchTickets(status = "open") {
  return requestJson(`/api/tickets?status=${encodeURIComponent(status)}`);
}

export function sendTicketReply(ticketId, reply) {
  return requestJson(`/api/tickets/${encodeURIComponent(ticketId)}/reply`, {
    method: "PATCH",
    body: JSON.stringify({ reply }),
  });
}
