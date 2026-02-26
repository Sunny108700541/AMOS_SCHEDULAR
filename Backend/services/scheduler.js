/**
 * Job Scheduler Service
 * Handles automated job scheduling using node-cron
 */

import cron from "node-cron"
import { JobManager } from "./jobManager.js"
import { QueueService } from "./queueService.js"
import { fileURLToPath } from "url"
import { dirname, join } from "path"
import { readdirSync, statSync } from "fs"

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

export class Scheduler {
  constructor() {
    this.jobManager = new JobManager()
    this.queueService = new QueueService()
    this.scheduledJobs = new Map()
    this.isEnabled = process.env.ENABLE_SCHEDULER === "true"

    console.log(`⏰ Scheduler ${this.isEnabled ? "enabled" : "disabled"}`)
  }

  /**
   * Start all scheduled jobs
   */
  async start() {
    if (!this.isEnabled) {
      console.log("⏸️  Scheduler is disabled")
      return
    }

    console.log("🚀 Starting job scheduler...")

    // Daily ingest job - runs at 2:00 AM every day
    this.scheduleJob("daily-ingest", process.env.DAILY_INGEST_CRON || "0 2 * * *", async () => {
      await this.scheduleDailyIngest()
    })

    // Monthly aggregation job - runs at 3:00 AM on the 1st of every month
    this.scheduleJob("monthly-aggregate", process.env.MONTHLY_AGGREGATE_CRON || "0 3 1 * *", async () => {
      await this.scheduleMonthlyAggregation()
    })

    // Cleanup old jobs - runs at 4:00 AM every Sunday
    this.scheduleJob("cleanup-jobs", "0 4 * * 0", async () => {
      await this.scheduleJobCleanup()
    })

    // Health check for failed jobs - runs every hour
    this.scheduleJob("health-check", "0 * * * *", async () => {
      await this.checkFailedJobs()
    })

    console.log(`✅ Scheduled ${this.scheduledJobs.size} jobs`)
  }

  /**
   * Schedule a cron job
   * @param {string} name - Job name
   * @param {string} cronExpression - Cron expression
   * @param {Function} task - Task function to execute
   */
  scheduleJob(name, cronExpression, task) {
    try {
      const job = cron.schedule(
        cronExpression,
        async () => {
          console.log(`⏰ Running scheduled job: ${name}`)
          try {
            await task()
            console.log(`✅ Completed scheduled job: ${name}`)
          } catch (error) {
            console.error(`❌ Scheduled job failed: ${name}`, error)
          }
        },
        {
          scheduled: false, // Don't start immediately
          timezone: process.env.TIMEZONE || "UTC",
        },
      )

      this.scheduledJobs.set(name, {
        job,
        cronExpression,
        task,
        lastRun: null,
        nextRun: null,
      })

      // Start the job
      job.start()

      console.log(`📅 Scheduled job: ${name} (${cronExpression})`)
    } catch (error) {
      console.error(`❌ Failed to schedule job: ${name}`, error)
    }
  }

  /**
   * Schedule daily ingest job
   */
  async scheduleDailyIngest() {
    try {
      // Look for files in the uploads directory
      const uploadsDir = join(__dirname, "../uploads")
      const files = this.getUnprocessedFiles(uploadsDir)

      for (const file of files) {
        const job = await this.jobManager.createJob({
          job_type: "ingest",
          payload: {
            source: "file",
            file_path: file.path,
            date_range: {
              from: this.getYesterday(),
              to: this.getYesterday(),
            },
            tenant_id: "default",
            scheduled: true,
          },
        })

        // Queue the job for processing
        await this.queueService.publishJob("ingest", job)
      }

      console.log(`📥 Scheduled ${files.length} daily ingest jobs`)
    } catch (error) {
      console.error("❌ Failed to schedule daily ingest:", error)
    }
  }

  /**
   * Schedule monthly aggregation job
   */
  async scheduleMonthlyAggregation() {
    try {
      const lastMonth = this.getLastMonth()

      const job = await this.jobManager.createJob({
        job_type: "aggregate",
        payload: {
          month: lastMonth,
          tenant_id: "default",
          options: {
            recalculate: false,
          },
          scheduled: true,
        },
      })

      // Queue the job for processing
      await this.queueService.publishJob("aggregate", job)

      console.log(`📊 Scheduled monthly aggregation job for: ${lastMonth}`)
    } catch (error) {
      console.error("❌ Failed to schedule monthly aggregation:", error)
    }
  }

  /**
   * Schedule job cleanup
   */
  async scheduleJobCleanup() {
    try {
      await this.jobManager.cleanupOldJobs(30) // Clean jobs older than 30 days
      console.log("🧹 Completed scheduled job cleanup")
    } catch (error) {
      console.error("❌ Failed to schedule job cleanup:", error)
    }
  }

  /**
   * Check for failed jobs and alert
   */
  async checkFailedJobs() {
    try {
      const failedJobs = await this.jobManager.getJobs({
        status: "failed",
        limit: 10,
      })

      if (failedJobs.length > 0) {
        console.warn(`⚠️  Found ${failedJobs.length} failed jobs`)

        // In a production system, you might want to:
        // - Send alerts to administrators
        // - Automatically retry certain types of jobs
        // - Log to monitoring systems

        for (const job of failedJobs) {
          console.warn(`❌ Failed job: ${job.job_id} (${job.job_type}) - ${job.notes}`)
        }
      }
    } catch (error) {
      console.error("❌ Failed to check failed jobs:", error)
    }
  }

  /**
   * Get unprocessed files from directory
   * @param {string} directory - Directory path
   * @returns {Array} Array of file objects
   */
  getUnprocessedFiles(directory) {
    try {
      const files = readdirSync(directory)
      const csvFiles = files
        .filter((file) => file.endsWith(".csv") || file.endsWith(".json"))
        .map((file) => {
          const filePath = join(directory, file)
          const stats = statSync(filePath)
          return {
            name: file,
            path: filePath,
            size: stats.size,
            modified: stats.mtime,
          }
        })
        .filter((file) => {
          // Only process files that are at least 1 minute old (to avoid processing files still being uploaded)
          const oneMinuteAgo = new Date(Date.now() - 60 * 1000)
          return file.modified < oneMinuteAgo
        })

      return csvFiles
    } catch (error) {
      console.error("❌ Failed to get unprocessed files:", error)
      return []
    }
  }

  /**
   * Get yesterday's date in YYYY-MM-DD format
   * @returns {string} Yesterday's date
   */
  getYesterday() {
    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)
    return yesterday.toISOString().split("T")[0]
  }

  /**
   * Get last month in YYYY-MM format
   * @returns {string} Last month
   */
  getLastMonth() {
    const lastMonth = new Date()
    lastMonth.setMonth(lastMonth.getMonth() - 1)
    return lastMonth.toISOString().slice(0, 7)
  }

  /**
   * Stop all scheduled jobs
   */
  stop() {
    console.log("🛑 Stopping job scheduler...")

    for (const [name, jobInfo] of this.scheduledJobs) {
      jobInfo.job.stop()
      console.log(`⏹️  Stopped job: ${name}`)
    }

    this.scheduledJobs.clear()
    this.jobManager.close()

    console.log("✅ Job scheduler stopped")
  }

  /**
   * Get scheduler status
   * @returns {Object} Scheduler status
   */
  getStatus() {
    const jobs = Array.from(this.scheduledJobs.entries()).map(([name, jobInfo]) => ({
      name,
      cronExpression: jobInfo.cronExpression,
      isRunning: jobInfo.job.running,
      lastRun: jobInfo.lastRun,
      nextRun: jobInfo.nextRun,
    }))

    return {
      enabled: this.isEnabled,
      totalJobs: this.scheduledJobs.size,
      jobs,
    }
  }

  /**
   * Manually trigger a scheduled job
   * @param {string} jobName - Name of the job to trigger
   * @returns {Promise} Execution result
   */
  async triggerJob(jobName) {
    const jobInfo = this.scheduledJobs.get(jobName)

    if (!jobInfo) {
      throw new Error(`Scheduled job not found: ${jobName}`)
    }

    console.log(`🔄 Manually triggering job: ${jobName}`)

    try {
      await jobInfo.task()
      console.log(`✅ Manually triggered job completed: ${jobName}`)
      return { success: true, jobName }
    } catch (error) {
      console.error(`❌ Manually triggered job failed: ${jobName}`, error)
      throw error
    }
  }
}

// Create singleton instance
export const scheduler = new Scheduler()

// Graceful shutdown handling
process.on("SIGTERM", () => {
  console.log("🛑 SIGTERM received, stopping scheduler...")
  scheduler.stop()
})

process.on("SIGINT", () => {
  console.log("🛑 SIGINT received, stopping scheduler...")
  scheduler.stop()
})
