import mongoose from "mongoose"
import dotenv from "dotenv"

dotenv.config() // Make sure env variables are loaded

// Create a new connection (optional, separate from default)
export const createConnection = async (uri = process.env.MONGODB_URI) => {
  if (!uri) throw new Error("MongoDB URI is not defined. Set MONGODB_URI in .env")

  const conn = await mongoose.createConnection(uri, {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  })
  console.log(`✅ New MongoDB connection created: ${conn.host || uri}`)
  return conn
}

// Execute a single write operation (like db.run in SQLite)
export const dbRun = async (model, doc) => model.create(doc)

// Get default Mongoose connection (like db.get)
export const dbGet = () => mongoose.connection

// Get all documents matching query (like db.all)
export const dbAll = async (model, query = {}) => model.find(query)

// Connect default Mongoose connection
export const connectDB = async () => {
  const mongoURI = process.env.MONGODB_URI || "mongodb://localhost:27017/job_scheduler"

  if (!mongoURI) throw new Error("MongoDB URI is not defined. Set MONGODB_URI in .env")

  const conn = await mongoose.connect(mongoURI)
  console.log(`✅ MongoDB Connected: ${conn.connection.host}`)
  return conn
}

// Close default connection
export const closeDB = async () => {
  await mongoose.connection.close()
  console.log("✅ MongoDB connection closed")
}

// Check if default connection is connected
export const isConnected = () => mongoose.connection.readyState === 1

export { mongoose }
