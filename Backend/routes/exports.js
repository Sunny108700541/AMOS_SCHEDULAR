/**
 * Export Routes
 * Handles data export endpoints
 */
import express from "express"
import { ExportController } from "../controllers/exportController.js"
import { authenticateToken, requireRole } from "../middleware/auth.js"

const router = express.Router()
const exportController = new ExportController()

// Apply authentication to all routes
router.use(authenticateToken)

/**
 * @route POST /api/exports
 * @desc Request data export
 * @access Private (finance, admin, viewer)
 */
router.post("/", requireRole(["finance", "admin", "viewer"]), exportController.requestExport)

/**
 * @route GET /api/exports
 * @desc Get export history
 * @access Private (finance, admin, viewer)
 */
router.get("/", requireRole(["finance", "admin", "viewer"]), exportController.getExports)

/**
 * @route GET /api/exports/:id
 * @desc Get export details
 * @access Private (finance, admin, viewer)
 */
router.get("/:id", requireRole(["finance", "admin", "viewer"]), exportController.getExportById)

/**
 * @route GET /api/exports/:id/download
 * @desc Download export file
 * @access Private (finance, admin, viewer)
 */
router.get("/:id/download", requireRole(["finance", "admin", "viewer"]), exportController.downloadExport)

/**
 * @route DELETE /api/exports/:id
 * @desc Delete export
 * @access Private (admin)
 */
router.delete("/:id", requireRole(["admin"]), exportController.deleteExport)

export default router
