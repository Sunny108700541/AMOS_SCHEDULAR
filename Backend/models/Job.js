/**
 * Job Model - MongoDB/Mongoose Implementation
 * Handles job audit and tracking operations
 */

import mongoose from "mongoose"

const jobSchema = new mongoose.Schema(
  {
    job_type: {
      type: String,
      enum: ["ingest", "aggregate", "export"],
      required: true,
    },
    payload: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    status: {
      type: String,
      enum: ["queued", "running", "success", "failed"],
      default: "queued",
    },
    started_at: {
      type: Date,
      default: null,
    },
    finished_at: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      default: "",
    },
    created_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      default: null,
    },
  },
  {
    timestamps: true,
  },
)

// Indexes
jobSchema.index({ job_type: 1 })
jobSchema.index({ status: 1 })
jobSchema.index({ createdAt: -1 })

/**
 * Instance methods
 */

// Mark job as started
jobSchema.methods.markStarted = function () {
  this.status = "running"
  this.started_at = new Date()
  return this.save()
}

// Mark job as completed
jobSchema.methods.markCompleted = function (notes = "") {
  this.status = "success"
  this.finished_at = new Date()
  this.notes = notes
  return this.save()
}

// Mark job as failed
jobSchema.methods.markFailed = function (error) {
  this.status = "failed"
  this.finished_at = new Date()
  this.notes = error.message || error.toString()
  return this.save()
}

/**
 * Static methods
 */

// Get job statistics
jobSchema.statics.getStats = async function () {
  const byStatus = await this.aggregate([
    {
      $group: {
        _id: "$status",
        count: { $sum: 1 },
      },
    },
    {
      $project: {
        status: "$_id",
        count: 1,
        _id: 0,
      },
    },
  ])

  const byType = await this.aggregate([
    {
      $group: {
        _id: "$job_type",
        count: { $sum: 1 },
      },
    },
    {
      $project: {
        job_type: "$_id",
        count: 1,
        _id: 0,
      },
    },
  ])

  return {
    byStatus,
    byType,
  }
}

export const Job = mongoose.model("Job", jobSchema)
export default Job
