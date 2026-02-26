/**
 * Transaction Model - MongoDB/Mongoose Implementation
 * Handles all transaction-related database operations
 */

import mongoose from "mongoose"

const transactionSchema = new mongoose.Schema(
  {
    transaction_id: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    employee_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      default: null,
    },
    card_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Card",
      default: null,
    },
    date: {
      type: Date,
      required: true,
    },
    merchant: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      default: "General",
      trim: true,
    },
    amount: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
      get: (value) => Number.parseFloat(value.toString()),
    },
    currency: {
      type: String,
      default: "USD",
      length: 3,
    },
    raw_payload: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    status: {
      type: String,
      enum: ["staged", "processed", "error"],
      default: "staged",
    },
  },
  {
    timestamps: true,
    toJSON: { getters: true },
    toObject: { getters: true },
  },
)

// Indexes for better query performance
transactionSchema.index({ transaction_id: 1 })
transactionSchema.index({ employee_id: 1, date: -1 })
transactionSchema.index({ date: -1 })
transactionSchema.index({ status: 1 })
transactionSchema.index({ category: 1 })
transactionSchema.index({ merchant: 1 })

/**
 * Static methods for Transaction operations
 */

// Find transaction by transaction ID
transactionSchema.statics.findByTransactionId = function (transactionId) {
  return this.findOne({ transaction_id: transactionId })
    .populate("employee_id", "name employee_code department")
    .populate("card_id", "card_last4")
}

// Get transactions with filters and pagination
transactionSchema.statics.findWithFilters = async function (options = {}) {
  const { page = 1, limit = 50, employee_id, month, status, category, department } = options

  const skip = (page - 1) * limit
  const query = {}

  if (employee_id) query.employee_id = employee_id

  if (month) {
    const [year, monthNum] = month.split("-")
    const startDate = new Date(year, monthNum - 1, 1)
    const endDate = new Date(year, monthNum, 0, 23, 59, 59)
    query.date = { $gte: startDate, $lte: endDate }
  }

  if (status) query.status = status
  if (category) query.category = category

  let populateQuery = department
    ? { path: "employee_id", match: { department }, select: "name employee_code department" }
    : { path: "employee_id", select: "name employee_code department" }

  const total = await this.countDocuments(query)
  const transactions = await this.find(query)
    .populate(populateQuery)
    .populate("card_id", "card_last4")
    .sort({ date: -1, createdAt: -1 })
    .skip(skip)
    .limit(limit)

  const filteredTransactions = department
    ? transactions.filter((t) => t.employee_id && t.employee_id.department === department)
    : transactions

  return {
    transactions: filteredTransactions,
    pagination: {
      page,
      limit,
      total: department ? filteredTransactions.length : total,
      pages: Math.ceil((department ? filteredTransactions.length : total) / limit),
    },
  }
}

// Update transaction status
transactionSchema.statics.updateStatus = function (id, status) {
  return this.findByIdAndUpdate(id, { status, updatedAt: new Date() }, { new: true })
}

// Reassign employee
transactionSchema.statics.reassignEmployee = function (id, employeeId) {
  return this.findByIdAndUpdate(id, { employee_id: employeeId, updatedAt: new Date() }, { new: true })
}

// Get transaction statistics
transactionSchema.statics.getStats = async function (filters = {}) {
  const { month, department } = filters
  const matchStage = {}

  if (month) {
    const [year, monthNum] = month.split("-")
    const startDate = new Date(year, monthNum - 1, 1)
    const endDate = new Date(year, monthNum, 0, 23, 59, 59)
    matchStage.date = { $gte: startDate, $lte: endDate }
  }

  const pipeline = [
    { $match: matchStage },
    {
      $lookup: {
        from: "employees",
        localField: "employee_id",
        foreignField: "_id",
        as: "employee",
      },
    },
  ]

  if (department) pipeline.push({ $match: { "employee.department": department } })

  pipeline.push({
    $group: {
      _id: null,
      total_transactions: { $sum: 1 },
      total_amount: { $sum: { $toDouble: "$amount" } },
      avg_amount: { $avg: { $toDouble: "$amount" } },
      unique_employees: { $addToSet: "$employee_id" },
      staged_count: { $sum: { $cond: [{ $eq: ["$status", "staged"] }, 1, 0] } },
      processed_count: { $sum: { $cond: [{ $eq: ["$status", "processed"] }, 1, 0] } },
      error_count: { $sum: { $cond: [{ $eq: ["$status", "error"] }, 1, 0] } },
    },
  })

  pipeline.push({
    $project: {
      _id: 0,
      total_transactions: 1,
      total_amount: { $round: ["$total_amount", 2] },
      avg_amount: { $round: ["$avg_amount", 2] },
      unique_employees: { $size: "$unique_employees" },
      staged_count: 1,
      processed_count: 1,
      error_count: 1,
    },
  })

  const result = await this.aggregate(pipeline)
  return (
    result[0] || {
      total_transactions: 0,
      total_amount: 0,
      avg_amount: 0,
      unique_employees: 0,
      staged_count: 0,
      processed_count: 0,
      error_count: 0,
    }
  )
}

// Get monthly aggregation data
transactionSchema.statics.getMonthlyAggregation = async function (month) {
  const [year, monthNum] = month.split("-")
  const startDate = new Date(year, monthNum - 1, 1)
  const endDate = new Date(year, monthNum, 0, 23, 59, 59)

  return await this.aggregate([
    { $match: { date: { $gte: startDate, $lte: endDate }, status: "processed" } },
    { $lookup: { from: "employees", localField: "employee_id", foreignField: "_id", as: "employee" } },
    { $unwind: "$employee" },
    {
      $group: {
        _id: "$employee_id",
        employee_name: { $first: "$employee.name" },
        employee_code: { $first: "$employee.employee_code" },
        department: { $first: "$employee.department" },
        num_transactions: { $sum: 1 },
        total_amount: { $sum: { $toDouble: "$amount" } },
        avg_amount: { $avg: { $toDouble: "$amount" } },
      },
    },
    {
      $project: {
        employee_id: "$_id",
        employee_name: 1,
        employee_code: 1,
        department: 1,
        num_transactions: 1,
        total_amount: { $round: ["$total_amount", 2] },
        avg_amount: { $round: ["$avg_amount", 2] },
        _id: 0,
      },
    },
    { $sort: { total_amount: -1 } },
  ])
}

export const Transaction = mongoose.model("Transaction", transactionSchema)
export default Transaction
