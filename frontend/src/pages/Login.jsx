import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Sparkles, Mail, Lock, User, Eye, EyeOff } from 'lucide-react'
import { authAPI } from '../api/client'
import useAuthStore from '../store/authStore'
import toast from 'react-hot-toast'

function getApiErrorMessage(err) {
  const detail = err?.response?.data?.detail
  if (Array.isArray(detail)) {
    return detail
      .map((item) => item?.msg)
      .filter(Boolean)
      .join(', ') || 'Validation failed'
  }
  if (typeof detail === 'string') {
    return detail
  }
  return 'Something went wrong'
}

export default function Login() {
  const navigate = useNavigate()
  const setAuth = useAuthStore((s) => s.setAuth)

  const [mode, setMode] = useState('login') // 'login' | 'register'
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'employee',
  })

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    try {
      if (mode === 'login') {
        const res = await authAPI.login({ email: form.email, password: form.password })
        const { access_token, user } = res.data
        setAuth(user, access_token)
        toast.success(`Welcome, ${user.name}!`)
        navigate('/')
      } else {
        const normalized = {
          name: form.name.trim(),
          email: form.email.trim().toLowerCase(),
          password: form.password,
          role: form.role,
        }
        if (normalized.name.length < 2) {
          toast.error('Name must be at least 2 characters')
          return
        }
        if (normalized.password.length < 6) {
          toast.error('Password must be at least 6 characters')
          return
        }
        await authAPI.register(normalized)
        toast.success('Account created. Please sign in.')
        setForm((prev) => ({
          ...prev,
          password: '',
        }))
        setMode('login')
        navigate('/login')
      }
    } catch (err) {
      const msg = getApiErrorMessage(err)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8 gap-3">
          <div className="relative">
            <Sparkles className="w-12 h-12 text-purple-400" />
            <div className="absolute inset-0 bg-purple-400/20 rounded-full blur-xl" />
          </div>
          <h1 className="text-3xl font-bold gradient-text">ExpenseAI</h1>
          <p className="text-gray-400 text-sm">AI-powered expense management</p>
        </div>

        {/* Card */}
        <div className="glass-dark rounded-2xl p-8 border border-purple-500/20">
          {/* Tab toggle */}
          <div className="flex rounded-xl overflow-hidden mb-6 bg-slate-800/60">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`flex-1 py-2.5 text-sm font-medium transition-all ${
                mode === 'login'
                  ? 'bg-purple-600 text-white'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`flex-1 py-2.5 text-sm font-medium transition-all ${
                mode === 'register'
                  ? 'bg-purple-600 text-white'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Register
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Name — register only */}
            {mode === 'register' && (
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  placeholder="Full name"
                  required
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-800/80 border border-slate-600/50 text-white placeholder-gray-500 focus:outline-none focus:border-purple-500 transition-colors"
                />
              </div>
            )}

            {/* Email */}
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="email"
                name="email"
                value={form.email}
                onChange={handleChange}
                placeholder="Email address"
                required
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-800/80 border border-slate-600/50 text-white placeholder-gray-500 focus:outline-none focus:border-purple-500 transition-colors"
              />
            </div>

            {/* Password */}
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                value={form.password}
                onChange={handleChange}
                placeholder="Password"
                required
                className="w-full pl-10 pr-10 py-3 rounded-xl bg-slate-800/80 border border-slate-600/50 text-white placeholder-gray-500 focus:outline-none focus:border-purple-500 transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white transition-colors"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {/* Role — register only */}
            {mode === 'register' && (
              <div>
                <label className="block text-xs text-gray-400 mb-1.5 ml-1">Role</label>
                <div className="flex gap-3">
                  {['employee', 'admin'].map((r) => (
                    <label
                      key={r}
                      className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl border cursor-pointer transition-all text-sm font-medium ${
                        form.role === r
                          ? 'border-purple-500 bg-purple-500/20 text-purple-300'
                          : 'border-slate-600/50 text-gray-400 hover:border-slate-500'
                      }`}
                    >
                      <input
                        type="radio"
                        name="role"
                        value={r}
                        checked={form.role === r}
                        onChange={handleChange}
                        className="sr-only"
                      />
                      {r.charAt(0).toUpperCase() + r.slice(1)}
                    </label>
                  ))}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl gradient-btn text-white font-semibold shadow-lg shadow-purple-500/30 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity mt-2"
            >
              {loading
                ? 'Please wait...'
                : mode === 'login'
                ? 'Sign In'
                : 'Create Account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
