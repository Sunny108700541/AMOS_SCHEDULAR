/**
 * Job Manager Service
 * Handles job creation, tracking, and status management
 */

import { v4 as uuidv4 } from "uuid"
import { createConnection, dbRun, dbGet, dbAll } from "../config/database.js"

export class JobManager {
  constructor() {
    this.db = createConnection()
  }

  /**
   * Create a new job record
   * @param {Object} jobData - Job information
   * @returns {Promise} Created job with ID
   */
  async createJob(jobData) {
    const { job_type, payload, requested_by = null } = jobData
    const job_id = uuidv4()

    const sql = `
      INSERT INTO jobs (job_id, job_type, payload, status, created_at)
      VALUES (?, ?, ?, 'queued', datetime('now'))
    `

    const result = await dbRun(this.db, sql, [job_id, job_type, JSON.stringify(payload)])

    console.log(`📝 Created ${job_type} job: ${job_id}`)

    return {
      id: result.id,
      job_id,
      job_type,
      payload,
      status: "queued",
      created_at: new Date().toISOString(),
    }
  }

  /**
   * Update job status
   * @param {string} jobId - Job ID
   * @param {string} status - New status
   * @param {string} notes - Optional notes
   * @returns {Promise} Update result
   */
  async updateJobStatus(jobId, status, notes = null) {
    const updates = ["status = ?", "updated_at = datetime('now')"]
    const params = [status]

    // Add started_at timestamp when job starts running
    if (status === "running") {
      updates.push("started_at = datetime('now')")
    }

    // Add finished_at timestamp when job completes
    if (status === "success" || status === "failed") {
      updates.push("finished_at = datetime('now')")
    }

    // Add notes if provided
    if (notes) {
      updates.push("notes = ?")
      params.push(notes)
    }

    params.push(jobId)

    const sql = `UPDATE jobs SET ${updates.join(", ")} WHERE job_id = ?`

    await dbRun(this.db, sql, params)

    console.log(`🔄 Job ${jobId} status updated to: ${status}`)

    return { jobId, status, notes }
  }

  /**
   * Get job by ID
   * @param {string} jobId - Job ID
   * @returns {Promise} Job data
   */
  async getJob(jobId) {
    const sql = "SELECT * FROM jobs WHERE job_id = ?"
    const job = await dbGet(this.db, sql, [jobId])

    if (job && job.payload) {
      job.payload = JSON.parse(job.payload)
    }

    return job
  }

  /**
   * Get jobs with filters
   * @param {Object} filters - Filter options
   * @returns {Promise} Array of jobs
   */
  async getJobs(filters = {}) {
    const { status, job_type, limit = 50, offset = 0 } = filters

    const conditions = []
    const params = []

    if (status) {
      conditions.push("status = ?")
      params.push(status)
    }

    if (job_type) {
      conditions.push("job_type = ?")
      params.push(job_type)
    }

    const whereClause = conditions.length > 0 ? "WHERE " + conditions.join(" AND ") : ""

    const sql = `
      SELECT * FROM jobs 
      ${whereClause}
      ORDER BY created_at DESC 
      LIMIT ? OFFSET ?
    `

    params.push(limit, offset)

    const jobs = await dbAll(this.db, sql, params)

    // Parse payload JSON for each job
    return jobs.map((job) => ({
      ...job,
      payload: job.payload ? JSON.parse(job.payload) : null,
    }))
  }

  /**
   * Get job statistics
   * @param {Object} filters - Filter options
   * @returns {Promise} Job statistics
   */
  async getJobStats(filters = {}) {
    const { days = 30 } = filters

    const sql = `
      SELECT 
        job_type,
        status,
        COUNT(*) as count,
        AVG(
          CASE 
            WHEN started_at IS NOT NULL AND finished_at IS NOT NULL 
            THEN (julianday(finished_at) - julianday(started_at)) * 24 * 60 * 60
            ELSE NULL 
          END
        ) as avg_duration_seconds
      FROM jobs 
      WHERE created_at >= datetime('now', '-${days} days')
      GROUP BY job_type, status
      ORDER BY job_type, status
    `

    const stats = await dbAll(this.db, sql)

    // Get overall statistics
    const overallSql = `
      SELECT 
        COUNT(*) as total_jobs,
        COUNT(CASE WHEN status = 'success' THEN 1 END) as successful_jobs,
        COUNT(CASE WHEN status = 'failed' THEN 1 END) as failed_jobs,
        COUNT(CASE WHEN status = 'running' THEN 1 END) as running_jobs,
        COUNT(CASE WHEN status = 'queued' THEN 1 END) as queued_jobs
      FROM jobs 
      WHERE created_at >= datetime('now', '-${days} days')
    `

    const overall = await dbGet(this.db, overallSql)

    return {
      overall,
      byTypeAndStatus: stats,
      period: `${days} days`,
    }
  }

  /**
   * Retry failed job
   * @param {string} jobId - Job ID
   * @returns {Promise} Updated job
   */
  async retryJob(jobId) {
    const job = await this.getJob(jobId)

    if (!job) {
      throw new Error("Job not found")
    }

    if (job.status !== "failed") {
      throw new Error("Only failed jobs can be retried")
    }

    // Reset job status and timestamps
    await this.updateJobStatus(jobId, "queued", "Job retried")

    console.log(`🔄 Retrying job: ${jobId}`)

    return await this.getJob(jobId)
  }

  /**
   * Cancel queued job
   * @param {string} jobId - Job ID
   * @returns {Promise} Updated job
   */
  async cancelJob(jobId) {
    const job = await this.getJob(jobId)

    if (!job) {
      throw new Error("Job not found")
    }

    if (job.status !== "queued") {
      throw new Error("Only queued jobs can be cancelled")
    }

    await this.updateJobStatus(jobId, "failed", "Job cancelled by user")

    console.log(`❌ Cancelled job: ${jobId}`)

    return await this.getJob(jobId)
  }

  /**
   * Clean up old completed jobs
   * @param {number} daysOld - Days old threshold
   * @returns {Promise} Cleanup result
   */
  async cleanupOldJobs(daysOld = 30) {
    const sql = `
      DELETE FROM jobs 
      WHERE status IN ('success', 'failed') 
      AND created_at < datetime('now', '-${daysOld} days')
    `

    const result = await dbRun(this.db, sql)

    console.log(`🧹 Cleaned up ${result.changes} old jobs (older than ${daysOld} days)`)

    return { deletedCount: result.changes, daysOld }
  }

  /**
   * Close database connection
   */
  close() {
    if (this.db) {
      this.db.close()
    }
  }
}
