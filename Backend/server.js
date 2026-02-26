/**
 * Main Server File - ES Modules
 * Express server setup with middleware, routes, and error handling
 */

import express from "express"
import cors from "cors"
import dotenv from "dotenv"
import path from "path"
import fs from "fs"
import { fileURLToPath } from "url"

// Import database connection
import { connectDB } from "./config/database.js"

// Import routes
import authRoutes from "./routes/auth.js"
import employeeRoutes from "./routes/employees.js"
import cardRoutes from "./routes/cards.js"
import transactionRoutes from "./routes/transactions.js"
import jobRoutes from "./routes/jobs.js"
import exportRoutes from "./routes/exports.js"
import uploadRoutes from "./routes/upload.js"
import dashboardRoutes from "./routes/dashboard.js"

// Import middleware
import { errorHandler } from "./middleware/errorHandler.js"
import { requestLogger } from "./middleware/logger.js"
import { authMiddleware } from "./middleware/auth.js"

// Load environment variables
dotenv.config()

// __dirname replacement in ESM
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const app = express()
const PORT = process.env.PORT || 5000

const initializeDatabase = async () => {
  try {
    await connectDB()
    console.log("✅ Database connected successfully")
  } catch (error) {
    console.error("❌ Database connection failed:", error.message)
    process.exit(1)
  }
}

// Create required directories
const requiredDirs = ["uploads", "exports", "logs"]
requiredDirs.forEach((dir) => {
  const dirPath = path.join(__dirname, dir)
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true })
    console.log(`📁 Created directory: ${dir}`)
  }
})

// Middleware setup
app.use(
  cors({
    origin: process.env.CORS_ORIGIN || "http://localhost:3000",
    credentials: true,
  }),
)

app.use(express.json({ limit: "10mb" }))
app.use(express.urlencoded({ extended: true, limit: "10mb" }))
app.use(requestLogger)

// Static file serving for exports/uploads
app.use("/exports", express.static(path.join(__dirname, "exports")))
app.use("/uploads", express.static(path.join(__dirname, "uploads")))

// Health check endpoint
app.get("/health", (req, res) => {
  res.json({
    status: "healthy",
    timestamp: new Date().toISOString(),
    version: "1.0.0",
    environment: process.env.NODE_ENV || "development",
  })
})

// API Routes
app.use("/api/auth", authRoutes)
app.use("/api/employees", authMiddleware, employeeRoutes)
app.use("/api/cards", authMiddleware, cardRoutes)
app.use("/api/transactions", authMiddleware, transactionRoutes)
app.use("/api/jobs", authMiddleware, jobRoutes)
app.use("/api/exports", authMiddleware, exportRoutes)
app.use("/api/upload", authMiddleware, uploadRoutes)
app.use("/api/dashboard", dashboardRoutes)

// 404 handler
app.use("*", (req, res) => {
  res.status(404).json({
    error: "Route not found",
    path: req.originalUrl,
    method: req.method,
  })
})

// Global error handler
app.use(errorHandler)

// Graceful shutdown
process.on("SIGTERM", () => {
  console.log("🛑 SIGTERM received, shutting down gracefully")
  process.exit(0)
})

process.on("SIGINT", () => {
  console.log("🛑 SIGINT received, shutting down gracefully")
  process.exit(0)
})

const startServer = async () => {
  await initializeDatabase()

  app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`)
    console.log(`🔗 API base: http://localhost:${PORT}/api`)
    console.log(`📊 Environment: ${process.env.NODE_ENV || "development"}`)
    console.log(`🔗 Health check: http://localhost:${PORT}/health`)
  })
}

startServer()

export default app
