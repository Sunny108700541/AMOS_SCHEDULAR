/**
 * Global Error Handler Middleware - MongoDB Implementation
 * Centralized error handling for the application
 */

import fs from "fs"
import path from "path"
import logger from "../config/logger.js"

/**
 * Log error to file
 * @param {Error} error - Error object
 * @param {Object} req - Express request object
 */
const logError = (error, req) => {
  const logDir = path.join(process.cwd(), "logs")
  if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true })
  }

  const logEntry = {
    timestamp: new Date().toISOString(),
    method: req.method,
    url: req.originalUrl,
    userAgent: req.get("User-Agent"),
    ip: req.ip,
    user: req.user ? req.user.id : null,
    error: {
      name: error.name,
      message: error.message,
      stack: error.stack,
    },
  }

  // Use winston logger instead of direct file writing
  logger.error("Request error", logEntry)
}

/**
 * Global error handler middleware
 * @param {Error} err - Error object
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next function
 */
export const errorHandler = (err, req, res, next) => {
  // Log error
  console.error("Error occurred:", err)
  logError(err, req)

  // Default error response
  let statusCode = 500
  let message = "Internal server error"
  let details = null

  // Handle specific error types
  if (err.name === "ValidationError") {
    statusCode = 400
    message = "Validation failed"
    details = err.details || err.message
  } else if (err.name === "UnauthorizedError") {
    statusCode = 401
    message = "Unauthorized access"
  } else if (err.name === "ForbiddenError") {
    statusCode = 403
    message = "Access forbidden"
  } else if (err.name === "NotFoundError") {
    statusCode = 404
    message = "Resource not found"
  } else if (err.name === "ConflictError") {
    statusCode = 409
    message = "Resource conflict"
  } else if (err.name === "MongoServerError" || err.name === "MongoError") {
    if (err.code === 11000) {
      statusCode = 409
      message = "Duplicate key error"
      details = "Resource already exists"
    } else if (err.code === 121) {
      statusCode = 400
      message = "Document validation failed"
      details = err.message
    } else {
      statusCode = 500
      message = "Database error"
      details = err.message
    }
  } else if (err.name === "CastError") {
    statusCode = 400
    message = "Invalid ID format"
    details = err.message
  } else if (err.code === "ENOENT") {
    statusCode = 404
    message = "File not found"
  } else if (err.code === "EMFILE" || err.code === "ENFILE") {
    statusCode = 503
    message = "Service temporarily unavailable"
  } else if (err.name === "JsonWebTokenError") {
    statusCode = 401
    message = "Invalid token"
  } else if (err.name === "TokenExpiredError") {
    statusCode = 401
    message = "Token expired"
  }

  // Prepare error response
  const errorResponse = {
    error: message,
    timestamp: new Date().toISOString(),
    path: req.originalUrl,
    method: req.method,
  }

  // Add details in development mode
  if (process.env.NODE_ENV === "development") {
    errorResponse.details = details || err.message
    errorResponse.stack = err.stack
  } else if (details) {
    errorResponse.details = details
  }

  // Send error response
  res.status(statusCode).json(errorResponse)
}

/**
 * Async error wrapper for route handlers
 * @param {Function} fn - Async route handler function
 * @returns {Function} Wrapped function with error handling
 */
export const asyncHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next)
  }
}

/**
 * Custom error classes
 */
export class ValidationError extends Error {
  constructor(message, details = null) {
    super(message)
    this.name = "ValidationError"
    this.details = details
  }
}

export class NotFoundError extends Error {
  constructor(message = "Resource not found") {
    super(message)
    this.name = "NotFoundError"
  }
}

export class UnauthorizedError extends Error {
  constructor(message = "Unauthorized access") {
    super(message)
    this.name = "UnauthorizedError"
  }
}

export class ForbiddenError extends Error {
  constructor(message = "Access forbidden") {
    super(message)
    this.name = "ForbiddenError"
  }
}

export class ConflictError extends Error {
  constructor(message = "Resource conflict") {
    super(message)
    this.name = "ConflictError"
  }
}
