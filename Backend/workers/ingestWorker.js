/**
 * Ingest Worker - MongoDB Implementation
 * Processes CSV/JSON files and ingests transaction data
 */

import { BaseWorker } from "./baseWorker.js"
import { connectDB } from "../config/database.js"
import Transaction from "../models/Transaction.js"
import Card from "../models/Card.js"
import Employee from "../models/Employee.js"
import csv from "csv-parser"
import { createReadStream } from "fs"
import { existsSync } from "fs"

export class IngestWorker extends BaseWorker {
  constructor(options = {}) {
    super("ingest", options)
    this.batchSize = options.batchSize || 100
  }

  /**
   * Execute ingest job
   * @param {Object} job - Ingest job
   * @returns {Promise} Job result
   */
  async executeJob(job) {
    const { payload } = job
    const { source, file_path, date_range } = payload

    console.log(`📥 Starting ingest job: ${job.job_id}`)
    console.log(`📁 Source: ${source}, File: ${file_path}`)

    if (source === "file") {
      return await this.processFile(file_path, job)
    } else if (source === "mock-api") {
      return await this.processMockApi(date_range, job)
    } else {
      throw new Error(`Unsupported ingest source: ${source}`)
    }
  }

  /**
   * Process CSV/JSON file
   * @param {string} filePath - Path to file
   * @param {Object} job - Job object
   * @returns {Promise} Processing result
   */
  async processFile(filePath, job) {
    if (!existsSync(filePath)) {
      throw new Error(`File not found: ${filePath}`)
    }

    const db = await connectDB()
    const transactionModel = Transaction
    const cardModel = Card
    const employeeModel = Employee

    try {
      const results = {
        processed: 0,
        successful: 0,
        failed: 0,
        errors: [],
      }

      const transactions = []

      // Read and parse CSV file
      await new Promise((resolve, reject) => {
        createReadStream(filePath)
          .pipe(csv())
          .on("data", (row) => {
            transactions.push(row)
          })
          .on("end", resolve)
          .on("error", reject)
      })

      console.log(`📊 Found ${transactions.length} transactions in file`)

      // Process transactions in batches
      for (let i = 0; i < transactions.length; i += this.batchSize) {
        const batch = transactions.slice(i, i + this.batchSize)
        const batchResults = await this.processBatch(batch, transactionModel, cardModel, employeeModel)

        results.processed += batchResults.processed
        results.successful += batchResults.successful
        results.failed += batchResults.failed
        results.errors.push(...batchResults.errors)

        console.log(
          `📦 Processed batch ${Math.floor(i / this.batchSize) + 1}/${Math.ceil(transactions.length / this.batchSize)}`,
        )
      }

      console.log(`✅ Ingest completed: ${results.successful}/${results.processed} successful`)

      return {
        message: `Processed ${results.processed} transactions, ${results.successful} successful, ${results.failed} failed`,
        results,
      }
    } finally {
      db.close()
    }
  }

  /**
   * Process batch of transactions
   * @param {Array} batch - Batch of transaction rows
   * @param {Transaction} transactionModel - Transaction model
   * @param {Card} cardModel - Card model
   * @param {Employee} employeeModel - Employee model
   * @returns {Promise} Batch processing result
   */
  async processBatch(batch, transactionModel, cardModel, employeeModel) {
    const results = {
      processed: 0,
      successful: 0,
      failed: 0,
      errors: [],
    }

    for (const row of batch) {
      results.processed++

      try {
        // Validate required fields
        if (!row.transaction_id || !row.amount || !row.date || !row.merchant) {
          throw new Error("Missing required fields: transaction_id, amount, date, or merchant")
        }

        // Parse and validate data
        const transactionData = {
          transaction_id: row.transaction_id,
          date: this.parseDate(row.date),
          merchant: this.normalizeMerchant(row.merchant),
          amount: Number.parseFloat(row.amount),
          currency: row.currency || "USD",
          category: await this.categorizeTransaction(row.merchant),
          raw_payload: row,
          status: "staged",
        }

        // Map card to employee
        let employee_id = null
        let card_id = null

        if (row.card_last4) {
          const card = await cardModel.findOne({ card_last4: row.card_last4 }).populate("employee_id")
          if (card) {
            card_id = card._id
            employee_id = card.employee_id._id
          }
        }

        // Try to find employee by code or email if card mapping failed
        if (!employee_id && (row.employee_code || row.employee_email)) {
          let employee = null

          if (row.employee_code) {
            employee = await employeeModel.findByCode(row.employee_code)
          } else if (row.employee_email) {
            employee = await employeeModel.findByEmail(row.employee_email)
          }

          if (employee) {
            employee_id = employee._id
          }
        }

        transactionData.employee_id = employee_id
        transactionData.card_id = card_id

        // Create or update transaction using upsert
        await transactionModel.findOneAndUpdate({ transaction_id: transactionData.transaction_id }, transactionData, {
          upsert: true,
          new: true,
        })

        results.successful++
      } catch (error) {
        results.failed++
        results.errors.push({
          row: results.processed,
          transaction_id: row.transaction_id,
          error: error.message,
        })

        console.error(`❌ Failed to process transaction ${row.transaction_id}:`, error.message)
      }
    }

    return results
  }

  /**
   * Process mock API data
   * @param {Object} dateRange - Date range for mock data
   * @param {Object} job - Job object
   * @returns {Promise} Processing result
   */
  async processMockApi(dateRange, job) {
    // Generate mock transaction data
    const mockTransactions = this.generateMockTransactions(dateRange)

    console.log(`🎭 Generated ${mockTransactions.length} mock transactions`)

    const db = await connectDB()
    const transactionModel = Transaction
    const cardModel = Card

    try {
      const results = {
        processed: 0,
        successful: 0,
        failed: 0,
        errors: [],
      }

      for (const mockTransaction of mockTransactions) {
        results.processed++

        try {
          await transactionModel.create(mockTransaction)
          results.successful++
        } catch (error) {
          results.failed++
          results.errors.push({
            transaction_id: mockTransaction.transaction_id,
            error: error.message,
          })
        }
      }

      return {
        message: `Processed ${results.processed} mock transactions, ${results.successful} successful, ${results.failed} failed`,
        results,
      }
    } finally {
      db.close()
    }
  }

  /**
   * Parse date string to YYYY-MM-DD format
   * @param {string} dateString - Date string
   * @returns {string} Formatted date
   */
  parseDate(dateString) {
    const date = new Date(dateString)
    if (isNaN(date.getTime())) {
      throw new Error(`Invalid date format: ${dateString}`)
    }
    return date.toISOString().split("T")[0]
  }

  /**
   * Normalize merchant name
   * @param {string} merchant - Raw merchant name
   * @returns {string} Normalized merchant name
   */
  normalizeMerchant(merchant) {
    return merchant
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9\s]/g, "") // Remove special characters
      .replace(/\s+/g, " ") // Normalize whitespace
  }

  /**
   * Categorize transaction based on merchant
   * @param {string} merchant - Merchant name
   * @returns {Promise<string>} Category
   */
  async categorizeTransaction(merchant) {
    const merchantUpper = merchant.toUpperCase()

    // Simple rule-based categorization
    if (merchantUpper.includes("STARBUCKS") || merchantUpper.includes("RESTAURANT") || merchantUpper.includes("CAFE")) {
      return "Food & Beverage"
    } else if (merchantUpper.includes("UBER") || merchantUpper.includes("TAXI") || merchantUpper.includes("GAS")) {
      return "Transportation"
    } else if (
      merchantUpper.includes("HOTEL") ||
      merchantUpper.includes("AIRLINE") ||
      merchantUpper.includes("FLIGHT")
    ) {
      return "Travel"
    } else if (merchantUpper.includes("AMAZON") || merchantUpper.includes("OFFICE")) {
      return "Office Supplies"
    } else if (merchantUpper.includes("BEST BUY") || merchantUpper.includes("ELECTRONICS")) {
      return "Electronics"
    } else {
      return "General"
    }
  }

  /**
   * Generate mock transaction data
   * @param {Object} dateRange - Date range
   * @returns {Array} Mock transactions
   */
  generateMockTransactions(dateRange) {
    const transactions = []
    const merchants = [
      "STARBUCKS #1234",
      "AMAZON.COM",
      "UBER TRIP",
      "MARRIOTT HOTEL",
      "SHELL GAS STATION",
      "OFFICE DEPOT",
      "BEST BUY",
      "RESTAURANT ABC",
    ]

    const cardLast4s = ["1234", "5678", "9012", "3456"]

    // Generate 50 mock transactions
    for (let i = 0; i < 50; i++) {
      const randomDate = new Date(dateRange.from)
      randomDate.setDate(randomDate.getDate() + Math.floor(Math.random() * 30))

      transactions.push({
        transaction_id: `MOCK_${Date.now()}_${i}`,
        date: randomDate.toISOString().split("T")[0],
        merchant: merchants[Math.floor(Math.random() * merchants.length)],
        amount: Math.round((Math.random() * 500 + 10) * 100) / 100, // $10-$510
        currency: "USD",
        card_last4: cardLast4s[Math.floor(Math.random() * cardLast4s.length)],
        employee_id: null, // Will be mapped by card
        card_id: null, // Will be mapped by card
        category: null, // Will be categorized
        raw_payload: {},
        status: "staged",
      })
    }

    return transactions
  }
}
