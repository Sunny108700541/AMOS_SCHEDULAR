import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom"
import { Toaster } from "react-hot-toast"
import { AuthProvider } from "./contexts/AuthContext"
import Layout from "./components/Layout/Layout"
import Login from "./pages/Login"
import Dashboard from "./pages/Dashboard"
import ProtectedRoute from "./components/ProtectedRoute"
import Register from "./pages/Register"

// Placeholder components for other pages
const Employees = () => (
  <div className="p-6">
    <h1 className="text-2xl font-bold">Employees</h1>
    <p>Employee management coming soon...</p>
  </div>
)
const Cards = () => (
  <div className="p-6">
    <h1 className="text-2xl font-bold">Cards</h1>
    <p>Card management coming soon...</p>
  </div>
)
const Transactions = () => (
  <div className="p-6">
    <h1 className="text-2xl font-bold">Transactions</h1>
    <p>Transaction management coming soon...</p>
  </div>
)
const Jobs = () => (
  <div className="p-6">
    <h1 className="text-2xl font-bold">Jobs</h1>
    <p>Job management coming soon...</p>
  </div>
)
const Exports = () => (
  <div className="p-6">
    <h1 className="text-2xl font-bold">Exports</h1>
    <p>Export management coming soon...</p>
  </div>
)
const Settings = () => (
  <div className="p-6">
    <h1 className="text-2xl font-bold">Settings</h1>
    <p>Settings coming soon...</p>
  </div>
)

function App() {
  return (
    <AuthProvider>
      <Router>
        <div className="App">
          <Routes>
            {/* Public routes */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />

            {/* Protected routes */}
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="dashboard" element={<Dashboard />} />
              <Route path="employees" element={<Employees />} />
              <Route path="cards" element={<Cards />} />
              <Route path="transactions" element={<Transactions />} />
              <Route path="jobs" element={<Jobs />} />
              <Route path="exports" element={<Exports />} />
              <Route path="settings" element={<Settings />} />
            </Route>

            {/* Catch all route */}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>

          {/* Toast notifications */}
          <Toaster
            position="top-right"
            toastOptions={{
              duration: 4000,
              style: {
                background: "#363636",
                color: "#fff",
              },
              success: {
                duration: 3000,
                theme: {
                  primary: "#10b981",
                  secondary: "#ffffff",
                },
              },
              error: {
                duration: 5000,
                theme: {
                  primary: "#ef4444",
                  secondary: "#ffffff",
                },
              },
            }}
          />
        </div>
      </Router>
    </AuthProvider>
  )
}

export default App
