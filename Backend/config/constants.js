/**
 * Application Constants
 * Centralized configuration constants
 */

const JOB_TYPES = {
  INGEST: "ingest",
  AGGREGATE: "aggregate",
  EXPORT: "export",
}

const JOB_STATUS = {
  QUEUED: "queued",
  RUNNING: "running",
  SUCCESS: "success",
  FAILED: "failed",
}

const TRANSACTION_STATUS = {
  STAGED: "staged",
  PROCESSED: "processed",
  ERROR: "error",
}

const EXPORT_TYPES = {
  TRANSACTIONS: "transactions",
  MONTHLY_EXPENSES: "monthly_expenses",
  EMPLOYEE_SUMMARY: "employee_summary",
}

const CATEGORIES = {
  FOOD_BEVERAGE: "Food & Beverage",
  TRANSPORTATION: "Transportation",
  TRAVEL: "Travel",
  OFFICE_SUPPLIES: "Office Supplies",
  ELECTRONICS: "Electronics",
  GENERAL: "General",
}

const QUEUE_NAMES = {
  INGEST: "ingest.jobs",
  AGGREGATE: "aggregate.jobs",
  EXPORT: "export.jobs",
}

const DEFAULT_PAGINATION = {
  PAGE: 1,
  LIMIT: 50,
  MAX_LIMIT: 1000,
}

const FILE_LIMITS = {
  MAX_SIZE: 10 * 1024 * 1024, // 10MB
  ALLOWED_TYPES: [".csv", ".json"],
}

module.exports = {
  JOB_TYPES,
  JOB_STATUS,
  TRANSACTION_STATUS,
  EXPORT_TYPES,
  CATEGORIES,
  QUEUE_NAMES,
  DEFAULT_PAGINATION,
  FILE_LIMITS,
}
