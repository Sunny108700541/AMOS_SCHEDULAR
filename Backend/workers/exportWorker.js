/**
 * Export Worker - MongoDB Implementation
 * Generates CSV/Excel reports from transaction data
 */

import { BaseWorker } from "./baseWorker.js"
import { connectDB } from "../config/database.js"
import Transaction from "../models/Transaction.js"
import EmployeeMonthlyExpense from "../models/EmployeeMonthlyExpense.js"
import Export from "../models/Export.js"
import fs from "fs/promises"
import path from "path"
import { createObjectCsvStringifier } from "csv-writer"

export class ExportWorker extends BaseWorker {
  constructor(options = {}) {
    super("export", options)
    this.exportDir = path.join(process.cwd(), "exports")
    this.ensureExportDir()
  }

  async ensureExportDir() {
    try {
      await fs.access(this.exportDir)
    } catch {
      await fs.mkdir(this.exportDir, { recursive: true })
    }
  }

  async executeJob(job) {
    const { payload } = job
    const { format, filters, month, type } = payload

    console.log(`📤 Starting export job: ${job.job_id}`)
    console.log(`📊 Type: ${type}, Format: ${format}, Month: ${month}`)

    if (format === "csv") {
      return await this.generateCSVExport(payload, job)
    } else {
      throw new Error(`Unsupported export format: ${format}`)
    }
  }

  async generateCSVExport(payload, job) {
    const { filters = {}, month, type = "transactions" } = payload

    try {
      let data = []
      let filename = ""
      let headers = []

      if (type === "transactions") {
        const result = await this.exportTransactions(filters, month)
        data = result.data
        headers = result.headers
        filename = `transactions_${month || "all"}_${Date.now()}.csv`
      } else if (type === "employee-expenses") {
        const result = await this.exportEmployeeExpenses(filters, month)
        data = result.data
        headers = result.headers
        filename = `employee_expenses_${month || "all"}_${Date.now()}.csv`
      } else if (type === "monthly-summary") {
        const result = await this.exportMonthlySummary(filters, month)
        data = result.data
        headers = result.headers
        filename = `monthly_summary_${month || "all"}_${Date.now()}.csv`
      } else {
        throw new Error(`Unsupported export type: ${type}`)
      }

      const filePath = path.join(this.exportDir, filename)
      await this.writeCSVFile(filePath, headers, data)

      await this.createExportRecord({
        job_id: job.job_id,
        file_path: filePath,
        file_url: `/exports/${filename}`,
        created_by: payload.requested_by,
      })

      console.log(`✅ Export completed: ${data.length} records exported to ${filename}`)

      return {
        message: `Export completed successfully. ${data.length} records exported.`,
        file_path: filePath,
        file_url: `/exports/${filename}`,
        record_count: data.length,
      }
    } catch (error) {
      console.error(`❌ Export job failed:`, error)
      throw error
    }
  }

  async exportTransactions(filters, month) {
    const query = {}

    if (month) {
      const [year, monthNum] = month.split("-")
      const startDate = new Date(year, monthNum - 1, 1)
      const endDate = new Date(year, monthNum, 0, 23, 59, 59)
      query.date = { $gte: startDate, $lte: endDate }
    }

    if (filters.employee_id) query.employee_id = filters.employee_id
    if (filters.category) query.category = filters.category
    if (filters.status) query.status = filters.status

    if (filters.min_amount || filters.max_amount) {
      query.amount = {}
      if (filters.min_amount) query.amount.$gte = Number.parseFloat(filters.min_amount)
      if (filters.max_amount) query.amount.$lte = Number.parseFloat(filters.max_amount)
    }

    let transactionQuery = Transaction.find(query)
      .populate("employee_id", "name employee_code department email")
      .populate("card_id", "card_last4")
      .sort({ date: -1, createdAt: -1 })

    if (filters.department) {
      transactionQuery = transactionQuery.where("employee_id.department").equals(filters.department)
    }

    const transactions = await transactionQuery

    const data = transactions.map((t) => ({
      transaction_id: t.transaction_id,
      date: t.date.toISOString().split("T")[0],
      merchant: t.merchant,
      category: t.category,
      amount: Number.parseFloat(t.amount.toString()),
      currency: t.currency,
      status: t.status,
      employee_name: t.employee_id?.name || "",
      employee_code: t.employee_id?.employee_code || "",
      department: t.employee_id?.department || "",
      employee_email: t.employee_id?.email || "",
      card_last4: t.card_id?.card_last4 || "",
      created_at: t.createdAt.toISOString(),
    }))

    const headers = [
      { id: "transaction_id", title: "Transaction ID" },
      { id: "date", title: "Date" },
      { id: "merchant", title: "Merchant" },
      { id: "category", title: "Category" },
      { id: "amount", title: "Amount" },
      { id: "currency", title: "Currency" },
      { id: "status", title: "Status" },
      { id: "employee_name", title: "Employee Name" },
      { id: "employee_code", title: "Employee Code" },
      { id: "department", title: "Department" },
      { id: "employee_email", title: "Employee Email" },
      { id: "card_last4", title: "Card Last 4" },
      { id: "created_at", title: "Created At" },
    ]

    return { data, headers }
  }

  async exportEmployeeExpenses(filters, month) {
    const query = {}

    if (month) {
      const [year, monthNum] = month.split("-")
      query.year = Number.parseInt(year)
      query.month = Number.parseInt(monthNum)
    }

    let expenseQuery = EmployeeMonthlyExpense.find(query)
      .populate("employee_id", "name employee_code department email")
      .sort({ year: -1, month: -1, "employee_id.name": 1 })

    if (filters.department) {
      expenseQuery = expenseQuery.where("employee_id.department").equals(filters.department)
    }

    const expenses = await expenseQuery

    const data = expenses.map((e) => ({
      employee_name: e.employee_id?.name || "",
      employee_code: e.employee_id?.employee_code || "",
      department: e.employee_id?.department || "",
      employee_email: e.employee_id?.email || "",
      year: e.year,
      month: e.month,
      total_amount: Number.parseFloat(e.total_amount.toString()),
      num_transactions: e.num_transactions,
      updated_at: e.updatedAt.toISOString(),
    }))

    const headers = [
      { id: "employee_name", title: "Employee Name" },
      { id: "employee_code", title: "Employee Code" },
      { id: "department", title: "Department" },
      { id: "employee_email", title: "Employee Email" },
      { id: "year", title: "Year" },
      { id: "month", title: "Month" },
      { id: "total_amount", title: "Total Amount" },
      { id: "num_transactions", title: "Number of Transactions" },
      { id: "updated_at", title: "Last Updated" },
    ]

    return { data, headers }
  }

  async exportMonthlySummary(filters, month) {
    const matchStage = { status: "processed" }

    if (month) {
      const [year, monthNum] = month.split("-")
      const startDate = new Date(year, monthNum - 1, 1)
      const endDate = new Date(year, monthNum, 0, 23, 59, 59)
      matchStage.date = { $gte: startDate, $lte: endDate }
    }

    const pipeline = [
      { $match: matchStage },
      {
        $lookup: {
          from: "employees",
          localField: "employee_id",
          foreignField: "_id",
          as: "employee",
        },
      },
      { $unwind: { path: "$employee", preserveNullAndEmptyArrays: true } },
    ]

    if (filters.department) {
      pipeline.push({ $match: { "employee.department": filters.department } })
    }

    pipeline.push(
      {
        $group: {
          _id: {
            month: { $dateToString: { format: "%Y-%m", date: "$date" } },
            category: "$category",
            department: "$employee.department",
          },
          transaction_count: { $sum: 1 },
          total_amount: { $sum: { $toDouble: "$amount" } },
          avg_amount: { $avg: { $toDouble: "$amount" } },
          min_amount: { $min: { $toDouble: "$amount" } },
          max_amount: { $max: { $toDouble: "$amount" } },
        },
      },
      {
        $project: {
          _id: 0,
          month: "$_id.month",
          category: "$_id.category",
          department: "$_id.department",
          transaction_count: 1,
          total_amount: { $round: ["$total_amount", 2] },
          avg_amount: { $round: ["$avg_amount", 2] },
          min_amount: { $round: ["$min_amount", 2] },
          max_amount: { $round: ["$max_amount", 2] },
        },
      },
      { $sort: { month: -1, total_amount: -1 } }
    )

    const data = await Transaction.aggregate(pipeline)

    const headers = [
      { id: "month", title: "Month" },
      { id: "category", title: "Category" },
      { id: "department", title: "Department" },
      { id: "transaction_count", title: "Transaction Count" },
      { id: "total_amount", title: "Total Amount" },
      { id: "avg_amount", title: "Average Amount" },
      { id: "min_amount", title: "Minimum Amount" },
      { id: "max_amount", title: "Maximum Amount" },
    ]

    return { data, headers }
  }

  async writeCSVFile(filePath, headers, data) {
    const csvStringifier = createObjectCsvStringifier({ header: headers })
    const csvContent = csvStringifier.getHeaderString() + csvStringifier.stringifyRecords(data)
    await fs.writeFile(filePath, csvContent, "utf8")
  }

  async createExportRecord(exportData) {
    return await Export.create({
      job_id: exportData.job_id,
      file_path: exportData.file_path,
      file_url: exportData.file_url,
      created_by: exportData.created_by,
    })
  }
}
