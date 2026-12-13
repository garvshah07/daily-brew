import {
  getTicketsQueue,
  replyAndResolveTicket,
  searchCustomerOrders,
} from "../services/support.service.js";

/**
 * GET /api/orders/search?q=<query>
 */
export async function getOrderSearch(req, res, next) {
  try {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (!q) {
      return res.status(400).json({
        error: "Query parameter 'q' (phone, order ID, or AWB) is required.",
      });
    }

    const result = await searchCustomerOrders(q);
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/tickets?status=open
 */
export async function getTickets(req, res, next) {
  try {
    const rawStatus =
      typeof req.query.status === "string" ? req.query.status.trim().toLowerCase() : "open";
    const allowed = new Set(["open", "resolved", "all"]);
    if (!allowed.has(rawStatus)) {
      return res.status(400).json({
        error: "Invalid 'status' filter. Expected 'open', 'resolved', or 'all'.",
      });
    }

    const result = await getTicketsQueue(rawStatus);
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/tickets/:ticketId/reply
 */
export async function patchTicketReply(req, res, next) {
  try {
    const { ticketId } = req.params;
    const rawReply = req.body?.reply;

    if (typeof rawReply !== "string" || rawReply.trim().length === 0) {
      return res.status(400).json({
        error: "Field 'reply' is required and must be a non-empty string.",
      });
    }

    const result = await replyAndResolveTicket(ticketId, rawReply.trim());
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}
