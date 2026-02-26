/**
 * Authentication Controller
 * Handles user login, logout, token management, and registration
 */

import bcrypt from "bcryptjs"
import { createConnection, dbGet } from "../config/database.js"
import { generateToken } from "../middleware/auth.js"
import { asyncHandler, ValidationError, UnauthorizedError } from "../middleware/errorHandler.js"

/**
 * User registration
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
export const register = asyncHandler(async (req, res) => {
  const { name, email, password, department, employeeCode } = req.body

  // Basic validation
  if (!name || !email || !password) {
    throw new ValidationError("Name, email, and password are required")
  }
  // Optional: allow department to be optional, default to "General"
  const dept = department && String(department).trim() ? String(department).trim() : "General"

  if (password.length < 6) {
    throw new ValidationError("Password must be at least 6 characters long")
  }

  const normalizedEmail = String(email).trim().toLowerCase()
  const db = createConnection()

  try {
    // Check if user already exists
    const existing = await dbGet(db, "SELECT id FROM employees WHERE email = ?", [normalizedEmail])
    if (existing) {
      throw new ValidationError("Email is already registered")
    }

    // Hash password
    const saltRounds = 10
    const passwordHash = await bcrypt.hash(password, saltRounds)

    // Generate an employee code if not provided
    const code = employeeCode && String(employeeCode).trim() ? String(employeeCode).trim() : `EMP-${Date.now()}`

    // Insert new user
    await dbGet(
      db,
      `
      INSERT INTO employees (employee_code, name, email, department, password_hash, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, datetime('now'), datetime('now'))
    `,
      [code, name, normalizedEmail, dept, passwordHash],
    )

    // Fetch the newly created user
    const user = await dbGet(db, "SELECT id, employee_code, name, email, department FROM employees WHERE email = ?", [
      normalizedEmail,
    ])

    // Issue token
    const token = generateToken(user)

    res.status(201).json({
      message: "Registration successful",
      token,
      user: {
        id: user.id,
        employeeCode: user.employee_code,
        name: user.name,
        email: user.email,
        department: user.department,
      },
    })
  } finally {
    db.close()
  }
})

/**
 * User login
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body

  // Validate input
  if (!email || !password) {
    throw new ValidationError("Email and password are required")
  }

  const db = createConnection()

  try {
    // Find user by email
    const user = await dbGet(db, "SELECT * FROM employees WHERE email = ?", [String(email).toLowerCase()])

    if (!user) {
      throw new UnauthorizedError("Invalid email or password")
    }

    // For demo purposes, we'll use a simple password check
    // In production, you should hash passwords properly
    const defaultPassword = "password123" // Default password for all demo users
    const isValidPassword = password === defaultPassword || (await bcrypt.compare(password, user.password_hash || ""))

    if (!isValidPassword) {
      throw new UnauthorizedError("Invalid email or password")
    }

    // Generate JWT token
    const token = generateToken(user)

    // Update last login timestamp
    await dbGet(db, "UPDATE employees SET updated_at = datetime('now') WHERE id = ?", [user.id])

    // Return user info and token
    res.json({
      message: "Login successful",
      token,
      user: {
        id: user.id,
        employeeCode: user.employee_code,
        name: user.name,
        email: user.email,
        department: user.department,
      },
    })
  } finally {
    db.close()
  }
})

/**
 * User logout
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
export const logout = asyncHandler(async (req, res) => {
  // In a more sophisticated system, you might maintain a blacklist of tokens
  // For now, we'll just return a success message
  res.json({
    message: "Logout successful",
    timestamp: new Date().toISOString(),
  })
})

/**
 * Get current user profile
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
export const getProfile = asyncHandler(async (req, res) => {
  const db = createConnection()

  try {
    // Get updated user information
    const user = await dbGet(
      db,
      "SELECT id, employee_code, name, email, department, created_at FROM employees WHERE id = ?",
      [req.user.id],
    )

    if (!user) {
      throw new UnauthorizedError("User not found")
    }

    res.json({
      user: {
        id: user.id,
        employeeCode: user.employee_code,
        name: user.name,
        email: user.email,
        department: user.department,
        createdAt: user.created_at,
      },
    })
  } finally {
    db.close()
  }
})

/**
 * Refresh JWT token
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
export const refreshToken = asyncHandler(async (req, res) => {
  const db = createConnection()

  try {
    // Get current user data
    const user = await dbGet(db, "SELECT * FROM employees WHERE id = ?", [req.user.id])

    if (!user) {
      throw new UnauthorizedError("User not found")
    }

    // Generate new token
    const token = generateToken(user)

    res.json({
      message: "Token refreshed successfully",
      token,
      expiresIn: process.env.JWT_EXPIRES_IN || "24h",
    })
  } finally {
    db.close()
  }
})

/**
 * Change user password
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body

  // Validate input
  if (!currentPassword || !newPassword) {
    throw new ValidationError("Current password and new password are required")
  }

  if (newPassword.length < 6) {
    throw new ValidationError("New password must be at least 6 characters long")
  }

  const db = createConnection()

  try {
    // Get user with current password hash
    const user = await dbGet(db, "SELECT * FROM employees WHERE id = ?", [req.user.id])

    if (!user) {
      throw new UnauthorizedError("User not found")
    }

    // Verify current password (support default demo password as well)
    const defaultPassword = "password123"
    const currentOk =
      currentPassword === defaultPassword || (await bcrypt.compare(currentPassword, user.password_hash || ""))

    if (!currentOk) {
      throw new UnauthorizedError("Current password is incorrect")
    }

    // Hash new password
    const saltRounds = 10
    const newPasswordHash = await bcrypt.hash(newPassword, saltRounds)

    // Update password in database
    await dbGet(db, "UPDATE employees SET password_hash = ?, updated_at = datetime('now') WHERE id = ?", [
      newPasswordHash,
      req.user.id,
    ])

    res.json({
      message: "Password changed successfully",
      timestamp: new Date().toISOString(),
    })
  } finally {
    db.close()
  }
})
