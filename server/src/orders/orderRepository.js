import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mongoose } from "../config/db.js";
import { Order } from "../models/Order.js";
import { Ticket } from "../models/Ticket.js";
import { parseCsv } from "../utils/csv.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, "../../../data");

let csvStore = null;

function isMongoReady() {
  return mongoose.connection.readyState === 1;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizePhoneDigits(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.length > 10 && digits.startsWith("91")) {
    return digits.slice(-10);
  }
  return digits;
}

function getCsvStore() {
  if (csvStore) {
    return csvStore;
  }

  const ordersRaw = fs.readFileSync(path.join(DATA_DIR, "orders.csv"), "utf-8");
  const ticketsRaw = fs.readFileSync(path.join(DATA_DIR, "tickets.csv"), "utf-8");

  const orders = parseCsv(ordersRaw).map((row) => ({
    order_id: row.order_id,
    customer_name: row.customer_name,
    customer_phone: row.customer_phone,
    items: row.items,
    total_inr: Number(row.total_inr) || 0,
    status: row.status,
    courier: row.courier,
    awb: row.awb,
    pincode: row.pincode,
    created_at: new Date(row.created_at),
  }));

  const tickets = parseCsv(ticketsRaw).map((row) => ({
    ticket_id: row.ticket_id,
    customer_phone: row.customer_phone,
    order_id: row.order_id,
    status: row.status || "open",
    subject: row.subject,
    message: row.message,
    created_at: new Date(row.created_at),
    reply: row.reply || "",
    resolved_at: row.status === "resolved" ? new Date(row.created_at) : null,
  }));

  const ordersByOrderId = new Map();
  const ordersByAwb = new Map();
  const ordersByPhone = new Map();

  for (const order of orders) {
    ordersByOrderId.set(order.order_id.toUpperCase(), order);
    ordersByAwb.set(order.awb.toUpperCase(), order);
    const list = ordersByPhone.get(order.customer_phone) || [];
    list.push(order);
    ordersByPhone.set(order.customer_phone, list);
  }

  for (const list of ordersByPhone.values()) {
    list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }

  const ticketsById = new Map();
  const ticketsByPhone = new Map();

  for (const ticket of tickets) {
    ticketsById.set(ticket.ticket_id.toUpperCase(), ticket);
    const list = ticketsByPhone.get(ticket.customer_phone) || [];
    list.push(ticket);
    ticketsByPhone.set(ticket.customer_phone, list);
  }

  for (const list of ticketsByPhone.values()) {
    list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }

  tickets.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  csvStore = {
    ordersByOrderId,
    ordersByAwb,
    ordersByPhone,
    ticketsById,
    ticketsByPhone,
    tickets,
  };

  console.log(
    `[orders] Indexed ${orders.length} orders and ${tickets.length} tickets in memory (CSV fallback)`
  );
  return csvStore;
}

/**
 * Find all orders (newest first) and tickets for the customer matching phone, order_id, or AWB.
 */
export async function findCustomerContextByQuery(rawQuery) {
  const trimmed = String(rawQuery || "").trim();
  const upper = trimmed.toUpperCase();
  const phoneCandidate = normalizePhoneDigits(trimmed);

  if (isMongoReady()) {
    const exactRegex = new RegExp(`^${escapeRegex(trimmed)}$`, "i");
    let matchedPhone = null;

    const matchedOrder = await Order.findOne({
      $or: [
        { customer_phone: phoneCandidate || trimmed },
        { order_id: exactRegex },
        { awb: exactRegex },
      ],
    }).lean();

    if (matchedOrder) {
      matchedPhone = matchedOrder.customer_phone;
    } else if (phoneCandidate) {
      const ticketMatch = await Ticket.findOne({ customer_phone: phoneCandidate }).lean();
      if (ticketMatch) {
        matchedPhone = ticketMatch.customer_phone;
      }
    }

    if (!matchedPhone) {
      return { dataSource: "mongodb", customerPhone: null, orders: [], tickets: [] };
    }

    const [orders, tickets] = await Promise.all([
      Order.find({ customer_phone: matchedPhone }).sort({ created_at: -1 }).lean(),
      Ticket.find({ customer_phone: matchedPhone }).sort({ created_at: -1 }).lean(),
    ]);

    return { dataSource: "mongodb", customerPhone: matchedPhone, orders, tickets };
  }

  const store = getCsvStore();
  let matchedPhone = null;

  if (phoneCandidate && (store.ordersByPhone.has(phoneCandidate) || store.ticketsByPhone.has(phoneCandidate))) {
    matchedPhone = phoneCandidate;
  } else if (store.ordersByOrderId.has(upper)) {
    matchedPhone = store.ordersByOrderId.get(upper).customer_phone;
  } else if (store.ordersByAwb.has(upper)) {
    matchedPhone = store.ordersByAwb.get(upper).customer_phone;
  }

  if (!matchedPhone) {
    return { dataSource: "csv", customerPhone: null, orders: [], tickets: [] };
  }

  return {
    dataSource: "csv",
    customerPhone: matchedPhone,
    orders: [...(store.ordersByPhone.get(matchedPhone) || [])],
    tickets: [...(store.ticketsByPhone.get(matchedPhone) || [])],
  };
}

/**
 * List tickets (optionally filtered by status), along with related customer orders and open ticket counts.
 */
export async function listTicketsWithContext(status = "open") {
  const normalizedStatus = String(status || "open").toLowerCase();
  const filterStatus = normalizedStatus === "all" ? null : normalizedStatus;

  if (isMongoReady()) {
    const filter = filterStatus ? { status: filterStatus } : {};
    const tickets = await Ticket.find(filter).sort({ created_at: -1 }).lean();

    const phones = [...new Set(tickets.map((t) => t.customer_phone))];
    const [orders, openTickets] = await Promise.all([
      Order.find({ customer_phone: { $in: phones } }).sort({ created_at: -1 }).lean(),
      Ticket.find({ customer_phone: { $in: phones }, status: "open" }).lean(),
    ]);

    const ordersByPhone = new Map();
    for (const order of orders) {
      const list = ordersByPhone.get(order.customer_phone) || [];
      list.push(order);
      ordersByPhone.set(order.customer_phone, list);
    }

    const openCountByPhone = new Map();
    for (const t of openTickets) {
      openCountByPhone.set(t.customer_phone, (openCountByPhone.get(t.customer_phone) || 0) + 1);
    }

    return {
      dataSource: "mongodb",
      tickets,
      ordersByPhone,
      openCountByPhone,
    };
  }

  const store = getCsvStore();
  const tickets = filterStatus
    ? store.tickets.filter((t) => t.status === filterStatus)
    : [...store.tickets];

  const openCountByPhone = new Map();
  for (const t of store.tickets) {
    if (t.status === "open") {
      openCountByPhone.set(t.customer_phone, (openCountByPhone.get(t.customer_phone) || 0) + 1);
    }
  }

  return {
    dataSource: "csv",
    tickets,
    ordersByPhone: store.ordersByPhone,
    openCountByPhone,
  };
}

/**
 * Store an agent reply and mark the ticket resolved.
 */
export async function resolveTicketWithReply(ticketId, replyText) {
  const cleanId = String(ticketId || "").trim();

  if (isMongoReady()) {
    const updated = await Ticket.findOneAndUpdate(
      { ticket_id: new RegExp(`^${escapeRegex(cleanId)}$`, "i") },
      {
        $set: {
          status: "resolved",
          reply: replyText,
          resolved_at: new Date(),
        },
      },
      { new: true }
    ).lean();

    return { dataSource: "mongodb", ticket: updated };
  }

  const store = getCsvStore();
  const ticket = store.ticketsById.get(cleanId.toUpperCase());
  if (!ticket) {
    return { dataSource: "csv", ticket: null };
  }

  ticket.status = "resolved";
  ticket.reply = replyText;
  ticket.resolved_at = new Date();

  return { dataSource: "csv", ticket: { ...ticket } };
}
