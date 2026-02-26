/**
 * Database Initialization Script - MongoDB Implementation
 * Initializes MongoDB connection and creates indexes
 */

import { connectDB, mongoose } from "../config/database.js"
import { Employee, Card, Transaction, Job, EmployeeMonthlyExpense, Export } from "../models/index.js"

/**
 * Create database indexes for better performance
 */
const createIndexes = async () => {
  try {
    console.log("📊 Creating database indexes...")

    // Employee indexes
    await Employee.createIndexes()
    console.log("✅ Employee indexes created")

    // Card indexes
    await Card.createIndexes()
    console.log("✅ Card indexes created")

    // Transaction indexes
    await Transaction.createIndexes()
    console.log("✅ Transaction indexes created")

    // Job indexes
    await Job.createIndexes()
    console.log("✅ Job indexes created")

    // Employee Monthly Expense indexes
    await EmployeeMonthlyExpense.createIndexes()
    console.log("✅ Employee Monthly Expense indexes created")

    // Export indexes
    await Export.createIndexes()
    console.log("✅ Export indexes created")

    console.log("✅ All indexes created successfully")
  } catch (error) {
    console.error("❌ Error creating indexes:", error.message)
    throw error
  }
}

/**
 * Initialize database collections and indexes
 */
export const initDatabase = async () => {
  try {
    console.log("🚀 Initializing MongoDB database...")

    // Connect to MongoDB
    await connectDB()
    console.log("✅ Connected to MongoDB")

    // Create indexes
    await createIndexes()

    // Create default merchant category rules
    await createDefaultMerchantRules()

    console.log("✅ Database initialization completed")
  } catch (error) {
    console.error("❌ Database initialization failed:", error.message)
    process.exit(1)
  } finally {
    // Close connection
    await mongoose.connection.close()
    console.log("🔌 Database connection closed")
  }
}

/**
 * Create default merchant category rules
 */
const createDefaultMerchantRules = async () => {
  try {
    console.log("📋 Creating default merchant category rules...")

    const MerchantRule = mongoose.model(
      "MerchantRule",
      new mongoose.Schema(
        {
          merchant_pattern: { type: String, required: true },
          category: { type: String, required: true },
          priority: { type: Number, default: 1 },
        },
        { timestamps: true },
      ),
    )

    const defaultRules = [
      { merchant_pattern: "STARBUCKS", category: "Food & Beverage", priority: 1 },
      { merchant_pattern: "RESTAURANT", category: "Food & Beverage", priority: 2 },
      { merchant_pattern: "CAFE", category: "Food & Beverage", priority: 2 },
      { merchant_pattern: "UBER", category: "Transportation", priority: 1 },
      { merchant_pattern: "TAXI", category: "Transportation", priority: 2 },
      { merchant_pattern: "GAS", category: "Transportation", priority: 2 },
      { merchant_pattern: "HOTEL", category: "Travel", priority: 1 },
      { merchant_pattern: "AIRLINE", category: "Travel", priority: 1 },
      { merchant_pattern: "FLIGHT", category: "Travel", priority: 2 },
      { merchant_pattern: "AMAZON", category: "Office Supplies", priority: 1 },
      { merchant_pattern: "OFFICE", category: "Office Supplies", priority: 2 },
      { merchant_pattern: "BEST BUY", category: "Electronics", priority: 1 },
      { merchant_pattern: "ELECTRONICS", category: "Electronics", priority: 2 },
    ]

    for (const rule of defaultRules) {
      await MerchantRule.findOneAndUpdate(
        { merchant_pattern: rule.merchant_pattern },
        rule,
        { upsert: true, new: true },
      )
    }

    console.log(`✅ Created ${defaultRules.length} default merchant category rules`)
  } catch (error) {
    console.error("❌ Error creating merchant rules:", error.message)
  }
}

// Run initialization if this file is executed directly
import { fileURLToPath } from "url"
import path from "path"

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

if (process.argv[1] === __filename) {
  initDatabase()
}

export default initDatabase
