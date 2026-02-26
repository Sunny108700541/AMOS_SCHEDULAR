/**
 * Authentication Routes
 * Defines routes for user authentication and authorization
 */

import express from "express"
import { register, login, logout, getProfile, refreshToken, changePassword } from "../controllers/authController.js"
import { authMiddleware } from "../middleware/auth.js"

const router = express.Router()

// Public routes
router.post("/register", register)
router.post("/login", login)

// Protected routes
router.post("/logout", authMiddleware, logout)
router.get("/profile", authMiddleware, getProfile)
router.post("/refresh", authMiddleware, refreshToken)
router.post("/change-password", authMiddleware, changePassword)

export default router
