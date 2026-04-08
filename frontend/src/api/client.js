import axios from 'axios'

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Attach JWT token from persisted store on every request
api.interceptors.request.use((config) => {
  try {
    const raw = localStorage.getItem('expense-auth')
    if (raw) {
      const { state } = JSON.parse(raw)
      if (state?.token) {
        config.headers.Authorization = `Bearer ${state.token}`
      }
    }
  } catch {
    // ignore parse errors
  }
  return config
})

export const expenseAPI = {
  uploadFile: (file, config = {}) => {
    const formData = new FormData()
    formData.append('file', file)
    return api.post('/api/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      ...config,
    })
  },
  getResults: () => api.get('/api/results'),
  getSummary: () => api.get('/api/summary'),
  getCategories: () => api.get('/api/categories'),
  downloadReport: (format = 'txt') =>
    api.get('/api/report/download', { params: { format }, responseType: 'blob' }),
  healthCheck: () => api.get('/api/health'),
}

export const authAPI = {
  login: (data) => api.post('/api/auth/login', data),
  register: (data) => api.post('/api/auth/register', data),
  getMe: () => api.get('/api/auth/me'),
}

export const adminAPI = {
  getEmployeeAnalyses: () => api.get('/api/admin/employee-analyses'),
  getEmployeeAnalysis: (employeeId) => api.get(`/api/admin/employee-analyses/${employeeId}`),
  downloadEmployeeReport: (employeeId, format = 'txt') =>
    api.get(`/api/admin/employee-analyses/${employeeId}/report/download`, {
      params: { format },
      responseType: 'blob',
    }),
  getPolicies: () => api.get('/api/admin/policies'),
  uploadPolicy: (file) => {
    const formData = new FormData()
    formData.append('file', file)
    return api.post('/api/admin/policies/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
  selectPolicy: (policyKey) => api.post('/api/admin/policies/select', { policy_key: policyKey }),
  getPolicyFile: (policyKey) => api.get(`/api/admin/policies/${policyKey}/file`, { responseType: 'blob' }),
}

export default api
