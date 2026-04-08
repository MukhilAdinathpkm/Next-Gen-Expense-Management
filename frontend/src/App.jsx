import React, { useState } from 'react'
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import Dashboard from './pages/Dashboard'
import Upload from './pages/Upload'
import Results from './pages/Results'
import Login from './pages/Login'
import AdminAnalytics from './pages/AdminAnalytics'
import AdminPolicyRules from './pages/AdminPolicyRules'
import Navigation from './components/Navigation'
import ProtectedRoute from './components/ProtectedRoute'

export default function App() {
  const [analysisData, setAnalysisData] = useState(null)

  return (
    <Router>
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
        <Toaster
          position="top-right"
          toastOptions={{
            style: { background: '#1e293b', color: '#fff', border: '1px solid #7c3aed' },
          }}
        />
        <Routes>
          <Route path="/login" element={<Login />} />

          <Route
            path="/*"
            element={
              <ProtectedRoute>
                <>
                  <Navigation />
                  <Routes>
                    <Route path="/" element={<Dashboard />} />
                    <Route
                      path="/upload"
                      element={
                        <ProtectedRoute requiredRole="employee">
                          <Upload setAnalysisData={setAnalysisData} />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/results"
                      element={
                        <ProtectedRoute requiredRole="employee">
                          <Results data={analysisData} />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/admin/analytics"
                      element={
                        <ProtectedRoute requiredRole="admin">
                          <AdminAnalytics />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/admin/policies"
                      element={
                        <ProtectedRoute requiredRole="admin">
                          <AdminPolicyRules />
                        </ProtectedRoute>
                      }
                    />
                  </Routes>
                </>
              </ProtectedRoute>
            }
          />
        </Routes>
      </div>
    </Router>
  )
}
