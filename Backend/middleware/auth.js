/**
 * Authentication Middleware
 * JWT token validation and user authentication
 */

import jwt from "jsonwebtoken"
import Employee from "../models/Employee.js"

const JWT_SECRET = process.env.JWT_SECRET || "your-super-secret-jwt-key"

/**
 * Authentication middleware to verify JWT tokens
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next function
 */
export const authMiddleware = async (req, res, next) => {
  try {
    // Get token from Authorization header
    const authHeader = req.headers.authorization
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        error: "Access denied",
        message: "No token provided or invalid format",
      })
    }

    const token = authHeader.substring(7) // Remove 'Bearer ' prefix

    // Verify token
    const decoded = jwt.verify(token, JWT_SECRET)

    // Get user information from database using Mongoose
    const user = await Employee.findById(decoded.userId || decoded.id)

    if (!user) {
      return res.status(401).json({
        error: "Access denied",
        message: "Invalid token - user not found",
      })
    }

    // Add user info to request object
    req.user = {
      id: user._id.toString(),
      employeeCode: user.employee_code,
      name: user.name,
      email: user.email,
      department: user.department,
      role: user.role,
    }

    next()
  } catch (error) {
    if (error.name === "JsonWebTokenError") {
      return res.status(401).json({
        error: "Access denied",
        message: "Invalid token",
      })
    }

    if (error.name === "TokenExpiredError") {
      return res.status(401).json({
        error: "Access denied",
        message: "Token expired",
      })
    }

    console.error("Auth middleware error:", error)
    return res.status(500).json({
      error: "Internal server error",
      message: "Authentication failed",
    })
  }
}

export const authenticateToken = authMiddleware

/**
 * Role-based authorization middleware
 * @param {Array} allowedRoles - Array of allowed roles/departments
 * @returns {Function} Middleware function
 */
export const requireRole = (allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        error: "Access denied",
        message: "Authentication required",
      })
    }

    // Allow checking by explicit role, fall back to department if needed
    const userRole = req.user.role || req.user.department
    if (!allowedRoles.includes(userRole)) {
      return res.status(403).json({
        error: "Access denied",
        message: "Insufficient permissions",
        required: allowedRoles,
        current: userRole,
      })
    }

    next()
  }
}

/**
 * Generate JWT token for user
 * @param {Object} user - User object
 * @returns {string} JWT token
 */
export const generateToken = (user) => {
  const payload = {
    userId: user.id || user._id?.toString?.(),
    employeeCode: user.employee_code || user.employeeCode,
    email: user.email,
    department: user.department,
    role: user.role || "user",
  }

  return jwt.sign(payload, JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "24h",
  })
}
