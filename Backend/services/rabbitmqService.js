/**
 * RabbitMQ Service
 * Real message queue implementation using RabbitMQ
 */

import amqp from "amqplib"
import { EventEmitter } from "events"

export class RabbitMQService extends EventEmitter {
  constructor(options = {}) {
    super()

    this.config = {
      url: process.env.RABBITMQ_URL || "amqp://localhost:5672",
      exchange: process.env.RABBITMQ_EXCHANGE || "job_scheduler",
      queues: {
        ingest: process.env.RABBITMQ_INGEST_QUEUE || "ingest.jobs",
        aggregate: process.env.RABBITMQ_AGGREGATE_QUEUE || "aggregate.jobs",
        export: process.env.RABBITMQ_EXPORT_QUEUE || "export.jobs",
      },
      retryAttempts: options.retryAttempts || 3,
      retryDelay: options.retryDelay || 5000,
      heartbeat: options.heartbeat || 60,
      ...options,
    }

    this.connection = null
    this.channel = null
    this.isConnected = false
    this.isConnecting = false
    this.consumers = new Map()
    this.reconnectAttempts = 0
    this.maxReconnectAttempts = 10

    console.log("📡 RabbitMQ Service initialized")
  }

  /**
   * Connect to RabbitMQ server
   * @returns {Promise} Connection result
   */
  async connect() {
    if (this.isConnected || this.isConnecting) {
      return
    }

    this.isConnecting = true

    try {
      console.log(`🔌 Connecting to RabbitMQ: ${this.config.url}`)

      // Create connection
      this.connection = await amqp.connect(this.config.url, {
        heartbeat: this.config.heartbeat,
      })

      // Create channel
      this.channel = await this.connection.createChannel()

      // Set up error handlers
      this.connection.on("error", this.handleConnectionError.bind(this))
      this.connection.on("close", this.handleConnectionClose.bind(this))
      this.channel.on("error", this.handleChannelError.bind(this))
      this.channel.on("close", this.handleChannelClose.bind(this))

      // Set up exchange and queues
      await this.setupExchangeAndQueues()

      this.isConnected = true
      this.isConnecting = false
      this.reconnectAttempts = 0

      console.log("✅ Connected to RabbitMQ")
      this.emit("connected")

      return true
    } catch (error) {
      this.isConnecting = false
      console.error("❌ Failed to connect to RabbitMQ:", error.message)

      // Attempt reconnection
      await this.handleReconnection(error)
      throw error
    }
  }

  /**
   * Setup exchange and queues
   */
  async setupExchangeAndQueues() {
    if (!this.channel) {
      throw new Error("Channel not available")
    }

    // Create exchange
    await this.channel.assertExchange(this.config.exchange, "direct", {
      durable: true,
    })

    // Create queues and bind to exchange
    for (const [queueType, queueName] of Object.entries(this.config.queues)) {
      await this.channel.assertQueue(queueName, {
        durable: true,
        arguments: {
          "x-message-ttl": 24 * 60 * 60 * 1000, // 24 hours TTL
          "x-max-retries": this.config.retryAttempts,
        },
      })

      // Bind queue to exchange
      await this.channel.bindQueue(queueName, this.config.exchange, queueType)

      // Create dead letter queue
      const dlqName = `${queueName}.dlq`
      await this.channel.assertQueue(dlqName, { durable: true })

      console.log(`📋 Setup queue: ${queueName} (type: ${queueType})`)
    }

    console.log(`🔗 Setup exchange: ${this.config.exchange}`)
  }

  /**
   * Publish job to queue
   * @param {string} queueType - Queue type (ingest, aggregate, export)
   * @param {Object} job - Job data
   * @param {Object} options - Publishing options
   * @returns {Promise} Publication result
   */
  async publishJob(queueType, job, options = {}) {
    if (!this.isConnected || !this.channel) {
      throw new Error("RabbitMQ not connected")
    }

    const queueName = this.config.queues[queueType]
    if (!queueName) {
      throw new Error(`Unknown queue type: ${queueType}`)
    }

    try {
      const message = {
        job_id: job.job_id,
        type: queueType,
        payload: job.payload,
        timestamp: new Date().toISOString(),
        attempts: 0,
        maxAttempts: this.config.retryAttempts,
        ...options,
      }

      const messageBuffer = Buffer.from(JSON.stringify(message))

      const publishOptions = {
        persistent: true,
        messageId: job.job_id,
        timestamp: Date.now(),
        headers: {
          "x-retry-count": 0,
          "x-original-queue": queueName,
        },
        ...options.publishOptions,
      }

      // Publish to exchange with routing key
      const published = this.channel.publish(this.config.exchange, queueType, messageBuffer, publishOptions)

      if (!published) {
        throw new Error("Failed to publish message - channel buffer full")
      }

      console.log(`📤 Published job to ${queueType} queue: ${job.job_id}`)

      return {
        success: true,
        queueType,
        queueName,
        jobId: job.job_id,
        messageId: publishOptions.messageId,
      }
    } catch (error) {
      console.error(`❌ Failed to publish job to ${queueType} queue:`, error.message)
      throw error
    }
  }

  /**
   * Consume jobs from queue
   * @param {string} queueType - Queue type
   * @param {Function} handler - Message handler function
   * @param {Object} options - Consumer options
   * @returns {Promise} Consumer tag
   */
  async consumeJobs(queueType, handler, options = {}) {
    if (!this.isConnected || !this.channel) {
      throw new Error("RabbitMQ not connected")
    }

    const queueName = this.config.queues[queueType]
    if (!queueName) {
      throw new Error(`Unknown queue type: ${queueType}`)
    }

    const consumerOptions = {
      noAck: false,
      prefetch: options.prefetch || 1,
      ...options,
    }

    // Set prefetch count
    await this.channel.prefetch(consumerOptions.prefetch)

    try {
      const consumer = await this.channel.consume(
        queueName,
        async (message) => {
          if (!message) {
            return
          }

          try {
            const jobData = JSON.parse(message.content.toString())
            const retryCount = message.properties.headers["x-retry-count"] || 0

            console.log(`📥 Received job from ${queueType} queue: ${jobData.job_id}`)

            // Call the handler
            const result = await handler(jobData, message)

            // Acknowledge message on success
            this.channel.ack(message)

            console.log(`✅ Processed job from ${queueType} queue: ${jobData.job_id}`)

            return result
          } catch (error) {
            console.error(`❌ Failed to process job from ${queueType} queue:`, error.message)

            // Handle retry logic
            await this.handleMessageError(message, error, queueType)
          }
        },
        consumerOptions,
      )

      // Store consumer reference
      this.consumers.set(`${queueType}-${consumer.consumerTag}`, {
        queueType,
        queueName,
        consumerTag: consumer.consumerTag,
        handler,
        options: consumerOptions,
      })

      console.log(`👂 Started consuming from ${queueType} queue (tag: ${consumer.consumerTag})`)

      return consumer.consumerTag
    } catch (error) {
      console.error(`❌ Failed to start consumer for ${queueType} queue:`, error.message)
      throw error
    }
  }

  /**
   * Handle message processing error with retry logic
   * @param {Object} message - RabbitMQ message
   * @param {Error} error - Processing error
   * @param {string} queueType - Queue type
   */
  async handleMessageError(message, error, queueType) {
    const retryCount = message.properties.headers["x-retry-count"] || 0
    const maxRetries = message.properties.headers["x-max-retries"] || this.config.retryAttempts

    if (retryCount < maxRetries) {
      // Retry the message
      console.log(`🔄 Retrying message (attempt ${retryCount + 1}/${maxRetries})`)

      const retryMessage = {
        ...JSON.parse(message.content.toString()),
        retryCount: retryCount + 1,
        lastError: error.message,
        retryTimestamp: new Date().toISOString(),
      }

      const retryOptions = {
        persistent: true,
        headers: {
          ...message.properties.headers,
          "x-retry-count": retryCount + 1,
        },
      }

      // Delay retry
      setTimeout(
        async () => {
          try {
            await this.channel.publish(
              this.config.exchange,
              queueType,
              Buffer.from(JSON.stringify(retryMessage)),
              retryOptions,
            )
          } catch (retryError) {
            console.error("❌ Failed to retry message:", retryError.message)
          }
        },
        this.config.retryDelay * (retryCount + 1),
      ) // Exponential backoff

      // Acknowledge original message
      this.channel.ack(message)
    } else {
      // Move to dead letter queue
      console.error(`💀 Moving message to dead letter queue after ${maxRetries} attempts`)

      const dlqName = `${this.config.queues[queueType]}.dlq`
      const dlqMessage = {
        ...JSON.parse(message.content.toString()),
        finalError: error.message,
        failedAt: new Date().toISOString(),
        totalAttempts: retryCount + 1,
      }

      try {
        await this.channel.sendToQueue(dlqName, Buffer.from(JSON.stringify(dlqMessage)), { persistent: true })
      } catch (dlqError) {
        console.error("❌ Failed to send message to DLQ:", dlqError.message)
      }

      // Acknowledge original message
      this.channel.ack(message)
    }
  }

  /**
   * Stop consuming from queue
   * @param {string} consumerTag - Consumer tag
   * @returns {Promise} Stop result
   */
  async stopConsumer(consumerTag) {
    if (!this.channel) {
      return
    }

    try {
      await this.channel.cancel(consumerTag)
      this.consumers.delete(consumerTag)
      console.log(`🛑 Stopped consumer: ${consumerTag}`)
    } catch (error) {
      console.error(`❌ Failed to stop consumer ${consumerTag}:`, error.message)
    }
  }

  /**
   * Get queue status
   * @param {string} queueType - Queue type (optional)
   * @returns {Promise<Object>} Queue status
   */
  async getQueueStatus(queueType = null) {
    if (!this.isConnected || !this.channel) {
      throw new Error("RabbitMQ not connected")
    }

    try {
      if (queueType) {
        const queueName = this.config.queues[queueType]
        if (!queueName) {
          throw new Error(`Unknown queue type: ${queueType}`)
        }

        const queueInfo = await this.channel.checkQueue(queueName)
        return {
          name: queueName,
          type: queueType,
          messageCount: queueInfo.messageCount,
          consumerCount: queueInfo.consumerCount,
        }
      }

      // Get status for all queues
      const status = {}
      for (const [type, name] of Object.entries(this.config.queues)) {
        try {
          const queueInfo = await this.channel.checkQueue(name)
          status[type] = {
            name,
            type,
            messageCount: queueInfo.messageCount,
            consumerCount: queueInfo.consumerCount,
          }
        } catch (error) {
          status[type] = {
            name,
            type,
            error: error.message,
          }
        }
      }

      return {
        connected: this.isConnected,
        exchange: this.config.exchange,
        queues: status,
        consumers: this.consumers.size,
      }
    } catch (error) {
      console.error("❌ Failed to get queue status:", error.message)
      throw error
    }
  }

  /**
   * Purge queue (remove all messages)
   * @param {string} queueType - Queue type
   * @returns {Promise} Purge result
   */
  async purgeQueue(queueType) {
    if (!this.isConnected || !this.channel) {
      throw new Error("RabbitMQ not connected")
    }

    const queueName = this.config.queues[queueType]
    if (!queueName) {
      throw new Error(`Unknown queue type: ${queueType}`)
    }

    try {
      const result = await this.channel.purgeQueue(queueName)
      console.log(`🧹 Purged ${result.messageCount} messages from ${queueType} queue`)
      return { queueType, queueName, purgedCount: result.messageCount }
    } catch (error) {
      console.error(`❌ Failed to purge ${queueType} queue:`, error.message)
      throw error
    }
  }

  /**
   * Handle connection error
   * @param {Error} error - Connection error
   */
  handleConnectionError(error) {
    console.error("❌ RabbitMQ connection error:", error.message)
    this.isConnected = false
    this.emit("error", error)
  }

  /**
   * Handle connection close
   */
  handleConnectionClose() {
    console.warn("⚠️  RabbitMQ connection closed")
    this.isConnected = false
    this.emit("disconnected")

    // Attempt reconnection
    this.handleReconnection(new Error("Connection closed"))
  }

  /**
   * Handle channel error
   * @param {Error} error - Channel error
   */
  handleChannelError(error) {
    console.error("❌ RabbitMQ channel error:", error.message)
    this.emit("channelError", error)
  }

  /**
   * Handle channel close
   */
  handleChannelClose() {
    console.warn("⚠️  RabbitMQ channel closed")
    this.emit("channelClosed")
  }

  /**
   * Handle reconnection logic
   * @param {Error} error - Original error
   */
  async handleReconnection(error) {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error(`❌ Max reconnection attempts (${this.maxReconnectAttempts}) reached`)
      this.emit("maxReconnectAttemptsReached", error)
      return
    }

    this.reconnectAttempts++
    const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 30000) // Exponential backoff, max 30s

    console.log(
      `🔄 Attempting to reconnect to RabbitMQ (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts}) in ${delay}ms`,
    )

    setTimeout(async () => {
      try {
        await this.connect()

        // Restart consumers
        await this.restartConsumers()
      } catch (reconnectError) {
        console.error("❌ Reconnection failed:", reconnectError.message)
      }
    }, delay)
  }

  /**
   * Restart all consumers after reconnection
   */
  async restartConsumers() {
    const consumersToRestart = Array.from(this.consumers.values())
    this.consumers.clear()

    for (const consumerInfo of consumersToRestart) {
      try {
        await this.consumeJobs(consumerInfo.queueType, consumerInfo.handler, consumerInfo.options)
        console.log(`🔄 Restarted consumer for ${consumerInfo.queueType} queue`)
      } catch (error) {
        console.error(`❌ Failed to restart consumer for ${consumerInfo.queueType} queue:`, error.message)
      }
    }
  }

  /**
   * Close connection
   */
  async close() {
    console.log("🛑 Closing RabbitMQ connection...")

    // Stop all consumers
    for (const consumerTag of this.consumers.keys()) {
      await this.stopConsumer(consumerTag)
    }

    // Close channel and connection
    try {
      if (this.channel) {
        await this.channel.close()
      }
      if (this.connection) {
        await this.connection.close()
      }
    } catch (error) {
      console.error("❌ Error closing RabbitMQ connection:", error.message)
    }

    this.isConnected = false
    this.connection = null
    this.channel = null

    console.log("✅ RabbitMQ connection closed")
  }

  /**
   * Health check
   * @returns {Object} Health status
   */
  getHealthStatus() {
    return {
      connected: this.isConnected,
      reconnectAttempts: this.reconnectAttempts,
      maxReconnectAttempts: this.maxReconnectAttempts,
      consumers: this.consumers.size,
      config: {
        url: this.config.url.replace(/\/\/.*@/, "//***:***@"), // Hide credentials
        exchange: this.config.exchange,
        queues: Object.keys(this.config.queues),
      },
    }
  }
}
