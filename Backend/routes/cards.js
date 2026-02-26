/**
 * Card Routes
 * Defines routes for card CRUD operations
 */

import express from "express"
import { createConnection } from "../config/database.js"
import { Card } from "../models/Card.js"
import { asyncHandler, ValidationError, NotFoundError, ConflictError } from "../middleware/errorHandler.js"
import { requireRole } from "../middleware/auth.js"

const router = express.Router()

// Get all cards
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const db = createConnection()

    try {
      const cardModel = new Card(db)
      const cards = await cardModel.findAll()

      res.json({ cards })
    } finally {
      db.close()
    }
  }),
)

// Get card by ID
router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = req.params
    const db = createConnection()

    try {
      const cardModel = new Card(db)
      const card = await cardModel.findById(id)

      if (!card) {
        throw new NotFoundError("Card not found")
      }

      res.json({ card })
    } finally {
      db.close()
    }
  }),
)

// Create new card (admin/finance only)
router.post(
  "/",
  requireRole(["Finance", "HR"]),
  asyncHandler(async (req, res) => {
    const { card_last4, employee_id } = req.body

    // Validate required fields
    if (!card_last4) {
      throw new ValidationError("Card last 4 digits are required")
    }

    // Validate card_last4 format
    if (!/^\d{4}$/.test(card_last4)) {
      throw new ValidationError("Card last 4 digits must be exactly 4 numbers")
    }

    const db = createConnection()

    try {
      const cardModel = new Card(db)

      // Check if card already exists
      const existingCard = await cardModel.findByLast4(card_last4)
      if (existingCard) {
        throw new ConflictError("Card with these last 4 digits already exists")
      }

      // Create card
      const card = await cardModel.create({
        card_last4,
        employee_id: employee_id || null,
      })

      res.status(201).json({
        message: "Card created successfully",
        card,
      })
    } finally {
      db.close()
    }
  }),
)

// Update card (admin/finance only)
router.put(
  "/:id",
  requireRole(["Finance", "HR"]),
  asyncHandler(async (req, res) => {
    const { id } = req.params
    const { card_last4, employee_id } = req.body

    const db = createConnection()

    try {
      const cardModel = new Card(db)

      // Check if card exists
      const existingCard = await cardModel.findById(id)
      if (!existingCard) {
        throw new NotFoundError("Card not found")
      }

      // Validate card_last4 format if provided
      if (card_last4 && !/^\d{4}$/.test(card_last4)) {
        throw new ValidationError("Card last 4 digits must be exactly 4 numbers")
      }

      // Check if new card_last4 is already used by another card
      if (card_last4) {
        const existingByLast4 = await cardModel.findByLast4(card_last4)
        if (existingByLast4 && existingByLast4.id !== Number.parseInt(id)) {
          throw new ConflictError("Card with these last 4 digits already exists")
        }
      }

      // Build update data
      const updateData = {}
      if (card_last4) updateData.card_last4 = card_last4
      if (employee_id !== undefined) updateData.employee_id = employee_id

      // Update card
      await cardModel.update(id, updateData)

      // Get updated card
      const updatedCard = await cardModel.findById(id)

      res.json({
        message: "Card updated successfully",
        card: updatedCard,
      })
    } finally {
      db.close()
    }
  }),
)

// Delete card (admin/finance only)
router.delete(
  "/:id",
  requireRole(["Finance", "HR"]),
  asyncHandler(async (req, res) => {
    const { id } = req.params
    const db = createConnection()

    try {
      const cardModel = new Card(db)

      // Check if card exists
      const existingCard = await cardModel.findById(id)
      if (!existingCard) {
        throw new NotFoundError("Card not found")
      }

      // Delete card
      await cardModel.delete(id)

      res.json({
        message: "Card deleted successfully",
        deletedCard: existingCard,
      })
    } finally {
      db.close()
    }
  }),
)

// Get card statistics
router.get(
  "/stats",
  requireRole(["Finance", "HR"]),
  asyncHandler(async (req, res) => {
    const db = createConnection()

    try {
      const cardModel = new Card(db)
      const stats = await cardModel.getStats()

      res.json({
        stats,
        timestamp: new Date().toISOString(),
      })
    } finally {
      db.close()
    }
  }),
)

export default router
