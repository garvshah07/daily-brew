import { mongoose } from "../config/db.js";

const ticketSchema = new mongoose.Schema(
  {
    ticket_id: { type: String, required: true, unique: true, index: true, trim: true },
    customer_phone: { type: String, required: true, index: true, trim: true },
    order_id: { type: String, required: true, index: true, trim: true },
    status: {
      type: String,
      required: true,
      enum: ["open", "resolved"],
      default: "open",
      index: true,
    },
    subject: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    created_at: { type: Date, required: true, index: true },
    reply: { type: String, default: "", trim: true },
    resolved_at: { type: Date, default: null },
  },
  { timestamps: false, versionKey: false }
);

ticketSchema.index({ customer_phone: 1, status: 1 });

export const Ticket = mongoose.models.Ticket || mongoose.model("Ticket", ticketSchema);
