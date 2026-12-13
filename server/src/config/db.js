import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const READY_STATES = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

let hasConfiguredUri = false;

/**
 * Connect to MongoDB using MONGODB_URI.
 * Skips connection with a warning if MONGODB_URI is unset so the API can
 * run in CSV fallback mode out of the box.
 */
export async function connectDB() {
  const uri = process.env.MONGODB_URI?.trim();

  if (!uri) {
    hasConfiguredUri = false;
    console.warn("[db] MONGODB_URI is not set. Using CSV fallback for Part C.");
    return { connected: false, status: "not_configured" };
  }

  hasConfiguredUri = true;

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log(`[db] Connected to MongoDB (${mongoose.connection.name})`);
    return { connected: true, status: "connected" };
  } catch (error) {
    console.error(`[db] MongoDB connection failed: ${error.message}`);
    return { connected: false, status: "error", error: error.message };
  }
}

export function getDatabaseStatus() {
  if (!hasConfiguredUri) {
    return "not_configured";
  }
  return READY_STATES[mongoose.connection.readyState] || "unknown";
}

export { mongoose };
