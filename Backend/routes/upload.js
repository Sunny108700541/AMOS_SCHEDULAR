/**
 * Upload Routes
 * Handles file upload endpoints
 */
import express from "express"
import { UploadController } from "../controllers/uploadController.js"
import { authenticateToken, requireRole } from "../middleware/auth.js"

const router = express.Router()
const uploadController = new UploadController()

// Apply authentication to all routes
router.use(authenticateToken)

/**
 * @route POST /api/upload
 * @desc Upload CSV/JSON file for processing
 * @access Private (finance, admin)
 */
router.post("/", requireRole(["finance", "admin"]), uploadController.uploadFile)

/**
 * @route GET /api/upload/history
 * @desc Get upload history
 * @access Private (finance, admin)
 */
router.get("/history", requireRole(["finance", "admin"]), uploadController.getUploadHistory)

/**
 * @route POST /api/upload/adhoc
 * @desc Trigger adhoc ingest job
 * @access Private (admin)
 */
router.post("/adhoc", requireRole(["admin"]), uploadController.triggerAdhocIngest)

export default router
