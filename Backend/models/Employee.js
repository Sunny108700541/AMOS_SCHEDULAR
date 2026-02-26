/**
 * Employee Model - MongoDB/Mongoose Implementation
 * Handles all employee-related database operations
 */

import mongoose from "mongoose"

const employeeSchema = new mongoose.Schema(
  {
    employee_code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    department: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    password_hash: {
      type: String,
      default: null,
      select: false, // don't return by default for safety
    },
    role: {
      type: String,
      enum: ["admin", "user"],
      default: "user",
    },
  },
  {
    timestamps: true, // Automatically adds createdAt and updatedAt
  },
)

// Indexes for better query performance
employeeSchema.index({ employee_code: 1 })
employeeSchema.index({ email: 1 })
employeeSchema.index({ department: 1 })

/**
 * Static methods for Employee operations
 */

// Find employee by employee code
employeeSchema.statics.findByCode = function (employeeCode) {
  return this.findOne({ employee_code: employeeCode })
}

// Find employee by email
employeeSchema.statics.findByEmail = function (email) {
  return this.findOne({ email: email.toLowerCase() })
}

// Get employees with filters
employeeSchema.statics.findWithFilters = function (filters = {}) {
  const query = {}

  if (filters.department) {
    query.department = filters.department
  }

  if (filters.search) {
    query.$or = [
      { name: { $regex: filters.search, $options: "i" } },
      { employee_code: { $regex: filters.search, $options: "i" } },
      { email: { $regex: filters.search, $options: "i" } },
    ]
  }

  return this.find(query).sort({ name: 1 })
}

// Get employee statistics
employeeSchema.statics.getStats = async function () {
  const total = await this.countDocuments()
  const byDepartment = await this.aggregate([
    {
      $group: {
        _id: "$department",
        count: { $sum: 1 },
      },
    },
    {
      $project: {
        department: "$_id",
        count: 1,
        _id: 0,
      },
    },
  ])

  return {
    total,
    byDepartment,
  }
}

export const Employee = mongoose.model("Employee", employeeSchema)
export default Employee
