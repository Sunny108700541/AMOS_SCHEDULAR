/**
 * Scheduler Startup Script
 * Starts the job scheduler as a separate process
 */

import { scheduler } from "../services/scheduler.js"
import { workerManager } from "../workers/workerManager.js"

/**
 * Start scheduler and workers
 */
async function startScheduler() {
  try {
    console.log("🚀 Starting Job Scheduler System...")

    // Start workers first
    await workerManager.startAll()

    // Start scheduler
    await scheduler.start()

    console.log("✅ Job Scheduler System started successfully")

    // Keep the process running
    process.on("SIGTERM", async () => {
      console.log("🛑 SIGTERM received, shutting down...")
      scheduler.stop()
      await workerManager.stopAll()
      process.exit(0)
    })

    process.on("SIGINT", async () => {
      console.log("🛑 SIGINT received, shutting down...")
      scheduler.stop()
      await workerManager.stopAll()
      process.exit(0)
    })
  } catch (error) {
    console.error("❌ Failed to start scheduler system:", error)
    process.exit(1)
  }
}

// Start if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  startScheduler()
}

export default startScheduler
