import { getDatabaseStatus } from "../config/db.js";

/**
 * GET /api/health
 * Basic liveness and database status check.
 */
export function getHealth(_req, res) {
  res.status(200).json({
    status: "ok",
    service: "daily-brew-server",
    database: getDatabaseStatus(),
    timestamp: new Date().toISOString(),
  });
}
