/**
 * Database Seeding Script - MongoDB Implementation
 * Populates database with initial sample data for testing
 */

import { connectDB, mongoose } from "../config/database.js"
import Employee from "../models/Employee.js"
import Card from "../models/Card.js"

/**
 * Sample employee data
 */
const sampleEmployees = [
  { employee_code: "EMP001", name: "John Smith", department: "Engineering", email: "john.smith@company.com" },
  { employee_code: "EMP002", name: "Sarah Johnson", department: "Marketing", email: "sarah.johnson@company.com" },
  { employee_code: "EMP003", name: "Mike Davis", department: "Sales", email: "mike.davis@company.com" },
  { employee_code: "EMP004", name: "Emily Brown", department: "Finance", email: "emily.brown@company.com" },
  { employee_code: "EMP005", name: "David Wilson", department: "Engineering", email: "david.wilson@company.com" },
  { employee_code: "EMP006", name: "Lisa Anderson", department: "HR", email: "lisa.anderson@company.com" },
  { employee_code: "EMP007", name: "Robert Taylor", department: "Sales", email: "robert.taylor@company.com" },
  { employee_code: "EMP008", name: "Jennifer Martinez", department: "Marketing", email: "jennifer.martinez@company.com" },
]

/**
 * Sample card data
 */
const sampleCards = [
  { card_last4: "1234" }, { card_last4: "5678" }, { card_last4: "9012" },
  { card_last4: "3456" }, { card_last4: "7890" }, { card_last4: "2468" },
  { card_last4: "1357" }, { card_last4: "9753" }, { card_last4: "8642" },
  { card_last4: "1928" },
]

/**
 * Sample merchant category rules
 */
const sampleMerchantRules = [
  { merchant_pattern: "STARBUCKS", category: "Food & Beverage", priority: 1 },
  { merchant_pattern: "AMAZON", category: "Office Supplies", priority: 1 },
  { merchant_pattern: "UBER", category: "Transportation", priority: 1 },
  { merchant_pattern: "HOTEL", category: "Travel", priority: 1 },
  { merchant_pattern: "AIRLINE", category: "Travel", priority: 1 },
  { merchant_pattern: "GAS", category: "Transportation", priority: 1 },
  { merchant_pattern: "RESTAURANT", category: "Food & Beverage", priority: 1 },
  { merchant_pattern: "OFFICE DEPOT", category: "Office Supplies", priority: 1 },
  { merchant_pattern: "BEST BUY", category: "Electronics", priority: 1 },
  { merchant_pattern: "WALMART", category: "General", priority: 1 },
]

/**
 * Seed employees data
 */
const seedEmployees = async () => {
  console.log("🌱 Seeding employees...")
  const createdEmployees = []

  for (const employeeData of sampleEmployees) {
    try {
      const existing = await Employee.findByCode(employeeData.employee_code)
      if (!existing) {
        const employee = await Employee.create(employeeData)
        createdEmployees.push(employee)
        console.log(`✅ Created employee: ${employee.name} (${employee.employee_code})`)
      } else {
        createdEmployees.push(existing)
        console.log(`⏭️  Employee already exists: ${existing.name} (${existing.employee_code})`)
      }
    } catch (error) {
      console.error(`❌ Error creating employee ${employeeData.name}:`, error.message)
    }
  }

  return createdEmployees
}

/**
 * Seed cards data
 */
const seedCards = async (employees) => {
  console.log("🌱 Seeding cards...")

  for (let i = 0; i < sampleCards.length; i++) {
    const cardData = sampleCards[i]
    const employeeIndex = i < employees.length ? i : i % employees.length
    cardData.employee_id = employees[employeeIndex]._id

    try {
      const existing = await Card.findByLast4(cardData.card_last4)
      if (!existing) {
        const card = await Card.create(cardData)
        console.log(`✅ Created card: **** ${card.card_last4} for ${employees[employeeIndex].name}`)
      } else {
        console.log(`⏭️  Card already exists: **** ${existing.card_last4}`)
      }
    } catch (error) {
      console.error(`❌ Error creating card ${cardData.card_last4}:`, error.message)
    }
  }
}

/**
 * Seed merchant category rules
 */
const seedMerchantRules = async () => {
  console.log("🌱 Seeding merchant category rules...")

  const MerchantRule = mongoose.model(
    "MerchantRule",
    new mongoose.Schema(
      { merchant_pattern: { type: String, required: true, unique: true }, category: { type: String, required: true }, priority: { type: Number, default: 1 } },
      { timestamps: true },
    ),
  )

  for (const rule of sampleMerchantRules) {
    try {
      const existing = await MerchantRule.findOne({ merchant_pattern: rule.merchant_pattern })
      if (!existing) {
        await MerchantRule.create(rule)
        console.log(`✅ Created merchant rule: ${rule.merchant_pattern} -> ${rule.category}`)
      } else {
        console.log(`⏭️  Rule already exists: ${rule.merchant_pattern}`)
      }
    } catch (error) {
      console.error(`❌ Error creating merchant rule ${rule.merchant_pattern}:`, error.message)
    }
  }
}

/**
 * Main seeding function
 */
export const seedDatabase = async () => {
  try {
    console.log("🚀 Starting database seeding...")

    await connectDB()
    console.log("✅ Connected to MongoDB")

    const employees = await seedEmployees()
    await seedCards(employees)
    await seedMerchantRules()

    console.log("✅ Database seeding completed successfully")
  } catch (error) {
    console.error("❌ Database seeding failed:", error)
    process.exit(1)
  } finally {
    await mongoose.connection.close()
    console.log("🔌 Database connection closed")
  }
}

// Run seeding if executed directly
import { fileURLToPath } from "url"
import path from "path"

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

if (process.argv[1] === __filename) {
  seedDatabase()
}

export default seedDatabase
