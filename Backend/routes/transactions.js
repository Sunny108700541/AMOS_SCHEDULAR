/**
 * Transaction Routes
 * Handles transaction-related endpoints
 */
import express from "express"
import { TransactionController } from "../controllers/transactionController.js"
import { authenticateToken, requireRole } from "../middleware/auth.js"

const router = express.Router()
const transactionController = new TransactionController()

// Apply authentication to all routes
router.use(authenticateToken)

/**
 * @route GET /api/transactions
 * @desc Get transactions with filtering and pagination
 * @access Private (finance, admin, viewer)
 */
router.get("/", requireRole(["finance", "admin", "viewer"]), transactionController.getTransactions)

/**
 * @route GET /api/transactions/:id
 * @desc Get transaction by ID
 * @access Private (finance, admin, viewer)
 */
router.get("/:id", requireRole(["finance", "admin", "viewer"]), transactionController.getTransactionById)

/**
 * @route PUT /api/transactions/:id
 * @desc Update transaction
 * @access Private (finance, admin)
 */
router.put("/:id", requireRole(["finance", "admin"]), transactionController.updateTransaction)

/**
 * @route PUT /api/transactions/:id/reassign
 * @desc Reassign transaction to different employee
 * @access Private (finance, admin)
 */
router.put("/:id/reassign", requireRole(["finance", "admin"]), transactionController.reassignTransaction)

/**
 * @route DELETE /api/transactions/:id
 * @desc Delete transaction
 * @access Private (admin)
 */
router.delete("/:id", requireRole(["admin"]), transactionController.deleteTransaction)

/**
 * @route GET /api/transactions/employee/:employeeId
 * @desc Get transactions for specific employee
 * @access Private (finance, admin, viewer)
 */
router.get(
  "/employee/:employeeId",
  requireRole(["finance", "admin", "viewer"]),
  transactionController.getTransactionsByEmployee,
)

/**
 * @route POST /api/transactions/:id/categorize
 * @desc Manually categorize transaction
 * @access Private (finance, admin)
 */
router.post("/:id/categorize", requireRole(["finance", "admin"]), transactionController.categorizeTransaction)

export default router
