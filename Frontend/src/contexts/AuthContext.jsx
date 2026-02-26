"use client"

/**
 * Authentication Context Provider
 * Manages user authentication state and provides auth methods
 */
import { createContext, useContext, useState, useEffect } from "react"
import { authAPI } from "../services/api"
import toast from "react-hot-toast"

const AuthContext = createContext()

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider")
  }
  return context
}

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [isAuthenticated, setIsAuthenticated] = useState(false)

  // Initialize auth state from localStorage
  useEffect(() => {
    const initAuth = async () => {
      const token = localStorage.getItem("token")
      const savedUser = localStorage.getItem("user")

      if (token && savedUser) {
        try {
          setUser(JSON.parse(savedUser))
          setIsAuthenticated(true)

          // Verify token is still valid
          await authAPI.getProfile()
        } catch (error) {
          // Token is invalid, clear auth state
          localStorage.removeItem("token")
          localStorage.removeItem("user")
          setUser(null)
          setIsAuthenticated(false)
        }
      }

      setLoading(false)
    }

    initAuth()
  }, [])

  // Login function
  const login = async (credentials) => {
    try {
      const response = await authAPI.login(credentials)
      const { token, user: userData } = response.data

      // Store auth data
      localStorage.setItem("token", token)
      localStorage.setItem("user", JSON.stringify(userData))

      // Update state
      setUser(userData)
      setIsAuthenticated(true)

      toast.success("Login successful!")
      return { success: true }
    } catch (error) {
      const message = error.response?.data?.message || "Login failed"
      toast.error(message)
      return { success: false, error: message }
    }
  }

  // Register function
  const register = async (userData) => {
    try {
      const response = await authAPI.register(userData)
      const { token, user: newUser } = response.data

      // Store auth data
      localStorage.setItem("token", token)
      localStorage.setItem("user", JSON.stringify(newUser))

      // Update state
      setUser(newUser)
      setIsAuthenticated(true)

      toast.success("Registration successful!")
      return { success: true }
    } catch (error) {
      const message = error.response?.data?.message || "Registration failed"
      toast.error(message)
      return { success: false, error: message }
    }
  }

  // Logout function
  const logout = async () => {
    try {
      await authAPI.logout()
    } catch (error) {
      // Continue with logout even if API call fails
      console.error("Logout API error:", error)
    } finally {
      // Clear auth data
      localStorage.removeItem("token")
      localStorage.removeItem("user")

      // Update state
      setUser(null)
      setIsAuthenticated(false)

      toast.success("Logged out successfully")
    }
  }

  // Check if user has specific role
  const hasRole = (role) => {
    return user?.role === role || user?.role === "admin"
  }

  // Check if user has any of the specified roles
  const hasAnyRole = (roles) => {
    return roles.some((role) => hasRole(role))
  }

  const value = {
    user,
    loading,
    isAuthenticated,
    login,
    register,
    logout,
    hasRole,
    hasAnyRole,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
