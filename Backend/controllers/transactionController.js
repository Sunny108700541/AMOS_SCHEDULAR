/**
 * Transaction Controller
 * Handles transaction-related operations
 */
import { createConnection } from "../config/database.js"

export class TransactionController {
  /**
   * Get transactions with filtering and pagination
   */
  getTransactions = async (req, res) => {
    try {
      const {
        page = 1,
        limit = 20,
        employee_id,
        department,
        category,
        status,
        date_from,
        date_to,
        min_amount,
        max_amount,
        merchant,
        sort_by = "date",
        sort_order = "desc",
      } = req.query

      const db = createConnection()

      try {
        let query = `
          SELECT 
            t.*,
            e.name as employee_name,
            e.employee_code,
            e.department,
            e.email as employee_email,
            c.card_last4
          FROM transactions t
          LEFT JOIN employees e ON t.employee_id = e.id
          LEFT JOIN cards c ON t.card_id = c.id
          WHERE 1=1
        `

        const params = []

        // Add filters
        if (employee_id) {
          query += ` AND t.employee_id = ?`
          params.push(employee_id)
        }

        if (department) {
          query += ` AND e.department = ?`
          params.push(department)
        }

        if (category) {
          query += ` AND t.category = ?`
          params.push(category)
        }

        if (status) {
          query += ` AND t.status = ?`
          params.push(status)
        }

        if (date_from) {
          query += ` AND t.date >= ?`
          params.push(date_from)
        }

        if (date_to) {
          query += ` AND t.date <= ?`
          params.push(date_to)
        }

        if (min_amount) {
          query += ` AND t.amount >= ?`
          params.push(Number.parseFloat(min_amount))
        }

        if (max_amount) {
          query += ` AND t.amount <= ?`
          params.push(Number.parseFloat(max_amount))
        }

        if (merchant) {
          query += ` AND t.merchant LIKE ?`
          params.push(`%${merchant}%`)
        }

        // Add sorting
        const validSortColumns = ["date", "amount", "merchant", "category", "employee_name", "created_at"]
        const sortColumn = validSortColumns.includes(sort_by) ? sort_by : "date"
        const sortDirection = sort_order.toLowerCase() === "asc" ? "ASC" : "DESC"

        query += ` ORDER BY ${sortColumn} ${sortDirection}`

        // Add pagination
        const offset = (Number.parseInt(page) - 1) * Number.parseInt(limit)
        query += ` LIMIT ? OFFSET ?`
        params.push(Number.parseInt(limit), offset)

        const stmt = db.prepare(query)
        const transactions = stmt.all(...params)

        // Get total count for pagination
        let countQuery = `
          SELECT COUNT(*) as total
          FROM transactions t
          LEFT JOIN employees e ON t.employee_id = e.id
          WHERE 1=1
        `
        const countParams = []

        // Apply same filters for count
        if (employee_id) {
          countQuery += ` AND t.employee_id = ?`
          countParams.push(employee_id)
        }

        if (department) {
          countQuery += ` AND e.department = ?`
          countParams.push(department)
        }

        if (category) {
          countQuery += ` AND t.category = ?`
          countParams.push(category)
        }

        if (status) {
          countQuery += ` AND t.status = ?`
          countParams.push(status)
        }

        if (date_from) {
          countQuery += ` AND t.date >= ?`
          countParams.push(date_from)
        }

        if (date_to) {
          countQuery += ` AND t.date <= ?`
          countParams.push(date_to)
        }

        if (min_amount) {
          countQuery += ` AND t.amount >= ?`
          countParams.push(Number.parseFloat(min_amount))
        }

        if (max_amount) {
          countQuery += ` AND t.amount <= ?`
          countParams.push(Number.parseFloat(max_amount))
        }

        if (merchant) {
          countQuery += ` AND t.merchant LIKE ?`
          countParams.push(`%${merchant}%`)
        }

        const countStmt = db.prepare(countQuery)
        const { total } = countStmt.get(...countParams)

        res.json({
          success: true,
          data: transactions,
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
      console.error("Get transactions error:", error)
      res.status(500).json({
        success: false,
        message: "Failed to get transactions",
        error: error.message,
      })
    }
  }

  /**
   * Get transaction by ID
   */
  getTransactionById = async (req, res) => {
    try {
      const { id } = req.params
      const db = createConnection()

      try {
        const stmt = db.prepare(`
          SELECT 
            t.*,
            e.name as employee_name,
            e.employee_code,
            e.department,
            e.email as employee_email,
            c.card_last4
          FROM transactions t
          LEFT JOIN employees e ON t.employee_id = e.id
          LEFT JOIN cards c ON t.card_id = c.id
          WHERE t.id = ?
        `)

        const transaction = stmt.get(id)

        if (!transaction) {
          return res.status(404).json({
            success: false,
            message: "Transaction not found",
          })
        }

        res.json({
          success: true,
          data: transaction,
        })
      } finally {
        db.close()
      }
    } catch (error) {
      console.error("Get transaction by ID error:", error)
      res.status(500).json({
        success: false,
        message: "Failed to get transaction",
        error: error.message,
      })
    }
  }

  /**
   * Update transaction
   */
  updateTransaction = async (req, res) => {
    try {
      const { id } = req.params
      const { category, merchant, amount, status, notes } = req.body

      const db = createConnection()

      try {
        // Check if transaction exists
        const checkStmt = db.prepare("SELECT id FROM transactions WHERE id = ?")
        const existingTransaction = checkStmt.get(id)

        if (!existingTransaction) {
          return res.status(404).json({
            success: false,
            message: "Transaction not found",
          })
        }

        // Build update query
        const updates = []
        const params = []

        if (category !== undefined) {
          updates.push("category = ?")
          params.push(category)
        }

        if (merchant !== undefined) {
          updates.push("merchant = ?")
          params.push(merchant)
        }

        if (amount !== undefined) {
          updates.push("amount = ?")
          params.push(Number.parseFloat(amount))
        }

        if (status !== undefined) {
          updates.push("status = ?")
          params.push(status)
        }

        if (notes !== undefined) {
          updates.push("notes = ?")
          params.push(notes)
        }

        if (updates.length === 0) {
          return res.status(400).json({
            success: false,
            message: "No valid fields to update",
          })
        }

        updates.push("updated_at = datetime('now')")
        params.push(id)

        const updateQuery = `UPDATE transactions SET ${updates.join(", ")} WHERE id = ?`
        const updateStmt = db.prepare(updateQuery)
        updateStmt.run(...params)

        res.json({
          success: true,
          message: "Transaction updated successfully",
        })
      } finally {
        db.close()
      }
    } catch (error) {
      console.error("Update transaction error:", error)
      res.status(500).json({
        success: false,
        message: "Failed to update transaction",
        error: error.message,
      })
    }
  }

  /**
   * Reassign transaction to different employee
   */
  reassignTransaction = async (req, res) => {
    try {
      const { id } = req.params
      const { employee_id } = req.body

      if (!employee_id) {
        return res.status(400).json({
          success: false,
          message: "Employee ID is required",
        })
      }

      const db = createConnection()

      try {
        // Check if transaction exists
        const checkTransactionStmt = db.prepare("SELECT id FROM transactions WHERE id = ?")
        const existingTransaction = checkTransactionStmt.get(id)

        if (!existingTransaction) {
          return res.status(404).json({
            success: false,
            message: "Transaction not found",
          })
        }

        // Check if employee exists
        const checkEmployeeStmt = db.prepare("SELECT id FROM employees WHERE id = ?")
        const existingEmployee = checkEmployeeStmt.get(employee_id)

        if (!existingEmployee) {
          return res.status(404).json({
            success: false,
            message: "Employee not found",
          })
        }

        // Update transaction
        const updateStmt = db.prepare(`
          UPDATE transactions 
          SET employee_id = ?, updated_at = datetime('now')
          WHERE id = ?
        `)
        updateStmt.run(employee_id, id)

        res.json({
          success: true,
          message: "Transaction reassigned successfully",
        })
      } finally {
        db.close()
      }
    } catch (error) {
      console.error("Reassign transaction error:", error)
      res.status(500).json({
        success: false,
        message: "Failed to reassign transaction",
        error: error.message,
      })
    }
  }

  /**
   * Delete transaction
   */
  deleteTransaction = async (req, res) => {
    try {
      const { id } = req.params
      const db = createConnection()

      try {
        // Check if transaction exists
        const checkStmt = db.prepare("SELECT id FROM transactions WHERE id = ?")
        const existingTransaction = checkStmt.get(id)

        if (!existingTransaction) {
          return res.status(404).json({
            success: false,
            message: "Transaction not found",
          })
        }

        // Delete transaction
        const deleteStmt = db.prepare("DELETE FROM transactions WHERE id = ?")
        deleteStmt.run(id)

        res.json({
          success: true,
          message: "Transaction deleted successfully",
        })
      } finally {
        db.close()
      }
    } catch (error) {
      console.error("Delete transaction error:", error)
      res.status(500).json({
        success: false,
        message: "Failed to delete transaction",
        error: error.message,
      })
    }
  }

  /**
   * Get transactions for specific employee
   */
  getTransactionsByEmployee = async (req, res) => {
    try {
      const { employeeId } = req.params
      const { page = 1, limit = 20, date_from, date_to } = req.query

      const db = createConnection()

      try {
        let query = `
          SELECT 
            t.*,
            e.name as employee_name,
            e.employee_code,
            e.department,
            c.card_last4
          FROM transactions t
          LEFT JOIN employees e ON t.employee_id = e.id
          LEFT JOIN cards c ON t.card_id = c.id
          WHERE t.employee_id = ?
        `

        const params = [employeeId]

        if (date_from) {
          query += ` AND t.date >= ?`
          params.push(date_from)
        }

        if (date_to) {
          query += ` AND t.date <= ?`
          params.push(date_to)
        }

        query += ` ORDER BY t.date DESC LIMIT ? OFFSET ?`
        params.push(Number.parseInt(limit), (Number.parseInt(page) - 1) * Number.parseInt(limit))

        const stmt = db.prepare(query)
        const transactions = stmt.all(...params)

        // Get total count
        let countQuery = `SELECT COUNT(*) as total FROM transactions WHERE employee_id = ?`
        const countParams = [employeeId]

        if (date_from) {
          countQuery += ` AND date >= ?`
          countParams.push(date_from)
        }

        if (date_to) {
          countQuery += ` AND date <= ?`
          countParams.push(date_to)
        }

        const countStmt = db.prepare(countQuery)
        const { total } = countStmt.get(...countParams)

        res.json({
          success: true,
          data: transactions,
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
      console.error("Get transactions by employee error:", error)
      res.status(500).json({
        success: false,
        message: "Failed to get employee transactions",
        error: error.message,
      })
    }
  }

  /**
   * Manually categorize transaction
   */
  categorizeTransaction = async (req, res) => {
    try {
      const { id } = req.params
      const { category } = req.body

      if (!category) {
        return res.status(400).json({
          success: false,
          message: "Category is required",
        })
      }

      const db = createConnection()

      try {
        // Check if transaction exists
        const checkStmt = db.prepare("SELECT id FROM transactions WHERE id = ?")
        const existingTransaction = checkStmt.get(id)

        if (!existingTransaction) {
          return res.status(404).json({
            success: false,
            message: "Transaction not found",
          })
        }

        // Update category
        const updateStmt = db.prepare(`
          UPDATE transactions 
          SET category = ?, updated_at = datetime('now')
          WHERE id = ?
        `)
        updateStmt.run(category, id)

        res.json({
          success: true,
          message: "Transaction categorized successfully",
        })
      } finally {
        db.close()
      }
    } catch (error) {
      console.error("Categorize transaction error:", error)
      res.status(500).json({
        success: false,
        message: "Failed to categorize transaction",
        error: error.message,
      })
    }
  }
}
