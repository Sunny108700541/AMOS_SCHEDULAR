/**
 * Base Worker Class
 * Provides common functionality for all worker types
 */

import { JobManager } from "../services/jobManager.js"
import { queueService } from "../services/queueService.js"

export class BaseWorker {
  constructor(workerType, options = {}) {
    this.workerType = workerType
    this.workerId = `${workerType}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
    this.isRunning = false
    this.jobManager = new JobManager()
    this.queueService = queueService

    // Worker configuration
    this.config = {
      maxConcurrentJobs: options.maxConcurrentJobs || 1,
      retryAttempts: options.retryAttempts || 3,
      retryDelay: options.retryDelay || 5000, // 5 seconds
      healthCheckInterval: options.healthCheckInterval || 30000, // 30 seconds
      ...options,
    }

    this.currentJobs = new Map()
    this.consumerTag = null
    this.stats = {
      processed: 0,
      successful: 0,
      failed: 0,
      startTime: null,
    }

    console.log(`👷 Created ${this.workerType} worker: ${this.workerId}`)
  }

  async start() {
    if (this.isRunning) {
      console.warn(`⚠️  Worker ${this.workerId} is already running`)
      return
    }

    this.isRunning = true
    this.stats.startTime = new Date()

    console.log(`🚀 Starting ${this.workerType} worker: ${this.workerId}`)

    try {
      if (this.queueService.getServiceType() === "rabbitmq") {
        this.consumerTag = await this.queueService.consumeJobs(
          this.workerType,
          this.handleRabbitMQMessage.bind(this),
          { prefetch: this.config.maxConcurrentJobs }
        )
      } else {
        this.queueService.on("job-queued", this.handleJobQueued.bind(this))
        this.queueService.on("job-processing", this.handleJobProcessing.bind(this))
      }

      this.startHealthCheck()
      console.log(`✅ ${this.workerType} worker started: ${this.workerId}`)
    } catch (error) {
      this.isRunning = false
      console.error(`❌ Failed to start ${this.workerType} worker:`, error.message)
      throw error
    }
  }

  async stop() {
    if (!this.isRunning) return

    console.log(`🛑 Stopping ${this.workerType} worker: ${this.workerId}`)
    this.isRunning = false

    await this.waitForJobsToComplete()

    if (this.consumerTag) {
      await this.queueService.stopConsumer(this.consumerTag)
      this.consumerTag = null
    } else {
      this.queueService.removeAllListeners()
    }

    if (this.healthCheckInterval) clearInterval(this.healthCheckInterval)

    this.jobManager.close()
    console.log(`✅ ${this.workerType} worker stopped: ${this.workerId}`)
  }

  async handleRabbitMQMessage(jobData, message) {
    const job = { job_id: jobData.job_id, job_type: jobData.type, payload: jobData.payload, ...jobData }
    return await this.processJob(job)
  }

  async handleJobQueued(event) {
    const { queueName, job } = event
    if (queueName !== this.workerType) return
    if (this.currentJobs.size >= this.config.maxConcurrentJobs) {
      console.log(`⏸️  Worker ${this.workerId} at max capacity, job will wait`)
      return
    }
    await this.processJob(job)
  }

  async handleJobProcessing(event) {
    // Handled by processJob
  }

  async processJob(job) {
    const startTime = Date.now()
    this.currentJobs.set(job.job_id, { job, startTime })

    try {
      console.log(`🔄 Processing job: ${job.job_id} (${this.workerType})`)
      await this.jobManager.updateJobStatus(job.job_id, "running")
      const result = await this.executeJob(job)
      await this.jobManager.updateJobStatus(job.job_id, "success", result.message || "Job completed successfully")

      this.stats.processed++
      this.stats.successful++

      console.log(`✅ Completed job: ${job.job_id} (${Date.now() - startTime}ms)`)
      return result
    } catch (error) {
      console.error(`❌ Job failed: ${job.job_id}`, error)
      await this.jobManager.updateJobStatus(job.job_id, "failed", error.message)
      this.stats.processed++
      this.stats.failed++
      throw error
    } finally {
      this.currentJobs.delete(job.job_id)
    }
  }

  async executeJob(job) {
    throw new Error("executeJob method must be implemented by subclasses")
  }

  async waitForJobsToComplete() {
    const maxWaitTime = 30000
    const startTime = Date.now()

    while (this.currentJobs.size > 0 && Date.now() - startTime < maxWaitTime) {
      console.log(`⏳ Waiting for ${this.currentJobs.size} jobs to complete...`)
      await new Promise((resolve) => setTimeout(resolve, 1000))
    }

    if (this.currentJobs.size > 0) {
      console.warn(`⚠️  Force stopping with ${this.currentJobs.size} jobs still running`)
    }
  }

  startHealthCheck() {
    this.healthCheckInterval = setInterval(() => this.performHealthCheck(), this.config.healthCheckInterval)
  }

  performHealthCheck() {
    const uptime = this.stats.startTime ? Date.now() - this.stats.startTime.getTime() : 0
    const successRate = this.stats.processed > 0 ? (this.stats.successful / this.stats.processed) * 100 : 100

    console.log(
      `💓 Health check - Worker: ${this.workerId}, Uptime: ${Math.round(uptime / 1000)}s, ` +
        `Jobs: ${this.stats.processed}, Success Rate: ${successRate.toFixed(1)}%, Current: ${this.currentJobs.size}`
    )

    if (this.stats.processed > 10 && successRate < 80) {
      console.warn(`⚠️  Low success rate for worker ${this.workerId}: ${successRate.toFixed(1)}%`)
    }
  }

  getStatus() {
    const uptime = this.stats.startTime ? Date.now() - this.stats.startTime.getTime() : 0

    return {
      workerId: this.workerId,
      workerType: this.workerType,
      isRunning: this.isRunning,
      uptime: Math.round(uptime / 1000),
      currentJobs: this.currentJobs.size,
      maxConcurrentJobs: this.config.maxConcurrentJobs,
      consumerTag: this.consumerTag,
      queueServiceType: this.queueService.getServiceType(),
      stats: { ...this.stats, successRate: this.stats.processed > 0 ? (this.stats.successful / this.stats.processed) * 100 : 100 },
    }
  }
}
