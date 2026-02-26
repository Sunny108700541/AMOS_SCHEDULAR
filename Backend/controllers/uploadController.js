/**
 * Upload Controller
 * Handles file uploads and triggers ingest jobs
 */
import multer from "multer"
import path from "path"
import { promises as fs } from "fs"
import { JobManager } from "../services/jobManager.js"
import { v4 as uuidv4 } from "uuid"

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const uploadDir = path.join(process.cwd(), "uploads")

    // Create uploads directory if it doesn't exist
    try {
      await fs.access(uploadDir)
    } catch {
      await fs.mkdir(uploadDir, { recursive: true })
    }

    cb(null, uploadDir)
  },
  filename: (req, file, cb) => {
    // Generate unique filename with timestamp
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-")
    const uniqueName = `${timestamp}-${uuidv4()}-${file.originalname}`
    cb(null, uniqueName)
  },
})

// File filter for CSV and JSON files
const fileFilter = (req, file, cb) => {
  const allowedTypes = [".csv", ".json"]
  const fileExt = path.extname(file.originalname).toLowerCase()

  if (allowedTypes.includes(fileExt)) {
    cb(null, true)
  } else {
    cb(new Error("Only CSV and JSON files are allowed"), false)
  }
}

// Configure multer
const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB limit
  },
})

export class UploadController {
  constructor() {
    this.jobManager = new JobManager()
  }

  /**
   * Handle file upload and create ingest job
   */
  uploadFile = async (req, res) => {
    try {
      // Use multer middleware
      upload.single("file")(req, res, async (err) => {
        if (err) {
          if (err instanceof multer.MulterError) {
            if (err.code === "LIMIT_FILE_SIZE") {
              return res.status(400).json({
                success: false,
                message: "File too large. Maximum size is 50MB.",
              })
            }
          }
          return res.status(400).json({
            success: false,
            message: err.message,
          })
        }

        if (!req.file) {
          return res.status(400).json({
            success: false,
            message: "No file uploaded",
          })
        }

        // Validate file content
        const validationResult = await this.validateFile(req.file.path)
        if (!validationResult.valid) {
          // Clean up uploaded file
          await fs.unlink(req.file.path).catch(console.error)

          return res.status(400).json({
            success: false,
            message: "File validation failed",
            errors: validationResult.errors,
          })
        }

        // Create ingest job
        const jobPayload = {
          type: "ingest",
          source: "file",
          file_path: req.file.path,
          original_name: req.file.originalname,
          file_size: req.file.size,
          tenant_id: req.body.tenant_id || "default",
          requested_by: req.user?.id,
          date_range: req.body.date_range ? JSON.parse(req.body.date_range) : null,
        }

        const job = await this.jobManager.createJob(jobPayload)

        res.json({
          success: true,
          message: "File uploaded successfully. Processing started.",
          job_id: job.job_id,
          file: {
            name: req.file.originalname,
            size: req.file.size,
            path: req.file.path,
          },
          validation: validationResult,
        })
      })
    } catch (error) {
      console.error("Upload error:", error)
      res.status(500).json({
        success: false,
        message: "Upload failed",
        error: error.message,
      })
    }
  }

  /**
   * Validate uploaded file
   * @param {string} filePath - Path to uploaded file
   * @returns {Promise<Object>} Validation result
   */
  async validateFile(filePath) {
    try {
      const fileExt = path.extname(filePath).toLowerCase()

      if (fileExt === ".csv") {
        return await this.validateCSV(filePath)
      } else if (fileExt === ".json") {
        return await this.validateJSON(filePath)
      }

      return {
        valid: false,
        errors: ["Unsupported file type"],
      }
    } catch (error) {
      return {
        valid: false,
        errors: [error.message],
      }
    }
  }

  /**
   * Validate CSV file structure
   * @param {string} filePath - Path to CSV file
   * @returns {Promise<Object>} Validation result
   */
  async validateCSV(filePath) {
    const csv = await import("csv-parser")
    const { createReadStream } = await import("fs")

    return new Promise((resolve) => {
      const errors = []
      const requiredColumns = ["transaction_id", "amount", "date", "merchant"]
      let headerChecked = false
      let rowCount = 0
      const sampleRows = []

      createReadStream(filePath)
        .pipe(csv.default())
        .on("headers", (headers) => {
          // Check required columns
          const missingColumns = requiredColumns.filter((col) => !headers.includes(col))
          if (missingColumns.length > 0) {
            errors.push(`Missing required columns: ${missingColumns.join(", ")}`)
          }
          headerChecked = true
        })
        .on("data", (row) => {
          rowCount++

          // Collect sample rows for preview
          if (sampleRows.length < 5) {
            sampleRows.push(row)
          }

          // Validate first few rows
          if (rowCount <= 10) {
            if (!row.transaction_id) {
              errors.push(`Row ${rowCount}: Missing transaction_id`)
            }
            if (!row.amount || isNaN(Number.parseFloat(row.amount))) {
              errors.push(`Row ${rowCount}: Invalid amount`)
            }
            if (!row.date || isNaN(Date.parse(row.date))) {
              errors.push(`Row ${rowCount}: Invalid date`)
            }
            if (!row.merchant) {
              errors.push(`Row ${rowCount}: Missing merchant`)
            }
          }
        })
        .on("end", () => {
          resolve({
            valid: errors.length === 0,
            errors,
            rowCount,
            sampleRows,
            columns: headerChecked ? Object.keys(sampleRows[0] || {}) : [],
          })
        })
        .on("error", (error) => {
          resolve({
            valid: false,
            errors: [`CSV parsing error: ${error.message}`],
          })
        })
    })
  }

  /**
   * Validate JSON file structure
   * @param {string} filePath - Path to JSON file
   * @returns {Promise<Object>} Validation result
   */
  async validateJSON(filePath) {
    try {
      const content = await fs.readFile(filePath, "utf8")
      const data = JSON.parse(content)

      if (!Array.isArray(data)) {
        return {
          valid: false,
          errors: ["JSON file must contain an array of transactions"],
        }
      }

      const errors = []
      const requiredFields = ["transaction_id", "amount", "date", "merchant"]

      // Validate first few records
      for (let i = 0; i < Math.min(data.length, 10); i++) {
        const record = data[i]

        for (const field of requiredFields) {
          if (!record[field]) {
            errors.push(`Record ${i + 1}: Missing ${field}`)
          }
        }

        if (record.amount && isNaN(Number.parseFloat(record.amount))) {
          errors.push(`Record ${i + 1}: Invalid amount`)
        }

        if (record.date && isNaN(Date.parse(record.date))) {
          errors.push(`Record ${i + 1}: Invalid date`)
        }
      }

      return {
        valid: errors.length === 0,
        errors,
        rowCount: data.length,
        sampleRows: data.slice(0, 5),
      }
    } catch (error) {
      return {
        valid: false,
        errors: [`JSON parsing error: ${error.message}`],
      }
    }
  }

  /**
   * Get upload history
   */
  getUploadHistory = async (req, res) => {
    try {
      const { page = 1, limit = 20 } = req.query

      // Get ingest jobs from job manager
      const jobs = await this.jobManager.getJobs({
        type: "ingest",
        page: Number.parseInt(page),
        limit: Number.parseInt(limit),
      })

      res.json({
        success: true,
        data: jobs,
      })
    } catch (error) {
      console.error("Get upload history error:", error)
      res.status(500).json({
        success: false,
        message: "Failed to get upload history",
        error: error.message,
      })
    }
  }

  /**
   * Trigger adhoc ingest job
   */
  triggerAdhocIngest = async (req, res) => {
    try {
      const { source, file_path, date_range, tenant_id } = req.body

      if (!source) {
        return res.status(400).json({
          success: false,
          message: "Source is required",
        })
      }

      if (source === "file" && !file_path) {
        return res.status(400).json({
          success: false,
          message: "File path is required for file source",
        })
      }

      if (source === "mock-api" && !date_range) {
        return res.status(400).json({
          success: false,
          message: "Date range is required for mock API source",
        })
      }

      const jobPayload = {
        type: "ingest",
        source,
        file_path,
        date_range,
        tenant_id: tenant_id || "default",
        requested_by: req.user?.id,
      }

      const job = await this.jobManager.createJob(jobPayload)

      res.json({
        success: true,
        message: "Adhoc ingest job created successfully",
        job_id: job.job_id,
      })
    } catch (error) {
      console.error("Trigger adhoc ingest error:", error)
      res.status(500).json({
        success: false,
        message: "Failed to trigger adhoc ingest",
        error: error.message,
      })
    }
  }
}
