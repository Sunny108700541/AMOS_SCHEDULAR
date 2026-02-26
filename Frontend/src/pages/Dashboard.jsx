"use client"

/**
 * Dashboard Page Component
 * Main dashboard with KPIs, charts, and recent activity
 */
import { useState, useEffect } from "react"
import { DollarSign, Users, TrendingUp, AlertTriangle, Calendar, Download, RefreshCw } from "lucide-react"
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
} from "recharts"
import { dashboardAPI, exportAPI } from "../services/api"
import { format } from "date-fns"
import toast from "react-hot-toast"

const Dashboard = () => {
  const [kpis, setKpis] = useState({
    totalSpend: 0,
    employeeCount: 0,
    transactionCount: 0,
    overBudgetCount: 0,
  })
  const [chartData, setChartData] = useState({
    monthlySpend: [],
    departmentSpend: [],
    categoryBreakdown: [],
  })
  const [recentActivity, setRecentActivity] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), "yyyy-MM"))
  const [refreshing, setRefreshing] = useState(false)

  // Color palette for charts
  const COLORS = ["#2563eb", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"]

  // Load dashboard data
  const loadDashboardData = async (month = selectedMonth) => {
    try {
      setLoading(true)

      // Load KPIs
      const kpiResponse = await dashboardAPI.getKPIs({ month })
      setKpis(kpiResponse.data)

      // Load chart data
      const [monthlyResponse, departmentResponse, categoryResponse] = await Promise.all([
        dashboardAPI.getChartData("monthly-spend", { months: 6 }),
        dashboardAPI.getChartData("department-spend", { month }),
        dashboardAPI.getChartData("category-breakdown", { month }),
      ])

      setChartData({
        monthlySpend: monthlyResponse.data,
        departmentSpend: departmentResponse.data,
        categoryBreakdown: categoryResponse.data,
      })

      // Load recent activity
      const activityResponse = await dashboardAPI.getRecentActivity({ limit: 10 })
      setRecentActivity(activityResponse.data)
    } catch (error) {
      console.error("Error loading dashboard data:", error)
      toast.error("Failed to load dashboard data")
    } finally {
      setLoading(false)
    }
  }

  // Handle month change
  const handleMonthChange = (month) => {
    setSelectedMonth(month)
    loadDashboardData(month)
  }

  // Handle refresh
  const handleRefresh = async () => {
    setRefreshing(true)
    await loadDashboardData()
    setRefreshing(false)
    toast.success("Dashboard refreshed")
  }

  // Handle export
  const handleExport = async () => {
    try {
      const response = await exportAPI.requestExport({
        month: selectedMonth,
        format: "csv",
        type: "monthly-summary",
      })

      toast.success("Export requested. You will be notified when ready.")
    } catch (error) {
      console.error("Export error:", error)
      toast.error("Failed to request export")
    }
  }

  // Load data on component mount
  useEffect(() => {
    loadDashboardData()
  }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-sm text-gray-600">Overview of expense tracking and job processing</p>
        </div>

        <div className="flex items-center gap-3">
          {/* Month Selector */}
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-gray-500" />
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => handleMonthChange(e.target.value)}
              className="input text-sm"
            />
          </div>

          {/* Action Buttons */}
          <button onClick={handleRefresh} disabled={refreshing} className="btn btn-secondary">
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <button onClick={handleExport} className="btn btn-primary">
            <Download className="w-4 h-4" />
            Export
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="card">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Spend</p>
              <p className="text-2xl font-bold text-gray-900">${kpis.totalSpend?.toLocaleString() || "0"}</p>
            </div>
            <div className="w-12 h-12 bg-primary-100 rounded-lg flex items-center justify-center">
              <DollarSign className="w-6 h-6 text-primary-600" />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Active Employees</p>
              <p className="text-2xl font-bold text-gray-900">{kpis.employeeCount || "0"}</p>
            </div>
            <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
              <Users className="w-6 h-6 text-green-600" />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Transactions</p>
              <p className="text-2xl font-bold text-gray-900">{kpis.transactionCount?.toLocaleString() || "0"}</p>
            </div>
            <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
              <TrendingUp className="w-6 h-6 text-blue-600" />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Over Budget</p>
              <p className="text-2xl font-bold text-gray-900">{kpis.overBudgetCount || "0"}</p>
            </div>
            <div className="w-12 h-12 bg-red-100 rounded-lg flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-red-600" />
            </div>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Monthly Spend Trend */}
        <div className="card">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Monthly Spend Trend</h3>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={chartData.monthlySpend}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" />
              <YAxis />
              <Tooltip formatter={(value) => [`$${value.toLocaleString()}`, "Amount"]} />
              <Line type="monotone" dataKey="amount" stroke="#2563eb" strokeWidth={2} dot={{ fill: "#2563eb" }} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Department Spending */}
        <div className="card">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Department Spending</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={chartData.departmentSpend}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="department" />
              <YAxis />
              <Tooltip formatter={(value) => [`$${value.toLocaleString()}`, "Amount"]} />
              <Bar dataKey="amount" fill="#2563eb" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Category Breakdown */}
        <div className="card">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Category Breakdown</h3>
          <ResponsiveContainer width="100%" height={250}>
            <PieChart>
              <Pie
                data={chartData.categoryBreakdown}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                outerRadius={80}
                fill="#8884d8"
                dataKey="amount"
              >
                {chartData.categoryBreakdown.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(value) => [`$${value.toLocaleString()}`, "Amount"]} />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Recent Activity */}
        <div className="card lg:col-span-2">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Recent Activity</h3>
          <div className="space-y-3">
            {recentActivity.length > 0 ? (
              recentActivity.map((activity, index) => (
                <div key={index} className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                  <div className="w-2 h-2 bg-primary-600 rounded-full"></div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-gray-900">{activity.description}</p>
                    <p className="text-xs text-gray-500">
                      {format(new Date(activity.created_at), "MMM dd, yyyy HH:mm")}
                    </p>
                  </div>
                  <span
                    className={`badge ${
                      activity.type === "success"
                        ? "badge-success"
                        : activity.type === "warning"
                          ? "badge-warning"
                          : activity.type === "error"
                            ? "badge-error"
                            : "badge-info"
                    }`}
                  >
                    {activity.type}
                  </span>
                </div>
              ))
            ) : (
              <p className="text-sm text-gray-500 text-center py-4">No recent activity</p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default Dashboard
