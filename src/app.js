import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { rateLimit } from "express-rate-limit";

import chatRoutes from "./routes/chat.js";
import authOtpRoutes from "./routes/authOtpRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import authGstRoutes from "./routes/authGstRoutes.js";
import productRoutes from "./routes/productRoutes.js";
import cartRoutes from "./routes/cartRoutes.js";
import orderRoutes from "./routes/orderRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import collectiveBuyRoutes from "./routes/collectiveBuyRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import addressRoutes from "./routes/addressRoutes.js";
import profileRoutes from "./routes/profileRoutes.js";
import contactRoutes from "./routes/contactRoutes.js";
import dataRoutes from "./routes/dataRoutes.js";
import uploadRoutes from "./routes/uploadRoutes.js";
import { uploadsDirectory } from "./config/multer.js";
import { errorHandler } from "./middleware/errorMiddleware.js";

const app = express();

const trustProxyHops = process.env.TRUST_PROXY?.trim();
if (trustProxyHops && !/^\d+$/.test(trustProxyHops)) {
  throw new Error("TRUST_PROXY must be a non-negative integer");
}
app.set(
  "trust proxy",
  trustProxyHops ? Number(trustProxyHops) : process.env.RENDER ? 1 : false
);

app.use(
  helmet({
    crossOriginResourcePolicy: false,
  })
);

const configuredOrigins = [
  process.env.FRONTEND_URL,
  process.env.CLIENT_URL,
  process.env.CORS_ORIGIN,
  ...(process.env.CORS_ORIGINS || "").split(","),
];

const normalizeOrigin = (value) => {
  if (!value) return null;
  try {
    return new URL(value.trim()).origin;
  } catch {
    return null;
  }
};

const allowedOrigins = new Set([
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:5175",
  "http://localhost:5176",
  // Render production frontend; env values can add staging/custom domains.
  "https://agromitra-frontend.onrender.com",
  ...configuredOrigins.map(normalizeOrigin).filter(Boolean),
]);

const isLocalLanOrigin = (origin) => {
  if (process.env.RENDER || process.env.NODE_ENV === "production") return false;

  try {
    const { hostname, port, protocol } = new URL(origin);
    return protocol === "http:" && port === "5176" &&
      /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(hostname);
  } catch {
    return false;
  }
};

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);

      if (allowedOrigins.has(normalizeOrigin(origin)) || isLocalLanOrigin(origin)) {
        return callback(null, true);
      }

      console.error("❌ CORS blocked origin:", origin);
      return callback(new Error(`Not allowed by CORS: ${origin}`));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
morgan.token("safe-url", (req) => (req.originalUrl || req.url || "").split("?")[0]);
app.use(
  morgan(
    process.env.NODE_ENV === "production"
      ? ":method :safe-url :status :response-time ms - :res[content-length]"
      : "dev"
  )
);

app.get("/", (req, res) => {
  res.status(200).send("🚀 AgroMitra Backend Running");
});

app.get("/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    message: "Server is alive ✅",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

app.get("/ready", (req, res) => {
  const databaseConnected = mongoose.connection.readyState === 1;

  res.status(databaseConnected ? 200 : 503).json({
    status: databaseConnected ? "ready" : "unavailable",
    database: databaseConnected ? "connected" : "disconnected",
  });
});

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 150,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many requests. Please try again later." },
});

app.use(globalLimiter);
// Chat does not depend on MongoDB, so keep it available during database outages.
app.use("/api/chat", chatRoutes);

app.use("/api", (req, res, next) => {
  if (mongoose.connection.readyState === 1) {
    return next();
  }

  return res.status(503).json({
    success: false,
    message:
      "Database is not connected. Check MONGO_URI/MONGODB_URI and MongoDB network access.",
  });
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === "production" ? 50 : 500,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  skip: (req) => req.path === "/profile",
  message: {
    message:
      "Too many authentication attempts. Please try again after 15 minutes.",
  },
});

app.use("/api/auth", authLimiter);

app.use("/uploads", express.static(uploadsDirectory, { fallthrough: false, maxAge: "1d" }));

// ✅ Main auth routes: /api/auth/register, /api/auth/login
app.use("/api/auth", authRoutes);

// ✅ OTP routes: /api/auth/otp/register/send-otp
app.use("/api/auth/otp", authOtpRoutes);
app.use("/api/auth", authOtpRoutes);

// ✅ GST routes: /api/auth/seller/verify-gst
app.use("/api/auth/seller", authGstRoutes);

app.use("/api/products", productRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/collective-buys", collectiveBuyRoutes);
app.use("/api/collective-buy", collectiveBuyRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/addresses", addressRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/contact", contactRoutes);
app.use("/api/data", dataRoutes);
app.use("/api/uploads", uploadRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
    path: req.originalUrl,
  });
});

app.use(errorHandler);

export default app;
