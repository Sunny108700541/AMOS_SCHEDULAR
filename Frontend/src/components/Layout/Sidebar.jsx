"use client"
import { NavLink, useLocation } from "react-router-dom"
import { LayoutDashboard, Users, CreditCard, Receipt, Briefcase, FileText, Settings, LogOut } from "lucide-react"
import { useAuth } from "../../contexts/AuthContext"

const Sidebar = ({ isOpen, onClose }) => {
  const { user, logout, hasRole } = useAuth()
  const location = useLocation()

  // Navigation items with role-based access
  const navigationItems = [
    {
      name: "Dashboard",
      href: "/dashboard",
      icon: LayoutDashboard,
      roles: ["admin", "finance", "viewer"],
    },
    {
      name: "Employees",
      href: "/employees",
      icon: Users,
      roles: ["admin", "finance"],
    },
    {
      name: "Cards",
      href: "/cards",
      icon: CreditCard,
      roles: ["admin", "finance"],
    },
    {
      name: "Transactions",
      href: "/transactions",
      icon: Receipt,
      roles: ["admin", "finance", "viewer"],
    },
    {
      name: "Jobs",
      href: "/jobs",
      icon: Briefcase,
      roles: ["admin", "finance"],
    },
    {
      name: "Exports",
      href: "/exports",
      icon: FileText,
      roles: ["admin", "finance", "viewer"],
    },
    {
      name: "Settings",
      href: "/settings",
      icon: Settings,
      roles: ["admin"],
    },
  ]

  // Filter navigation items based on user role
  const visibleItems = navigationItems.filter((item) => item.roles.some((role) => hasRole(role)))

  const handleLogout = async () => {
    await logout()
    onClose?.()
  }

  return (
    <>
      {/* Mobile overlay */}
      {isOpen && <div className="fixed inset-0 bg-gray-600 bg-opacity-50 z-20 lg:hidden" onClick={onClose} />}

      {/* Sidebar */}
      <div
        className={`
        fixed inset-y-0 left-0 z-30 w-64 bg-white border-r border-gray-200 transform transition-transform duration-300 ease-in-out
        ${isOpen ? "translate-x-0" : "-translate-x-full"}
        lg:translate-x-0 lg:static lg:inset-0
      `}
      >
        {/* Header */}
        <div className="flex items-center justify-between h-16 px-6 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-primary-600 rounded-lg flex items-center justify-center">
              <Briefcase className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-gray-900">Job Scheduler</h1>
            </div>
          </div>
        </div>

        {/* User Info */}
        <div className="px-6 py-4 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-primary-100 rounded-full flex items-center justify-center">
              <span className="text-sm font-medium text-primary-600">
                {user?.name?.charAt(0)?.toUpperCase() || "U"}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-900 truncate">{user?.name || "User"}</p>
              <p className="text-xs text-gray-500 truncate">{user?.role || "viewer"}</p>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-4 py-4 space-y-1">
          {visibleItems.map((item) => {
            const Icon = item.icon
            const isActive =
              location.pathname === item.href || (item.href !== "/dashboard" && location.pathname.startsWith(item.href))

            return (
              <NavLink
                key={item.name}
                to={item.href}
                onClick={onClose}
                className={`
                  flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors
                  ${
                    isActive
                      ? "bg-primary-50 text-primary-600 border-r-2 border-primary-600"
                      : "text-gray-700 hover:bg-gray-50 hover:text-gray-900"
                  }
                `}
              >
                <Icon className="w-5 h-5" />
                {item.name}
              </NavLink>
            )
          })}
        </nav>

        {/* Logout */}
        <div className="p-4 border-t border-gray-200">
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 w-full px-3 py-2 text-sm font-medium text-gray-700 rounded-lg hover:bg-gray-50 hover:text-gray-900 transition-colors"
          >
            <LogOut className="w-5 h-5" />
            Logout
          </button>
        </div>
      </div>
    </>
  )
}

export default Sidebar
