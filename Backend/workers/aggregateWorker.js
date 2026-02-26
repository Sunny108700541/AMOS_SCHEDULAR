/**
 * Aggregate Worker - MongoDB Implementation
 * Processes transaction aggregations for monthly expense reports
 */

import { BaseWorker } from "./baseWorker.js"
import { connectDB } from "../config/database.js"
import Transaction from "../models/Transaction.js"
import EmployeeMonthlyExpense from "../models/EmployeeMonthlyExpense.js"
import Employee from "../models/Employee.js"

export class AggregateWorker extends BaseWorker {
  constructor(options = {}) {
    super("aggregate", options)
  }

  /**
   * Execute aggregate job
   * @param {Object} job - Aggregate job
   * @returns {Promise} Job result
   */
  async executeJob(job) {
    const { payload } = job
    const { month, options = {} } = payload

    console.log(`📊 Starting aggregation job: ${job.job_id}`)
    console.log(`📅 Month: ${month}, Recalculate: ${options.recalculate || false}`)

    try {
      const [year, monthNum] = month.split("-").map(Number)

      if (!year || !monthNum || monthNum < 1 || monthNum > 12) {
        throw new Error(`Invalid month format: ${month}. Expected YYYY-MM format`)
      }

      const existingCount = await EmployeeMonthlyExpense.countDocuments({ year, month: monthNum })

      if (existingCount > 0 && !options.recalculate) {
        console.log(`⏭️  Aggregation already exists for ${month}, skipping`)
        return { message: `Aggregation already exists for ${month}`, skipped: true }
      }

      const transactions = await this.getMonthlyTransactions(month)

      if (transactions.length === 0) {
        console.log(`📭 No transactions found for ${month}`)
        return { message: `No transactions found for ${month}`, processed: 0 }
      }

      console.log(`📊 Found ${transactions.length} transactions for aggregation`)

      const employeeGroups = this.groupTransactionsByEmployee(transactions)

      const results = await this.processAggregations(employeeGroups, year, monthNum, options.recalculate)

      console.log(`✅ Aggregation completed: ${results.processed} employees processed`)

      return { message: `Processed aggregations for ${results.processed} employees in ${month}`, results }
    } catch (error) {
      console.error(`❌ Aggregation job failed:`, error)
      throw error
    }
  }

  async getMonthlyTransactions(month) {
    const [year, monthNum] = month.split("-")
    const startDate = new Date(year, monthNum - 1, 1)
    const endDate = new Date(year, monthNum, 0, 23, 59, 59)

    return await Transaction.find({ date: { $gte: startDate, $lte: endDate }, status: "processed" })
      .populate("employee_id", "name employee_code department")
      .sort({ employee_id: 1, date: 1 })
  }

  groupTransactionsByEmployee(transactions) {
    const groups = new Map()

    for (const transaction of transactions) {
      const employeeId = transaction.employee_id?._id?.toString()
      if (!employeeId) {
        console.warn(`⚠️  Transaction ${transaction.transaction_id} has no employee assignment`)
        continue
      }

      if (!groups.has(employeeId)) {
        groups.set(employeeId, {
          employee_id: transaction.employee_id._id,
          employee_name: transaction.employee_id.name,
          employee_code: transaction.employee_id.employee_code,
          department: transaction.employee_id.department,
          transactions: [],
          total_amount: 0,
          num_transactions: 0,
          categories: new Map(),
        })
      }

      const group = groups.get(employeeId)
      group.transactions.push(transaction)
      group.total_amount += Number.parseFloat(transaction.amount.toString())
      group.num_transactions++

      const category = transaction.category || "Uncategorized"
      if (!group.categories.has(category)) group.categories.set(category, { amount: 0, count: 0 })

      const categoryData = group.categories.get(category)
      categoryData.amount += Number.parseFloat(transaction.amount.toString())
      categoryData.count++
    }

    return groups
  }

  async processAggregations(employeeGroups, year, month, recalculate) {
    const results = { processed: 0, successful: 0, failed: 0, errors: [] }

    for (const [employeeId, groupData] of employeeGroups) {
      results.processed++

      try {
        await EmployeeMonthlyExpense.findOneAndUpdate(
          { employee_id: groupData.employee_id, year, month },
          { total_amount: groupData.total_amount, num_transactions: groupData.num_transactions, updatedAt: new Date() },
          { upsert: true, new: true },
        )

        const transactionIds = groupData.transactions.map((t) => t._id)
        await Transaction.updateMany({ _id: { $in: transactionIds } }, { status: "processed" })

        results.successful++
        console.log(
          `✅ Processed aggregation for ${groupData.employee_name}: ${groupData.num_transactions} transactions, $${groupData.total_amount.toFixed(2)}`
        )
      } catch (error) {
        results.failed++
        results.errors.push({ employee_id: employeeId, employee_name: groupData.employee_name, error: error.message })
        console.error(`❌ Failed to process aggregation for employee ${employeeId}:`, error.message)
      }
    }

    return results
  }

  async getAggregationStats(month) {
    const [year, monthNum] = month.split("-").map(Number)

    const stats = await EmployeeMonthlyExpense.aggregate([
      { $match: { year, month: monthNum } },
      { $group: { _id: null, total_employees: { $sum: 1 }, total_expenses: { $sum: { $toDouble: "$total_amount" } }, avg_expenses: { $avg: { $toDouble: "$total_amount" } }, total_transactions: { $sum: "$num_transactions" } } },
    ])

    const result = stats[0] || { total_employees: 0, total_expenses: 0, avg_expenses: 0, total_transactions: 0 }
    return { month, ...result }
  }

  async validateAggregation(month) {
    const [year, monthNum] = month.split("-").map(Number)

    const aggregatedStats = await EmployeeMonthlyExpense.aggregate([
      { $match: { year, month: monthNum } },
      { $group: { _id: null, aggregated_total: { $sum: { $toDouble: "$total_amount" } }, aggregated_count: { $sum: "$num_transactions" } } },
    ])

    const startDate = new Date(year, monthNum - 1, 1)
    const endDate = new Date(year, monthNum, 0, 23, 59, 59)

    const rawStats = await Transaction.aggregate([
      { $match: { date: { $gte: startDate, $lte: endDate }, status: "processed" } },
      { $group: { _id: null, raw_total: { $sum: { $toDouble: "$amount" } }, raw_count: { $sum: 1 } } },
    ])

    const aggregated = aggregatedStats[0] || { aggregated_total: 0, aggregated_count: 0 }
    const raw = rawStats[0] || { raw_total: 0, raw_count: 0 }

    const isValid = Math.abs(aggregated.aggregated_total - raw.raw_total) < 0.01 && aggregated.aggregated_count === raw.raw_count

    return {
      month,
      isValid,
      aggregated: { total: aggregated.aggregated_total, count: aggregated.aggregated_count },
      raw: { total: raw.raw_total, count: raw.raw_count },
      differences: { total: Math.abs(aggregated.aggregated_total - raw.raw_total), count: Math.abs(aggregated.aggregated_count - raw.raw_count) },
    }
  }
}
