/**
 * RabbitMQ Setup Script
 * Sets up exchanges, queues, and bindings for the job scheduler
 */

import { RabbitMQService } from "../services/rabbitmqService.js"

/**
 * Setup RabbitMQ infrastructure
 */
async function setupRabbitMQ() {
  const rabbitmq = new RabbitMQService()

  try {
    console.log("🐰 Setting up RabbitMQ infrastructure...")

    // Connect to RabbitMQ
    await rabbitmq.connect()

    console.log("✅ RabbitMQ setup completed successfully")

    // Get queue status to verify setup
    const status = await rabbitmq.getQueueStatus()
    console.log("📊 Queue Status:", JSON.stringify(status, null, 2))

    await rabbitmq.close()
  } catch (error) {
    console.error("❌ Failed to setup RabbitMQ:", error)
    process.exit(1)
  }
}

// Run setup if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  setupRabbitMQ()
}

export default setupRabbitMQ
