/**
 * scripts/generateData.js
 *
 * Preserves the exact 4 starter rows in data/orders.csv and 2 starter rows in
 * data/tickets.csv, then deterministically generates realistic Indian D2C coffee
 * orders up to 1,000 total orders and 45 total support tickets anchored around
 * 2026-11-27T12:00:00Z.
 *
 * Usage: node scripts/generateData.js
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, "../data");
const ORDERS_PATH = path.join(DATA_DIR, "orders.csv");
const TICKETS_PATH = path.join(DATA_DIR, "tickets.csv");

const TOTAL_ORDERS = 1000;
const TOTAL_TICKETS = 45;
const REFERENCE_MS = Date.parse("2026-11-27T12:00:00Z");

const STARTER_ORDERS = [
  ["DB10231", "Asha R", "9876500011", "Classic Cold Brew 6-pack", "540", "shipped", "Delhivery", "DL883420", "560034", "2026-11-18T10:15:00Z"],
  ["DB10232", "Rohan Mehta", "9876500022", "Hazelnut Cold Brew 6-pack", "590", "delivered", "BlueDart", "BD772110", "400050", "2026-11-20T14:30:00Z"],
  ["DB10233", "Asha R", "9876500011", "Medium-Roast Arabica Beans 250g", "399", "packed", "XpressBees", "XB449012", "560034", "2026-11-26T09:00:00Z"],
  ["DB10234", "Priya Nair", "9876500033", "Freeze-Dried Instant Coffee 100g", "249", "returned", "DTDC", "DT551290", "110017", "2026-11-15T16:45:00Z"],
];

const STARTER_TICKETS = [
  ["T501", "9876500011", "DB10231", "open", "Where is my cold brew order?", "My Classic Cold Brew 6-pack shipped over a week ago and tracking has not moved. Can you check?", "2026-11-26T11:20:00Z", ""],
  ["T502", "9876500033", "DB10234", "open", "Order shows returned", "My instant coffee order shows returned on tracking. Please confirm refund status.", "2026-11-26T15:10:00Z", ""],
];

// Deterministic Mulberry32 PRNG so repeated runs produce identical CSV files
function createRng(seed = 20261127) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST_NAMES = [
  "Aarav", "Ananya", "Aditya", "Bhavna", "Chirag", "Deepika", "Dev", "Diya",
  "Esha", "Gaurav", "Harsh", "Isha", "Kabir", "Kavya", "Kiran", "Meera",
  "Nikhil", "Neha", "Pranav", "Pooja", "Rahul", "Riya", "Siddharth", "Sneha",
  "Tanvi", "Varun", "Vikram", "Zoya",
];

const LAST_NAMES = [
  "Sharma", "Verma", "Patel", "Iyer", "Reddy", "Kulkarni", "Desai", "Kapoor",
  "Joshi", "Malhotra", "Menon", "Rao", "Gupta", "Bhat", "Chatterjee", "Sinha",
];

const PINCODES = [
  "560034", "560001", "400050", "400001", "110017", "110001",
  "395007", "600001", "500081", "411001", "700016", "302001",
];

const CATALOG = [
  { items: "Classic Cold Brew 6-pack", total: 540 },
  { items: "Hazelnut Cold Brew 6-pack", total: 590 },
  { items: "Medium-Roast Arabica Beans 250g", total: 399 },
  { items: "Freeze-Dried Instant Coffee 100g", total: 249 },
  { items: "Classic Cold Brew 6-pack + Arabica Beans 250g", total: 939 },
  { items: "Hazelnut Cold Brew 6-pack + Instant Coffee 100g", total: 839 },
];

const COURIERS = [
  { name: "Delhivery", prefix: "DL" },
  { name: "BlueDart", prefix: "BD" },
  { name: "XpressBees", prefix: "XB" },
  { name: "DTDC", prefix: "DT" },
];

function escapeCsvCell(value) {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(headers, rows) {
  const lines = [headers.join(",")];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(","));
  }
  return `${lines.join("\n")}\n`;
}

function buildDataset() {
  const rng = createRng(20261127);
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];

  // Build ~620 unique repeat/single customers so many customers have multiple orders
  const customers = [];
  for (let i = 0; i < 620; i++) {
    const name = `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;
    const phone = `98765${String(10000 + i).slice(-5)}`;
    const pincode = pick(PINCODES);
    customers.push({ name, phone, pincode });
  }

  const orders = [...STARTER_ORDERS];
  const orderRecords = STARTER_ORDERS.map((row) => ({
    order_id: row[0],
    customer_name: row[1],
    customer_phone: row[2],
    items: row[3],
    total_inr: Number(row[4]),
    status: row[5],
    courier: row[6],
    awb: row[7],
    pincode: row[8],
    created_at: row[9],
  }));

  for (let idx = STARTER_ORDERS.length; idx < TOTAL_ORDERS; idx++) {
    const orderNumber = 10231 + idx;
    const orderId = `DB${orderNumber}`;
    const customer = customers[Math.floor(rng() * customers.length)];
    const product = pick(CATALOG);
    const courier = pick(COURIERS);
    const awb = `${courier.prefix}${String(100000 + idx * 71).slice(-6)}`;

    // Weighted status mix: delivered 52%, shipped 25%, packed 15%, returned 8%
    const roll = rng();
    let status = "delivered";
    if (roll < 0.52) status = "delivered";
    else if (roll < 0.77) status = "shipped";
    else if (roll < 0.92) status = "packed";
    else status = "returned";

    // Anchor timestamps relative to 2026-11-27T12:00:00Z
    let ageDays;
    if (status === "packed") {
      ageDays = 0.2 + rng() * 2.5;
    } else if (status === "shipped") {
      // ~30% of shipped orders are >7 days old (delayed), rest are 1-6 days old
      ageDays = rng() < 0.30 ? 8 + rng() * 8 : 1 + rng() * 5.5;
    } else if (status === "delivered") {
      ageDays = 3 + rng() * 18;
    } else {
      ageDays = 5 + rng() * 16;
    }

    const createdMs = REFERENCE_MS - Math.round(ageDays * 24 * 60 * 60 * 1000);
    const createdAt = new Date(createdMs).toISOString().replace(".000Z", "Z");

    const row = [
      orderId,
      customer.name,
      customer.phone,
      product.items,
      String(product.total),
      status,
      courier.name,
      awb,
      customer.pincode,
      createdAt,
    ];
    orders.push(row);
    orderRecords.push({
      order_id: orderId,
      customer_name: customer.name,
      customer_phone: customer.phone,
      items: product.items,
      total_inr: product.total,
      status,
      courier: courier.name,
      awb,
      pincode: customer.pincode,
      created_at: createdAt,
    });
  }

  const tickets = [...STARTER_TICKETS];

  // T503: Second open ticket for starter customer Asha R (9876500011) on DB10233
  tickets.push([
    "T503",
    "9876500011",
    "DB10233",
    "open",
    "When will my bean pack ship?",
    "I ordered Medium-Roast Arabica Beans yesterday and it still says packed. Please share dispatch ETA.",
    "2026-11-27T08:45:00Z",
    "",
  ]);

  // Identify delayed shipped orders and other orders for realistic support tickets
  const delayedShipped = orderRecords.filter(
    (o) =>
      o.order_id !== "DB10231" &&
      o.status === "shipped" &&
      REFERENCE_MS - Date.parse(o.created_at) > 7 * 24 * 60 * 60 * 1000
  );
  const packedOrders = orderRecords.filter(
    (o) => o.order_id !== "DB10233" && o.status === "packed"
  );
  const deliveredOrders = orderRecords.filter(
    (o) => o.order_id !== "DB10232" && o.status === "delivered"
  );
  const returnedOrders = orderRecords.filter(
    (o) => o.order_id !== "DB10234" && o.status === "returned"
  );

  const ticketTemplates = {
    delayed: [
      "Shipment stuck in transit",
      "My order was shipped over a week ago and still hasn't arrived. Please escalate with the courier.",
    ],
    packed: [
      "Order still showing packed",
      "It has been over a day since I placed this order. When will the courier pick it up?",
    ],
    delivered: [
      "Marked delivered but need help",
      "Tracking says delivered, or one bottle had minor leakage—please let me know next steps.",
    ],
    returned: [
      "Order returned to warehouse",
      "Tracking shows returned to origin. Can you re-ship or process my refund?",
    ],
  };

  // Pick a few customers to intentionally have 2 open tickets
  const multiTicketCustomers = [];
  for (let i = 0; i < delayedShipped.length && multiTicketCustomers.length < 4; i++) {
    const firstOrder = delayedShipped[i];
    const secondOrder = orderRecords.find(
      (o) =>
        o.customer_phone === firstOrder.customer_phone &&
        o.order_id !== firstOrder.order_id
    );
    if (secondOrder) {
      multiTicketCustomers.push([firstOrder, secondOrder]);
    }
  }

  let nextTicketNum = 504;
  const usedOrderIds = new Set(["DB10231", "DB10233", "DB10234"]);

  const addTicket = (order, templateKey, status = "open", reply = "") => {
    if (tickets.length >= TOTAL_TICKETS || !order || usedOrderIds.has(order.order_id)) {
      return;
    }
    usedOrderIds.add(order.order_id);
    const [subject, message] = ticketTemplates[templateKey];
    const offsetHours = 4 + ((nextTicketNum * 3) % 36);
    const createdMs = Math.min(
      REFERENCE_MS - 30 * 60 * 1000,
      Date.parse(order.created_at) + offsetHours * 60 * 60 * 1000
    );
    const createdAt = new Date(createdMs).toISOString().replace(".000Z", "Z");
    tickets.push([
      `T${nextTicketNum++}`,
      order.customer_phone,
      order.order_id,
      status,
      subject,
      message,
      createdAt,
      reply,
    ]);
  };

  // Add multi-ticket open pairs
  for (const [firstOrder, secondOrder] of multiTicketCustomers) {
    addTicket(firstOrder, "delayed", "open");
    addTicket(
      secondOrder,
      secondOrder.status === "packed" ? "packed" : "delivered",
      "open"
    );
  }

  // Fill remaining open tickets across delayed, packed, delivered, and returned orders
  for (let i = 0; i < 12 && tickets.length < 35; i++) {
    addTicket(delayedShipped[i + 4], "delayed", "open");
    addTicket(packedOrders[i], "packed", "open");
    addTicket(returnedOrders[i], "returned", "open");
    addTicket(deliveredOrders[i], "delivered", "open");
  }

  // Add ~10 historical resolved tickets so status filtering (`open` vs all) is meaningful
  for (let i = 15; i < deliveredOrders.length && tickets.length < TOTAL_TICKETS; i++) {
    addTicket(
      deliveredOrders[i],
      "delivered",
      "resolved",
      "Confirmed delivery via courier tracking and shared pod details with the customer."
    );
  }

  const orderHeaders = [
    "order_id",
    "customer_name",
    "customer_phone",
    "items",
    "total_inr",
    "status",
    "courier",
    "awb",
    "pincode",
    "created_at",
  ];
  const ticketHeaders = [
    "ticket_id",
    "customer_phone",
    "order_id",
    "status",
    "subject",
    "message",
    "created_at",
    "reply",
  ];

  fs.writeFileSync(ORDERS_PATH, toCsv(orderHeaders, orders), "utf-8");
  fs.writeFileSync(TICKETS_PATH, toCsv(ticketHeaders, tickets), "utf-8");

  console.log(
    `Generated ${orders.length} orders in ${ORDERS_PATH} and ${tickets.length} tickets in ${TICKETS_PATH}.`
  );
}

buildDataset();
