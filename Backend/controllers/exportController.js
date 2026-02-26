/**
 * Export Controller
 * Handles export requests and file downloads
 */

import { JobManager } from "../services/jobManager.js"
import { createConnection } from "../config/database.js"
import { promises as fs } from "fs"
import path from "path"

export class ExportController {
  constructor() {
    this.jobManager = new JobManager()
  }

  /**
   * Request data export
   */
  requestExport = async (req, res) => {
    try {
      const { type = "transactions", format = "csv", filters = {}, month } = req.body

      // Validate export type
      const validTypes = ["transactions", "employee-expenses", "monthly-summary"]
      if (!validTypes.includes(type)) {
        return res.status(400).json({
          success: false,
          message: `Invalid export type. Must be one of: ${validTypes.join(", ")}`,
        })
      }

      // Validate format
      const validFormats = ["csv"]
      if (!validFormats.includes(format)) {
        return res.status(400).json({
          success: false,
          message: `Invalid export format. Must be one of: ${validFormats.join(", ")}`,
        })
      }

      // Create export job
      const jobPayload = {
        type: "export",
        export_type: type,
        format,
        filters,
        month,
        requested_by: req.user?.id,
      }

      const job = await this.jobManager.createJob(jobPayload)

      res.json({
        success: true,
        message: "Export job created successfully",
        job_id: job.job_id,
        estimated_time: "2-5 minutes",
      })
    } catch (error) {
      console.error("Request export error:", error)
      res.status(500).json({
        success: false,
        message: "Failed to request export",
        error: error.message,
      })
    }
  }

  /**
   * Get export history
   */
  getExports = async (req, res) => {
    try {
      const { page = 1, limit = 20, status } = req.query
      const db = createConnection()

      try {
        let query = `
          SELECT 
            e.*,
            j.status as job_status,
            j.started_at,
            j.finished_at,
            j.notes,
            u.name as created_by_name
          FROM exports e
          LEFT JOIN jobs j ON e.job_id = j.id
          LEFT JOIN users u ON e.created_by = u.id
          WHERE 1=1
        `

        const params = []

        if (status) {
          query += ` AND j.status = ?`
          params.push(status)
        }

        if (req.user?.role !== "admin") {
          query += ` AND e.created_by = ?`
          params.push(req.user.id)
        }

        query += ` ORDER BY e.created_at DESC LIMIT ? OFFSET ?`
        params.push(Number.parseInt(limit), (Number.parseInt(page) - 1) * Number.parseInt(limit))

        const stmt = db.prepare(query)
        const exports = stmt.all(...params)

        let countQuery = `
          SELECT COUNT(*) as total
          FROM exports e
          LEFT JOIN jobs j ON e.job_id = j.id
          WHERE 1=1
        `
        const countParams = []

        if (status) {
          countQuery += ` AND j.status = ?`
          countParams.push(status)
        }

        if (req.user?.role !== "admin") {
          countQuery += ` AND e.created_by = ?`
          countParams.push(req.user.id)
        }

        const countStmt = db.prepare(countQuery)
        const { total } = countStmt.get(...countParams)

        res.json({
          success: true,
          data: exports,
          pagination: {
            page: Number.parseInt(page),
            limit: Number.parseInt(limit),
            total,
            pages: Math.ceil(total / Number.parseInt(limit)),
          },
        })
      } finally {
        db.close()
      }
    } catch (error) {
      console.error("Get exports error:", error)
      res.status(500).json({
        success: false,
        message: "Failed to get exports",
        error: error.message,
      })
    }
  }

  /**
   * Get export by ID
   */
  getExportById = async (req, res) => {
    try {
      const { id } = req.params
      const db = createConnection()

      try {
        const stmt = db.prepare(`
          SELECT 
            e.*,
            j.status as job_status,
            j.started_at,
            j.finished_at,
            j.notes,
            u.name as created_by_name
          FROM exports e
          LEFT JOIN jobs j ON e.job_id = j.id
          LEFT JOIN users u ON e.created_by = u.id
          WHERE e.id = ?
        `)

        const exportRecord = stmt.get(id)

        if (!exportRecord) {
          return res.status(404).json({
            success: false,
            message: "Export not found",
          })
        }

        if (req.user?.role !== "admin" && exportRecord.created_by !== req.user?.id) {
          return res.status(403).json({
            success: false,
            message: "Access denied",
          })
        }

        res.json({
          success: true,
          data: exportRecord,
        })
      } finally {
        db.close()
      }
    } catch (error) {
      console.error("Get export by ID error:", error)
      res.status(500).json({
        success: false,
        message: "Failed to get export",
        error: error.message,
      })
    }
  }

  /**
   * Download export file
   */
  downloadExport = async (req, res) => {
    try {
      const { id } = req.params
      const db = createConnection()

      try {
        const stmt = db.prepare(`
          SELECT e.*, j.status as job_status
          FROM exports e
          LEFT JOIN jobs j ON e.job_id = j.id
          WHERE e.id = ?
        `)

        const exportRecord = stmt.get(id)

        if (!exportRecord) {
          return res.status(404).json({
            success: false,
            message: "Export not found",
          })
        }

        if (req.user?.role !== "admin" && exportRecord.created_by !== req.user?.id) {
          return res.status(403).json({
            success: false,
            message: "Access denied",
          })
        }

        if (exportRecord.job_status !== "success") {
          return res.status(400).json({
            success: false,
            message: "Export is not ready for download",
            status: exportRecord.job_status,
          })
        }

        const filePath = exportRecord.file_path
        try {
          await fs.access(filePath)
        } catch {
          return res.status(404).json({
            success: false,
            message: "Export file not found",
          })
        }

        const filename = path.basename(filePath)
        res.setHeader("Content-Disposition", `attachment; filename="${filename}"`)
        res.setHeader("Content-Type", "text/csv")

        const fileStream = await fs.readFile(filePath)
        res.send(fileStream)
      } finally {
        db.close()
      }
    } catch (error) {
      console.error("Download export error:", error)
      res.status(500).json({
        success: false,
        message: "Failed to download export",
        error: error.message,
      })
    }
  }

  /**
   * Delete export
   */
  deleteExport = async (req, res) => {
    try {
      const { id } = req.params
      const db = createConnection()

      try {
        const stmt = db.prepare("SELECT * FROM exports WHERE id = ?")
        const exportRecord = stmt.get(id)

        if (!exportRecord) {
          return res.status(404).json({
            success: false,
            message: "Export not found",
          })
        }

        try {
          await fs.unlink(exportRecord.file_path)
        } catch (error) {
          console.warn("Failed to delete export file:", error.message)
        }

        const deleteStmt = db.prepare("DELETE FROM exports WHERE id = ?")
        deleteStmt.run(id)

        res.json({
          success: true,
          message: "Export deleted successfully",
        })
      } finally {
        db.close()
      }
    } catch (error) {
      console.error("Delete export error:", error)
      res.status(500).json({
        success: false,
        message: "Failed to delete export",
        error: error.message,
      })
    }
  }
}
