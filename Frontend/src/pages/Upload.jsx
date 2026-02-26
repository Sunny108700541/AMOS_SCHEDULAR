"use client"

/**
 * Upload Page Component
 * Handles CSV/JSON file uploads for transaction processing
 */
import { useState, useCallback } from "react"
import { UploadIcon, AlertCircle, CheckCircle, X } from "lucide-react"
import { uploadAPI } from "../services/api"
import toast from "react-hot-toast"

const Upload = () => {
  const [dragActive, setDragActive] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadResult, setUploadResult] = useState(null)
  const [validationResult, setValidationResult] = useState(null)

  // Handle drag events
  const handleDrag = useCallback((e) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true)
    } else if (e.type === "dragleave") {
      setDragActive(false)
    }
  }, [])

  // Handle drop event
  const handleDrop = useCallback((e) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0])
    }
  }, [])

  // Handle file selection
  const handleFileSelect = (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0])
    }
  }

  // Process selected file
  const handleFile = async (file) => {
    // Validate file type
    const allowedTypes = [".csv", ".json"]
    const fileExt = file.name.toLowerCase().substring(file.name.lastIndexOf("."))

    if (!allowedTypes.includes(fileExt)) {
      toast.error("Only CSV and JSON files are allowed")
      return
    }

    // Validate file size (50MB limit)
    if (file.size > 50 * 1024 * 1024) {
      toast.error("File size must be less than 50MB")
      return
    }

    setUploading(true)
    setUploadResult(null)
    setValidationResult(null)

    try {
      const response = await uploadAPI.uploadFile(file, {
        tenant_id: "default",
      })

      setUploadResult(response.data)
      setValidationResult(response.data.validation)

      if (response.data.success) {
        toast.success("File uploaded successfully!")
      }
    } catch (error) {
      console.error("Upload error:", error)
      const message = error.response?.data?.message || "Upload failed"
      toast.error(message)

      if (error.response?.data?.errors) {
        setValidationResult({
          valid: false,
          errors: error.response.data.errors,
        })
      }
    } finally {
      setUploading(false)
    }
  }

  // Clear results
  const clearResults = () => {
    setUploadResult(null)
    setValidationResult(null)
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Upload Transactions</h1>
        <p className="text-sm text-gray-600">Upload CSV or JSON files containing transaction data</p>
      </div>

      {/* Upload Area */}
      <div className="card">
        <div
          className={`
            border-2 border-dashed rounded-lg p-8 text-center transition-colors
            ${dragActive ? "border-primary-400 bg-primary-50" : "border-gray-300"}
            ${uploading ? "opacity-50 pointer-events-none" : ""}
          `}
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
        >
          {uploading ? (
            <div className="flex flex-col items-center gap-4">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
              <p className="text-sm text-gray-600">Uploading and validating file...</p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-4">
              <div className="w-12 h-12 bg-primary-100 rounded-lg flex items-center justify-center">
                <UploadIcon className="w-6 h-6 text-primary-600" />
              </div>
              <div>
                <p className="text-lg font-medium text-gray-900">Drop your file here</p>
                <p className="text-sm text-gray-600">or click to browse</p>
              </div>
              <input type="file" accept=".csv,.json" onChange={handleFileSelect} className="hidden" id="file-upload" />
              <label htmlFor="file-upload" className="btn btn-primary cursor-pointer">
                Choose File
              </label>
              <p className="text-xs text-gray-500">Supported formats: CSV, JSON (max 50MB)</p>
            </div>
          )}
        </div>
      </div>

      {/* File Requirements */}
      <div className="card">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">File Requirements</h3>
        <div className="space-y-4">
          <div>
            <h4 className="font-medium text-gray-900 mb-2">Required Columns (CSV)</h4>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {["transaction_id", "amount", "date", "merchant"].map((column) => (
                <span key={column} className="badge badge-info text-xs">
                  {column}
                </span>
              ))}
            </div>
          </div>

          <div>
            <h4 className="font-medium text-gray-900 mb-2">Optional Columns</h4>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {["card_last4", "employee_code", "employee_email", "currency", "category"].map((column) => (
                <span key={column} className="badge badge-secondary text-xs">
                  {column}
                </span>
              ))}
            </div>
          </div>

          <div>
            <h4 className="font-medium text-gray-900 mb-2">Date Format</h4>
            <p className="text-sm text-gray-600">Supported formats: YYYY-MM-DD, MM/DD/YYYY, DD/MM/YYYY, ISO 8601</p>
          </div>
        </div>
      </div>

      {/* Upload Result */}
      {uploadResult && (
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Upload Result</h3>
            <button onClick={clearResults} className="text-gray-400 hover:text-gray-600">
              <X className="w-5 h-5" />
            </button>
          </div>

          {uploadResult.success ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-green-600">
                <CheckCircle className="w-5 h-5" />
                <span className="font-medium">File uploaded successfully!</span>
              </div>

              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <h4 className="font-medium text-green-900 mb-2">Job Details</h4>
                <div className="space-y-1 text-sm text-green-800">
                  <p>
                    <strong>Job ID:</strong> {uploadResult.job_id}
                  </p>
                  <p>
                    <strong>File:</strong> {uploadResult.file?.name}
                  </p>
                  <p>
                    <strong>Size:</strong> {(uploadResult.file?.size / 1024 / 1024).toFixed(2)} MB
                  </p>
                  <p>
                    <strong>Status:</strong> Processing started
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-red-600">
              <AlertCircle className="w-5 h-5" />
              <span className="font-medium">Upload failed</span>
            </div>
          )}
        </div>
      )}

      {/* Validation Result */}
      {validationResult && (
        <div className="card">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">File Validation</h3>

          {validationResult.valid ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-green-600">
                <CheckCircle className="w-5 h-5" />
                <span className="font-medium">File validation passed</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-sm font-medium text-gray-900">Total Rows</p>
                  <p className="text-lg font-bold text-gray-700">{validationResult.rowCount}</p>
                </div>

                {validationResult.columns && (
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-sm font-medium text-gray-900">Columns</p>
                    <p className="text-lg font-bold text-gray-700">{validationResult.columns.length}</p>
                  </div>
                )}
              </div>

              {/* Sample Data Preview */}
              {validationResult.sampleRows && validationResult.sampleRows.length > 0 && (
                <div>
                  <h4 className="font-medium text-gray-900 mb-2">Sample Data (First 5 rows)</h4>
                  <div className="overflow-x-auto">
                    <table className="table text-xs">
                      <thead>
                        <tr>
                          {Object.keys(validationResult.sampleRows[0]).map((column) => (
                            <th key={column}>{column}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {validationResult.sampleRows.map((row, index) => (
                          <tr key={index}>
                            {Object.values(row).map((value, cellIndex) => (
                              <td key={cellIndex} className="max-w-32 truncate">
                                {String(value)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-red-600">
                <AlertCircle className="w-5 h-5" />
                <span className="font-medium">File validation failed</span>
              </div>

              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <h4 className="font-medium text-red-900 mb-2">Validation Errors</h4>
                <ul className="space-y-1 text-sm text-red-800">
                  {validationResult.errors?.map((error, index) => (
                    <li key={index} className="flex items-start gap-2">
                      <span className="text-red-500 mt-0.5">•</span>
                      {error}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default Upload
