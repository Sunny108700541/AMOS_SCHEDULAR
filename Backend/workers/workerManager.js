/**
 * Worker Manager - ES Modules Implementation
 * Manages multiple worker instances and their lifecycle
 */

import { IngestWorker } from "./ingestWorker.js"
import { AggregateWorker } from "./aggregateWorker.js"
import { ExportWorker } from "./exportWorker.js"

export class WorkerManager {
  constructor(config = {}) {
    this.workers = new Map()
    this.config = {
      ingestWorkers: config.ingestWorkers || 2,
      aggregateWorkers: config.aggregateWorkers || 1,
      exportWorkers: config.exportWorkers || 1,
      ...config,
    }

    console.log("👷‍♂️ Worker Manager initialized")
  }

  async startAll() {
    console.log("🚀 Starting all workers...")

    // Start ingest workers
    for (let i = 0; i < this.config.ingestWorkers; i++) {
      const worker = new IngestWorker({
        maxConcurrentJobs: 1,
        batchSize: 100,
      })
      await worker.start()
      this.workers.set(`ingest-${i}`, worker)
    }

    // Start aggregate workers
    for (let i = 0; i < this.config.aggregateWorkers; i++) {
      const worker = new AggregateWorker({ maxConcurrentJobs: 1 })
      await worker.start()
      this.workers.set(`aggregate-${i}`, worker)
    }

    // Start export workers
    for (let i = 0; i < this.config.exportWorkers; i++) {
      const worker = new ExportWorker({ maxConcurrentJobs: 1 })
      await worker.start()
      this.workers.set(`export-${i}`, worker)
    }

    console.log(`✅ Started ${this.workers.size} workers`)
  }

  async stopAll() {
    console.log("🛑 Stopping all workers...")
    const stopPromises = Array.from(this.workers.values()).map((worker) => worker.stop())
    await Promise.all(stopPromises)
    this.workers.clear()
    console.log("✅ All workers stopped")
  }

  getStatus() {
    const workerStatuses = {}
    for (const [workerId, worker] of this.workers) {
      workerStatuses[workerId] = worker.getStatus()
    }

    const summary = {
      totalWorkers: this.workers.size,
      runningWorkers: Array.from(this.workers.values()).filter((w) => w.isRunning).length,
      workersByType: {},
    }

    for (const worker of this.workers.values()) {
      const type = worker.workerType
      if (!summary.workersByType[type]) {
        summary.workersByType[type] = { count: 0, running: 0, totalProcessed: 0, totalSuccessful: 0, totalFailed: 0 }
      }

      const typeStats = summary.workersByType[type]
      typeStats.count++
      if (worker.isRunning) typeStats.running++
      typeStats.totalProcessed += worker.stats.processed
      typeStats.totalSuccessful += worker.stats.successful
      typeStats.totalFailed += worker.stats.failed
    }

    return { summary, workers: workerStatuses }
  }

  async restartWorker(workerId) {
    const worker = this.workers.get(workerId)
    if (!worker) throw new Error(`Worker not found: ${workerId}`)

    console.log(`🔄 Restarting worker: ${workerId}`)
    await worker.stop()
    await worker.start()
    console.log(`✅ Restarted worker: ${workerId}`)
  }

  async scaleWorkers(workerType, targetCount) {
    const currentWorkers = Array.from(this.workers.entries()).filter(([id]) => id.startsWith(workerType))
    const currentCount = currentWorkers.length

    if (targetCount === currentCount) {
      console.log(`⚖️  Worker count for ${workerType} already at target: ${targetCount}`)
      return
    }

    if (targetCount > currentCount) {
      // Scale up
      for (let i = 0; i < targetCount - currentCount; i++) {
        let worker
        switch (workerType) {
          case "ingest": worker = new IngestWorker(); break
          case "aggregate": worker = new AggregateWorker(); break
          case "export": worker = new ExportWorker(); break
          default: throw new Error(`Unknown worker type: ${workerType}`)
        }
        await worker.start()
        this.workers.set(`${workerType}-${currentCount + i}`, worker)
      }
      console.log(`📈 Scaled up ${workerType} workers: ${currentCount} → ${targetCount}`)
    } else {
      // Scale down
      for (let i = 0; i < currentCount - targetCount; i++) {
        const [workerId, worker] = currentWorkers[i]
        await worker.stop()
        this.workers.delete(workerId)
      }
      console.log(`📉 Scaled down ${workerType} workers: ${currentCount} → ${targetCount}`)
    }
  }
}

// Create singleton instance
export const workerManager = new WorkerManager()

// Graceful shutdown
process.on("SIGTERM", async () => {
  console.log("🛑 SIGTERM received, stopping all workers...")
  await workerManager.stopAll()
})
process.on("SIGINT", async () => {
  console.log("🛑 SIGINT received, stopping all workers...")
  await workerManager.stopAll()
})
