/**
 * Request Logger Middleware
 * Logs HTTP requests with timing and user information
 */

import { writeFileSync, existsSync, mkdirSync } from "fs"
import { join, dirname } from "path"
import { fileURLToPath } from "url"

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

/**
 * Request logger middleware
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next function
 */
export const requestLogger = (req, res, next) => {
  const startTime = Date.now()

  // Skip logging for health checks and static files
  if (req.path === "/health" || req.path.startsWith("/exports") || req.path.startsWith("/uploads")) {
    return next()
  }

  // Override res.end to capture response details
  const originalEnd = res.end
  res.end = function (chunk, encoding) {
    const endTime = Date.now()
    const duration = endTime - startTime

    // Create log entry
    const logEntry = {
      timestamp: new Date().toISOString(),
      method: req.method,
      url: req.originalUrl,
      statusCode: res.statusCode,
      duration: `${duration}ms`,
      userAgent: req.get("User-Agent"),
      ip: req.ip || req.connection.remoteAddress,
      user: req.user ? req.user.id : null,
      contentLength: res.get("Content-Length") || 0,
    }

    // Console log in development
    if (process.env.NODE_ENV === "development") {
      const statusColor = res.statusCode >= 400 ? "\x1b[31m" : res.statusCode >= 300 ? "\x1b[33m" : "\x1b[32m"
      const resetColor = "\x1b[0m"

      console.log(`${req.method} ${req.originalUrl} ${statusColor}${res.statusCode}${resetColor} ${duration}ms`)
    }

    // Write to log file
    if (process.env.NODE_ENV === "production") {
      const logDir = join(__dirname, "../logs")
      if (!existsSync(logDir)) {
        mkdirSync(logDir, { recursive: true })
      }

      const logFile = join(logDir, "access.log")
      const logLine = JSON.stringify(logEntry) + "\n"

      try {
        writeFileSync(logFile, logLine, { flag: "a" })
      } catch (error) {
        console.error("Failed to write access log:", error)
      }
    }

    // Call original end method
    originalEnd.call(this, chunk, encoding)
  }

  next()
}

/**
 * API request logger for specific endpoints
 * @param {string} action - Action being performed
 * @returns {Function} Middleware function
 */
export const apiLogger = (action) => {
  return (req, res, next) => {
    console.log(`🔄 ${action} - User: ${req.user?.name || "Unknown"} (${req.user?.id || "N/A"})`)
    next()
  }
}
