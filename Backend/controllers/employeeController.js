/**
 * Employee Controller - MongoDB Implementation
 * Handles CRUD operations for employees
 */

import Employee from "../models/Employee.js"
import { asyncHandler, ValidationError, NotFoundError, ConflictError } from "../middleware/errorHandler.js"

/**
 * Get all employees with optional filters
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
export const getAllEmployees = asyncHandler(async (req, res) => {
  const { department, search, page = 1, limit = 50 } = req.query

  const filters = {}
  if (department) filters.department = department
  if (search) {
    filters.$or = [
      { name: { $regex: search, $options: "i" } },
      { employee_code: { $regex: search, $options: "i" } },
      { email: { $regex: search, $options: "i" } },
    ]
  }

  const skip = (page - 1) * limit
  const employees = await Employee.find(filters)
    .sort({ name: 1 })
    .skip(skip)
    .limit(Number.parseInt(limit))

  const total = await Employee.countDocuments(filters)

  res.json({
    employees,
    pagination: {
      page: Number.parseInt(page),
      limit: Number.parseInt(limit),
      total,
      pages: Math.ceil(total / limit),
    },
  })
})

/**
 * Get employee by ID
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
export const getEmployeeById = asyncHandler(async (req, res) => {
  const { id } = req.params

  const employee = await Employee.findById(id)

  if (!employee) {
    throw new NotFoundError("Employee not found")
  }

  res.json({ employee })
})

/**
 * Create new employee
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
export const createEmployee = asyncHandler(async (req, res) => {
  const { employee_code, name, department, email } = req.body

  // Validate required fields
  if (!employee_code || !name || !department || !email) {
    throw new ValidationError("Employee code, name, department, and email are required")
  }

  // Validate email format
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!emailRegex.test(email)) {
    throw new ValidationError("Invalid email format")
  }

  const existingByCode = await Employee.findByCode(employee_code)
  if (existingByCode) {
    throw new ConflictError("Employee code already exists")
  }

  const existingByEmail = await Employee.findByEmail(email)
  if (existingByEmail) {
    throw new ConflictError("Email already exists")
  }

  const employee = await Employee.create({
    employee_code,
    name,
    department,
    email,
  })

  res.status(201).json({
    message: "Employee created successfully",
    employee,
  })
})

/**
 * Update employee
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
export const updateEmployee = asyncHandler(async (req, res) => {
  const { id } = req.params
  const { employee_code, name, department, email } = req.body

  const existingEmployee = await Employee.findById(id)
  if (!existingEmployee) {
    throw new NotFoundError("Employee not found")
  }

  // Validate email format if provided
  if (email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email)) {
      throw new ValidationError("Invalid email format")
    }

    // Check if email is already used by another employee
    const existingByEmail = await Employee.findByEmail(email)
    if (existingByEmail && existingByEmail._id.toString() !== id) {
      throw new ConflictError("Email already exists")
    }
  }

  // Check if employee code is already used by another employee
  if (employee_code) {
    const existingByCode = await Employee.findByCode(employee_code)
    if (existingByCode && existingByCode._id.toString() !== id) {
      throw new ConflictError("Employee code already exists")
    }
  }

  // Build update data
  const updateData = {}
  if (employee_code) updateData.employee_code = employee_code
  if (name) updateData.name = name
  if (department) updateData.department = department
  if (email) updateData.email = email

  const updatedEmployee = await Employee.findByIdAndUpdate(id, updateData, {
    new: true,
    runValidators: true,
  })

  res.json({
    message: "Employee updated successfully",
    employee: updatedEmployee,
  })
})

/**
 * Delete employee
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
export const deleteEmployee = asyncHandler(async (req, res) => {
  const { id } = req.params

  const deletedEmployee = await Employee.findByIdAndDelete(id)

  if (!deletedEmployee) {
    throw new NotFoundError("Employee not found")
  }

  res.json({
    message: "Employee deleted successfully",
    deletedEmployee,
  })
})

/**
 * Get employee statistics
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
export const getEmployeeStats = asyncHandler(async (req, res) => {
  const stats = await Employee.getStats()

  res.json({
    stats,
    timestamp: new Date().toISOString(),
  })
})
