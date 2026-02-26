/**
 * Card Model - MongoDB/Mongoose Implementation
 * Handles all card-related database operations
 */

import mongoose from "mongoose"

const cardSchema = new mongoose.Schema(
  {
    card_last4: {
      type: String,
      required: true,
      length: 4,
      validate: {
        validator: (v) => /^\d{4}$/.test(v),
        message: "Card last 4 digits must be exactly 4 numeric characters",
      },
    },
    employee_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
  },
  {
    timestamps: true,
  },
)

// Indexes for better query performance
cardSchema.index({ card_last4: 1 })
cardSchema.index({ employee_id: 1 })
cardSchema.index({ card_last4: 1, employee_id: 1 }, { unique: true })

/**
 * Static methods for Card operations
 */

// Find card by last 4 digits
cardSchema.statics.findByLast4 = function (cardLast4) {
  return this.findOne({ card_last4: cardLast4 }).populate("employee_id", "name employee_code department")
}

// Find all cards for an employee
cardSchema.statics.findByEmployeeId = function (employeeId) {
  return this.find({ employee_id: employeeId }).populate("employee_id", "name employee_code department")
}

// Get card statistics
cardSchema.statics.getStats = async function () {
  const total = await this.countDocuments()
  const assigned = await this.countDocuments({ employee_id: { $ne: null } })

  return {
    total,
    assigned,
    unassigned: total - assigned,
  }
}

// Find all cards with employee information
cardSchema.statics.findAllWithEmployees = function () {
  return this.find({})
    .populate("employee_id", "name employee_code department")
    .sort({ "employee_id.name": 1, card_last4: 1 })
}

export const Card = mongoose.model("Card", cardSchema)
export default Card
