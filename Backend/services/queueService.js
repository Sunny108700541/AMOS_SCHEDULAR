/**
 * Queue Service
 * Wrapper service that uses RabbitMQ for production or mock for development
 */

import { RabbitMQService } from "./rabbitmqService.js"
import { EventEmitter } from "events"

// Mock implementation for development/testing
class MockQueueService extends EventEmitter {
  constructor() {
    super()
    this.queues = new Map()
    this.workers = new Map()
    this.isConnected = false

    // Initialize queues
    this.initializeQueues()
  }

  /**
   * Initialize job queues
   */
  initializeQueues() {
    const queueNames = ["ingest", "aggregate", "export"]

    queueNames.forEach((queueName) => {
      this.queues.set(queueName, {
        name: queueName,
        jobs: [],
        processing: false,
        workers: [],
      })
    })

    this.isConnected = true
    console.log("📡 Mock Queue service initialized")
  }

  async connect() {
    this.isConnected = true
    return true
  }

  /**
   * Publish job to queue
   * @param {string} queueName - Queue name
   * @param {Object} job - Job data
   * @returns {Promise} Publication result
   */
  async publishJob(queueName, job) {
    if (!this.isConnected) {
      throw new Error("Queue service not connected")
    }

    const queue = this.queues.get(queueName)
    if (!queue) {
      throw new Error(`Queue not found: ${queueName}`)
    }

    // Add job to queue
    queue.jobs.push({
      ...job,
      queuedAt: new Date().toISOString(),
      attempts: 0,
      maxAttempts: 3,
    })

    console.log(`📤 Published job to ${queueName} queue: ${job.job_id}`)

    // Emit event for workers
    this.emit("job-queued", { queueName, job })

    // Process queue if not already processing
    this.processQueue(queueName)

    return { success: true, queueName, jobId: job.job_id }
  }

  /**
   * Process jobs in queue
   * @param {string} queueName - Queue name
   */
  async processQueue(queueName) {
    const queue = this.queues.get(queueName)
    if (!queue || queue.processing || queue.jobs.length === 0) {
      return
    }

    queue.processing = true

    while (queue.jobs.length > 0) {
      const job = queue.jobs.shift()

      try {
        console.log(`🔄 Processing job from ${queueName} queue: ${job.job_id}`)

        // Emit job processing event
        this.emit("job-processing", { queueName, job })

        // Simulate job processing delay
        await new Promise((resolve) => setTimeout(resolve, 1000))

        // In a real implementation, this would send the job to a worker
        // For now, we'll emit a success event
        this.emit("job-completed", { queueName, job, success: true })

        console.log(`✅ Completed job from ${queueName} queue: ${job.job_id}`)
      } catch (error) {
        console.error(`❌ Failed to process job from ${queueName} queue: ${job.job_id}`, error)

        job.attempts++

        if (job.attempts < job.maxAttempts) {
          // Retry job
          console.log(`🔄 Retrying job: ${job.job_id} (attempt ${job.attempts}/${job.maxAttempts})`)
          queue.jobs.push(job)
        } else {
          // Move to dead letter queue
          console.error(`💀 Job moved to dead letter queue: ${job.job_id}`)
          this.emit("job-failed", { queueName, job, error })
        }
      }
    }

    queue.processing = false
  }

  /**
   * Get queue status
   * @param {string} queueName - Queue name (optional)
   * @returns {Object} Queue status
   */
  getQueueStatus(queueName = null) {
    if (queueName) {
      const queue = this.queues.get(queueName)
      if (!queue) {
        throw new Error(`Queue not found: ${queueName}`)
      }

      return {
        name: queue.name,
        jobCount: queue.jobs.length,
        processing: queue.processing,
        workers: queue.workers.length,
      }
    }

    // Return status for all queues
    const status = {}
    for (const [name, queue] of this.queues) {
      status[name] = {
        name: queue.name,
        jobCount: queue.jobs.length,
        processing: queue.processing,
        workers: queue.workers.length,
      }
    }

    return {
      connected: this.isConnected,
      queues: status,
      totalJobs: Array.from(this.queues.values()).reduce((total, queue) => total + queue.jobs.length, 0),
    }
  }

  async close() {
    this.isConnected = false
    this.queues.clear()
    this.workers.clear()
    this.removeAllListeners()
    console.log("📡 Mock Queue service closed")
  }
}

/**
 * Queue Service Factory
 * Returns appropriate queue service based on environment
 */
export class QueueService {
  constructor() {
    // Use RabbitMQ in production, mock in development
    const useRabbitMQ = process.env.NODE_ENV === "production" || process.env.USE_RABBITMQ === "true"

    if (useRabbitMQ) {
      console.log("🐰 Using RabbitMQ queue service")
      this.service = new RabbitMQService()
    } else {
      console.log("🎭 Using Mock queue service")
      this.service = new MockQueueService()
    }

    // Proxy all methods to the underlying service
    return new Proxy(this, {
      get(target, prop) {
        if (prop in target) {
          return target[prop]
        }

        const value = target.service[prop]
        if (typeof value === "function") {
          return value.bind(target.service)
        }

        return value
      },
    })
  }

  /**
   * Initialize and connect to queue service
   */
  async initialize() {
    if (this.service.connect) {
      await this.service.connect()
    }
    console.log("✅ Queue service initialized")
  }

  /**
   * Get service type
   * @returns {string} Service type
   */
  getServiceType() {
    return this.service instanceof RabbitMQService ? "rabbitmq" : "mock"
  }
}

// Create singleton instance
export const queueService = new QueueService()

// Initialize on import
queueService.initialize().catch((error) => {
  console.error("❌ Failed to initialize queue service:", error)
})
