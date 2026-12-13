/**
 * scripts/seedDb.js
 *
 * Imports data/orders.csv and data/tickets.csv into MongoDB using Mongoose
 * models and ensures schema indexes exist.
 *
 * Usage:
 *   cd server && npm run seed
 *   (or) node scripts/seedDb.js
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { connectDB, mongoose } from "../server/src/config/db.js";
import { Order } from "../server/src/models/Order.js";
import { Ticket } from "../server/src/models/Ticket.js";
import { parseCsv } from "../server/src/utils/csv.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, "../data");

async function seed() {
  const dbResult = await connectDB();
  if (!dbResult.connected) {
    console.error(
      "Cannot seed MongoDB: ensure MONGODB_URI is configured in server/.env and MongoDB is reachable."
    );
    process.exit(1);
  }

  const ordersRaw = fs.readFileSync(path.join(DATA_DIR, "orders.csv"), "utf-8");
  const ticketsRaw = fs.readFileSync(path.join(DATA_DIR, "tickets.csv"), "utf-8");

  const orderRows = parseCsv(ordersRaw).map((row) => ({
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

  const ticketRows = parseCsv(ticketsRaw).map((row) => ({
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

  await Order.bulkWrite(
    orderRows.map((doc) => ({
      updateOne: {
        filter: { order_id: doc.order_id },
        update: { $set: doc },
        upsert: true,
      },
    }))
  );

  await Ticket.bulkWrite(
    ticketRows.map((doc) => ({
      updateOne: {
        filter: { ticket_id: doc.ticket_id },
        update: { $set: doc },
        upsert: true,
      },
    }))
  );

  await Order.syncIndexes();
  await Ticket.syncIndexes();

  console.log(
    `[seed] Upserted ${orderRows.length} orders and ${ticketRows.length} tickets into MongoDB.`
  );
  await mongoose.disconnect();
}

seed().catch(async (err) => {
  console.error("[seed] Failed:", err);
  await mongoose.disconnect();
  process.exit(1);
});
