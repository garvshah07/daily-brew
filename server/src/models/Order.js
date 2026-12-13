import { mongoose } from "../config/db.js";

const orderSchema = new mongoose.Schema(
  {
    order_id: { type: String, required: true, unique: true, index: true, trim: true },
    customer_name: { type: String, required: true, trim: true },
    customer_phone: { type: String, required: true, index: true, trim: true },
    items: { type: String, required: true, trim: true },
    total_inr: { type: Number, required: true },
    status: {
      type: String,
      required: true,
      enum: ["packed", "shipped", "delivered", "returned"],
      index: true,
    },
    courier: { type: String, required: true, trim: true },
    awb: { type: String, required: true, index: true, trim: true },
    pincode: { type: String, required: true, trim: true },
    created_at: { type: Date, required: true, index: true },
  },
  { timestamps: false, versionKey: false }
);

// Compound index for fast newest-first customer order lookup
orderSchema.index({ customer_phone: 1, created_at: -1 });

export const Order = mongoose.models.Order || mongoose.model("Order", orderSchema);
