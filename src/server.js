import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "./config/mongodb.js";
import app from "./app.js";

const PORT = Number(process.env.PORT) || 5000;
const HOST = process.env.HOST || "0.0.0.0";
const INITIAL_DB_RETRY_MS = 2000;
const MAX_DB_RETRY_MS = 60000;
let dbRetryDelayMs = INITIAL_DB_RETRY_MS;
let dbRetryTimer;
let isShuttingDown = false;

const server = app.listen(PORT, HOST, () => {
  console.log(`Server running on ${HOST}:${PORT}`);
});

const connectWithRetry = async () => {
  try {
    await connectDB();
    dbRetryDelayMs = INITIAL_DB_RETRY_MS;
  } catch (error) {
    console.error("MongoDB connection failed:", error.message);
    if (!isShuttingDown) {
      dbRetryTimer = setTimeout(connectWithRetry, dbRetryDelayMs);
      dbRetryTimer.unref();
      dbRetryDelayMs = Math.min(dbRetryDelayMs * 2, MAX_DB_RETRY_MS);
    }
  }
};

void connectWithRetry();

const shutdown = (signal) => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`${signal} received; shutting down gracefully`);
  if (dbRetryTimer) clearTimeout(dbRetryTimer);

  const forceExitTimer = setTimeout(() => process.exit(1), 10000);
  forceExitTimer.unref();

  server.close(async () => {
    await mongoose.disconnect().catch((error) => {
      console.error("MongoDB disconnect failed:", error.message);
    });
    clearTimeout(forceExitTimer);
    process.exit(0);
  });
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
