/**
 * API Service for Job Scheduler Frontend
 * Handles all HTTP requests to the backend API with authentication
 */
import axios from "axios"
import toast from "react-hot-toast"

// Create axios instance with base configuration
const api = axios.create({
  baseURL: import.meta.env?.VITE_API_URL || "/api",
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
  },
})

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token")
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => {
    return Promise.reject(error)
  },
)

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem("token")
      localStorage.removeItem("user")
      window.location.href = "/login"
    }

    const message = error.response?.data?.message || "An error occurred"
    toast.error(message)

    return Promise.reject(error)
  },
)

// Authentication API
export const authAPI = {
  login: (credentials) => api.post("/auth/login", credentials),
  register: (userData) => api.post("/auth/register", userData),
  logout: () => api.post("/auth/logout"),
  getProfile: () => api.get("/auth/profile"),
}

// Employee API
export const employeeAPI = {
  getAll: (params) => api.get("/employees", { params }),
  getById: (id) => api.get(`/employees/${id}`),
  create: (data) => api.post("/employees", data),
  update: (id, data) => api.put(`/employees/${id}`, data),
  delete: (id) => api.delete(`/employees/${id}`),
  getExpenses: (id, params) => api.get(`/employees/${id}/expenses`, { params }),
}

// Card API
export const cardAPI = {
  getAll: (params) => api.get("/cards", { params }),
  getById: (id) => api.get(`/cards/${id}`),
  create: (data) => api.post("/cards", data),
  update: (id, data) => api.put(`/cards/${id}`, data),
  delete: (id) => api.delete(`/cards/${id}`),
}

// Transaction API
export const transactionAPI = {
  getAll: (params) => api.get("/transactions", { params }),
  getById: (id) => api.get(`/transactions/${id}`),
  update: (id, data) => api.put(`/transactions/${id}`, data),
  reassign: (id, employeeId) => api.put(`/transactions/${id}/reassign`, { employeeId }),
}

// Job API
export const jobAPI = {
  getAll: (params) => api.get("/jobs", { params }),
  getById: (id) => api.get(`/jobs/${id}`),
  create: (data) => api.post("/jobs", data),
  retry: (id) => api.post(`/jobs/${id}/retry`),
  cancel: (id) => api.post(`/jobs/${id}/cancel`),
  getStatus: (id) => api.get(`/jobs/${id}/status`),
}

// Upload API
export const uploadAPI = {
  uploadFile: (file, metadata) => {
    const formData = new FormData()
    formData.append("file", file)
    if (metadata) {
      Object.keys(metadata).forEach((key) => {
        formData.append(key, metadata[key])
      })
    }

    return api.post("/upload", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    })
  },
}

// Export API
export const exportAPI = {
  requestExport: (params) => api.post("/export", params),
  getExports: (params) => api.get("/exports", { params }),
  downloadExport: (id) => api.get(`/exports/${id}/download`, { responseType: "blob" }),
}

// Dashboard API
export const dashboardAPI = {
  getKPIs: (params) => api.get("/dashboard/kpis", { params }),
  getChartData: (type, params) => api.get(`/dashboard/charts/${type}`, { params }),
  getRecentActivity: (params) => api.get("/dashboard/activity", { params }),
}

export default api
