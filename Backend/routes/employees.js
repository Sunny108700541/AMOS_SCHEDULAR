/**
 * Employee Routes - ES Module Implementation
 * Defines routes for employee CRUD operations
 */

import express from "express"
import {
  getAllEmployees,
  getEmployeeById,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  getEmployeeStats,
} from "../controllers/employeeController.js"
import { requireRole } from "../middleware/auth.js"

const router = express.Router()

// Get all employees (accessible to all authenticated users)
router.get("/", getAllEmployees)

// Get employee statistics (admin/finance only)
router.get("/stats", requireRole(["Finance", "HR"]), getEmployeeStats)

// Get employee by ID
router.get("/:id", getEmployeeById)

// Create new employee (admin/HR only)
router.post("/", requireRole(["HR", "Finance"]), createEmployee)

// Update employee (admin/HR only)
router.put("/:id", requireRole(["HR", "Finance"]), updateEmployee)

// Delete employee (admin/HR only)
router.delete("/:id", requireRole(["HR", "Finance"]), deleteEmployee)

export default router
