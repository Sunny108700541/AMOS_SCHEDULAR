/**
 * Job Routes
 * Handles job management, status, and queue operations
 */

import express from "express"
import { JobManager } from "../services/jobManager.js"
import { queueService } from "../services/queueService.js"
import { asyncHandler, ValidationError, NotFoundError } from "../middleware/errorHandler.js"
import { requireRole } from "../middleware/auth.js"

const router = express.Router()

// Get all jobs with filters
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { status, job_type, limit = 50, offset = 0 } = req.query

    const jobManager = new JobManager()

    try {
      const jobs = await jobManager.getJobs({
        status,
        job_type,
        limit: Number.parseInt(limit),
        offset: Number.parseInt(offset),
      })

      res.json({
        jobs,
        pagination: {
          limit: Number.parseInt(limit),
          offset: Number.parseInt(offset),
          total: jobs.length,
        },
      })
    } finally {
      jobManager.close()
    }
  }),
)

// Get job by ID
router.get(
  "/:jobId",
  asyncHandler(async (req, res) => {
    const { jobId } = req.params

    const jobManager = new JobManager()

    try {
      const job = await jobManager.getJob(jobId)

      if (!job) {
        throw new NotFoundError("Job not found")
      }

      res.json({ job })
    } finally {
      jobManager.close()
    }
  }),
)

// Get job status
router.get(
  "/:jobId/status",
  asyncHandler(async (req, res) => {
    const { jobId } = req.params

    const jobManager = new JobManager()

    try {
      const job = await jobManager.getJob(jobId)

      if (!job) {
        throw new NotFoundError("Job not found")
      }

      res.json({
        jobId: job.job_id,
        status: job.status,
        createdAt: job.created_at,
        startedAt: job.started_at,
        finishedAt: job.finished_at,
        notes: job.notes,
      })
    } finally {
      jobManager.close()
    }
  }),
)

// Trigger adhoc ingest job
router.post(
  "/ingest/adhoc",
  requireRole(["Finance", "HR"]),
  asyncHandler(async (req, res) => {
    const { file_path, date_range, source = "file" } = req.body

    if (!file_path && !date_range) {
      throw new ValidationError("Either file_path or date_range is required")
    }

    const jobManager = new JobManager()

    try {
      const job = await jobManager.createJob({
        job_type: "ingest",
        payload: {
          source,
          file_path,
          date_range,
          tenant_id: "default",
          requested_by: req.user.id,
          adhoc: true,
        },
      })

      // Queue the job for processing
      await queueService.publishJob("ingest", job)

      res.status(201).json({
        message: "Ingest job created and queued",
        job,
      })
    } finally {
      jobManager.close()
    }
  }),
)

// Trigger adhoc aggregate job
router.post(
  "/aggregate/adhoc",
  requireRole(["Finance", "HR"]),
  asyncHandler(async (req, res) => {
    const { month, recalculate = false } = req.body

    if (!month) {
      throw new ValidationError("Month is required (YYYY-MM format)")
    }

    // Validate month format
    if (!/^\d{4}-\d{2}$/.test(month)) {
      throw new ValidationError("Invalid month format. Expected YYYY-MM")
    }

    const jobManager = new JobManager()

    try {
      const job = await jobManager.createJob({
        job_type: "aggregate",
        payload: {
          month,
          tenant_id: "default",
          options: {
            recalculate,
          },
          requested_by: req.user.id,
          adhoc: true,
        },
      })

      // Queue the job for processing
      await queueService.publishJob("aggregate", job)

      res.status(201).json({
        message: "Aggregate job created and queued",
        job,
      })
    } finally {
      jobManager.close()
    }
  }),
)

// Retry failed job
router.post(
  "/:jobId/retry",
  requireRole(["Finance", "HR"]),
  asyncHandler(async (req, res) => {
    const { jobId } = req.params

    const jobManager = new JobManager()

    try {
      const retriedJob = await jobManager.retryJob(jobId)

      // Re-queue the job for processing
      await queueService.publishJob(retriedJob.job_type, retriedJob)

      res.json({
        message: "Job retried successfully",
        job: retriedJob,
      })
    } finally {
      jobManager.close()
    }
  }),
)

// Cancel queued job
router.post(
  "/:jobId/cancel",
  requireRole(["Finance", "HR"]),
  asyncHandler(async (req, res) => {
    const { jobId } = req.params

    const jobManager = new JobManager()

    try {
      const cancelledJob = await jobManager.cancelJob(jobId)

      res.json({
        message: "Job cancelled successfully",
        job: cancelledJob,
      })
    } finally {
      jobManager.close()
    }
  }),
)

// Get job statistics
router.get(
  "/stats",
  asyncHandler(async (req, res) => {
    const { days = 30 } = req.query

    const jobManager = new JobManager()

    try {
      const stats = await jobManager.getJobStats({
        days: Number.parseInt(days),
      })

      res.json({
        stats,
        timestamp: new Date().toISOString(),
      })
    } finally {
      jobManager.close()
    }
  }),
)

// Get queue status
router.get(
  "/queue/status",
  asyncHandler(async (req, res) => {
    const { queueType } = req.query

    try {
      const status = await queueService.getQueueStatus(queueType)

      res.json({
        queueStatus: status,
        serviceType: queueService.getServiceType(),
        timestamp: new Date().toISOString(),
      })
    } catch (error) {
      res.status(500).json({
        error: "Failed to get queue status",
        message: error.message,
      })
    }
  }),
)

// Purge queue (admin only)
router.post(
  "/queue/:queueType/purge",
  requireRole(["Finance"]),
  asyncHandler(async (req, res) => {
    const { queueType } = req.params

    if (!["ingest", "aggregate", "export"].includes(queueType)) {
      throw new ValidationError("Invalid queue type")
    }

    try {
      const result = await queueService.purgeQueue(queueType)

      res.json({
        message: `Queue ${queueType} purged successfully`,
        result,
      })
    } catch (error) {
      res.status(500).json({
        error: "Failed to purge queue",
        message: error.message,
      })
    }
  }),
)

export default router
