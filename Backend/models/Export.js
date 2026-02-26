/**
 * Export Model - MongoDB/Mongoose Implementation
 * Handles export file tracking and metadata
 */

import mongoose from "mongoose"

const exportSchema = new mongoose.Schema(
  {
    job_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Job",
      required: true,
    },
    file_path: {
      type: String,
      required: true,
    },
    file_url: {
      type: String,
      required: true,
    },
    file_size: {
      type: Number,
      default: 0,
    },
    export_type: {
      type: String,
      enum: ["transactions", "monthly_expenses", "employee_summary"],
      default: "transactions",
    },
    filters: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    created_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
  },
  {
    timestamps: true,
  },
)

// Indexes
exportSchema.index({ job_id: 1 })
exportSchema.index({ created_by: 1 })
exportSchema.index({ createdAt: -1 })

export const Export = mongoose.model("Export", exportSchema)
export default Export
