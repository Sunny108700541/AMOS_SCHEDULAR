/**
 * Dashboard Routes
 * Provides aggregated data and statistics for the dashboard
 */

import express from "express"
import { createConnection, dbGet, dbAll } from "../config/database.js"
import { asyncHandler } from "../middleware/errorHandler.js"

const router = express.Router()

// Get dashboard statistics
router.get(
  "/stats",
  asyncHandler(async (req, res) => {
    const { month } = req.query
    const db = createConnection()

    try {
      // Get current month if not provided
      const currentMonth = month || new Date().toISOString().slice(0, 7) // YYYY-MM format

      // Get transaction statistics
      const transactionStats = await dbGet(
        db,
        `
      SELECT 
        COUNT(*) as total_transactions,
        SUM(amount) as total_amount,
        AVG(amount) as avg_amount,
        COUNT(DISTINCT employee_id) as unique_employees
      FROM transactions 
      WHERE strftime('%Y-%m', date) = ?
    `,
        [currentMonth],
      )

      // Get employee count
      const employeeCount = await dbGet(db, "SELECT COUNT(*) as total FROM employees")

      // Get card count
      const cardCount = await dbGet(db, "SELECT COUNT(*) as total FROM cards")

      // Get job statistics
      const jobStats = await dbGet(
        db,
        `
      SELECT 
        COUNT(*) as total_jobs,
        COUNT(CASE WHEN status = 'success' THEN 1 END) as successful_jobs,
        COUNT(CASE WHEN status = 'failed' THEN 1 END) as failed_jobs,
        COUNT(CASE WHEN status = 'running' THEN 1 END) as running_jobs
      FROM jobs 
      WHERE DATE(created_at) >= DATE('now', '-30 days')
    `,
      )

      // Get top spending departments
      const topDepartments = await dbAll(
        db,
        `
      SELECT 
        e.department,
        COUNT(t.id) as transaction_count,
        SUM(t.amount) as total_amount
      FROM transactions t
      JOIN employees e ON t.employee_id = e.id
      WHERE strftime('%Y-%m', t.date) = ?
      GROUP BY e.department
      ORDER BY total_amount DESC
      LIMIT 5
    `,
        [currentMonth],
      )

      // Get recent transactions
      const recentTransactions = await dbAll(
        db,
        `
      SELECT 
        t.id,
        t.transaction_id,
        t.date,
        t.merchant,
        t.amount,
        t.category,
        e.name as employee_name,
        e.department
      FROM transactions t
      LEFT JOIN employees e ON t.employee_id = e.id
      ORDER BY t.created_at DESC
      LIMIT 10
    `,
      )

      // Get monthly trend (last 6 months)
      const monthlyTrend = await dbAll(
        db,
        `
      SELECT 
        strftime('%Y-%m', date) as month,
        COUNT(*) as transaction_count,
        SUM(amount) as total_amount
      FROM transactions
      WHERE date >= DATE('now', '-6 months')
      GROUP BY strftime('%Y-%m', date)
      ORDER BY month DESC
    `,
      )

      res.json({
        stats: {
          transactions: {
            total: transactionStats.total_transactions || 0,
            totalAmount: transactionStats.total_amount || 0,
            averageAmount: transactionStats.avg_amount || 0,
            uniqueEmployees: transactionStats.unique_employees || 0,
          },
          employees: {
            total: employeeCount.total || 0,
          },
          cards: {
            total: cardCount.total || 0,
          },
          jobs: {
            total: jobStats.total_jobs || 0,
            successful: jobStats.successful_jobs || 0,
            failed: jobStats.failed_jobs || 0,
            running: jobStats.running_jobs || 0,
          },
        },
        topDepartments,
        recentTransactions,
        monthlyTrend,
        month: currentMonth,
        timestamp: new Date().toISOString(),
      })
    } finally {
      db.close()
    }
  }),
)

// Get employee expense summary
router.get(
  "/employee-expenses",
  asyncHandler(async (req, res) => {
    const { month, department } = req.query
    const db = createConnection()

    try {
      // Get current month if not provided
      const currentMonth = month || new Date().toISOString().slice(0, 7)

      let sql = `
      SELECT 
        e.id,
        e.name,
        e.employee_code,
        e.department,
        COUNT(t.id) as transaction_count,
        SUM(t.amount) as total_amount,
        AVG(t.amount) as avg_amount,
        MAX(t.date) as last_transaction_date
      FROM employees e
      LEFT JOIN transactions t ON e.id = t.employee_id 
        AND strftime('%Y-%m', t.date) = ?
    `

      const params = [currentMonth]

      if (department) {
        sql += " WHERE e.department = ?"
        params.push(department)
      }

      sql += `
      GROUP BY e.id, e.name, e.employee_code, e.department
      ORDER BY total_amount DESC NULLS LAST
    `

      const employeeExpenses = await dbAll(db, sql, params)

      res.json({
        employeeExpenses,
        month: currentMonth,
        department: department || "all",
        timestamp: new Date().toISOString(),
      })
    } finally {
      db.close()
    }
  }),
)

export default router
