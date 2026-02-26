/**
 * Employee Monthly Expense Model - MongoDB/Mongoose Implementation
 * Handles monthly aggregated expense data
 */

import mongoose from "mongoose"

const employeeMonthlyExpenseSchema = new mongoose.Schema(
  {
    employee_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
    year: {
      type: Number,
      required: true,
    },
    month: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
    },
    total_amount: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
      default: 0,
      get: (value) => Number.parseFloat(value.toString()),
    },
    num_transactions: {
      type: Number,
      required: true,
      default: 0,
    },
  },
  {
    timestamps: { createdAt: false, updatedAt: true },
    toJSON: { getters: true },
    toObject: { getters: true },
  },
)

// Compound index for unique employee-year-month combination
employeeMonthlyExpenseSchema.index({ employee_id: 1, year: 1, month: 1 }, { unique: true })
employeeMonthlyExpenseSchema.index({ year: 1, month: 1 })

/**
 * Static methods
 */

// Find expenses by month
employeeMonthlyExpenseSchema.statics.findByMonth = function (year, month) {
  return this.find({ year, month }).populate("employee_id", "name employee_code department")
}

// Get monthly statistics
employeeMonthlyExpenseSchema.statics.getMonthlyStats = async function (year, month) {
  const stats = await this.aggregate([
    { $match: { year, month } },
    {
      $group: {
        _id: null,
        totalAmount: { $sum: { $toDouble: "$total_amount" } },
        totalTransactions: { $sum: "$num_transactions" },
        employeeCount: { $sum: 1 },
      },
    },
  ])

  return stats[0] || { totalAmount: 0, totalTransactions: 0, employeeCount: 0 }
}

export const EmployeeMonthlyExpense = mongoose.model("EmployeeMonthlyExpense", employeeMonthlyExpenseSchema)
export default EmployeeMonthlyExpense
