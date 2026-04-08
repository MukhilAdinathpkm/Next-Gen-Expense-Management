import React from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Sparkles, Home, Upload as UploadIcon, BarChart3, LogOut, Shield, User, Users, FileText } from 'lucide-react'
import useAuthStore from '../store/authStore'
import toast from 'react-hot-toast'

export default function Navigation() {
  const { user, logout } = useAuthStore()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    toast.success('Signed out')
    navigate('/login')
  }

  return (
    <nav className="glass-dark sticky top-0 z-50 backdrop-blur-xl border-b border-purple-500/20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <Link to="/" className="flex items-center gap-3 group">
            <div className="relative">
              <Sparkles className="w-8 h-8 text-purple-400 group-hover:text-pink-400 transition-colors" />
              <div className="absolute inset-0 bg-purple-400/20 rounded-full blur-lg group-hover:bg-pink-400/30 transition-all" />
            </div>
            <span className="text-xl font-bold gradient-text">ExpenseAI</span>
          </Link>

          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-2 text-gray-300 hover:text-white transition-colors">
              <Home className="w-5 h-5" />
              <span>Dashboard</span>
            </Link>
            {user?.role === 'employee' ? (
              <>
                <Link to="/upload" className="flex items-center gap-2 px-4 py-2 rounded-lg glass hover:bg-white/15 text-gray-300 hover:text-white transition-all">
                  <UploadIcon className="w-5 h-5" />
                  <span>Upload</span>
                </Link>
                <Link to="/results" className="flex items-center gap-2 px-4 py-2 rounded-lg gradient-btn text-white shadow-lg shadow-purple-500/50">
                  <BarChart3 className="w-5 h-5" />
                  <span>Analytics</span>
                </Link>
              </>
            ) : (
              <>
                <Link to="/admin/analytics" className="flex items-center gap-2 px-4 py-2 rounded-lg gradient-btn text-white shadow-lg shadow-purple-500/50">
                  <Users className="w-5 h-5" />
                  <span>Employee Analytics</span>
                </Link>
                <Link to="/admin/policies" className="flex items-center gap-2 px-4 py-2 rounded-lg glass hover:bg-white/15 text-gray-300 hover:text-white transition-all">
                  <FileText className="w-5 h-5" />
                  <span>Policy Rules</span>
                </Link>
              </>
            )}

            {/* User info */}
            <div className="flex items-center gap-3 pl-3 border-l border-purple-500/30">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-purple-600/40 border border-purple-500/50 flex items-center justify-center">
                  {user?.role === 'admin' ? (
                    <Shield className="w-4 h-4 text-purple-300" />
                  ) : (
                    <User className="w-4 h-4 text-purple-300" />
                  )}
                </div>
                <div className="hidden sm:block">
                  <p className="text-sm font-medium text-white leading-none">{user?.name}</p>
                  <p className="text-xs text-purple-400 capitalize leading-none mt-0.5">{user?.role}</p>
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-500/10 transition-all text-sm"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </nav>
  )
}
