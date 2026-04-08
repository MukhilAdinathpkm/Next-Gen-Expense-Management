import React, { useEffect, useMemo, useState } from 'react'
import { Users, FileText, Download, RefreshCw, Loader } from 'lucide-react'
import {
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'
import toast from 'react-hot-toast'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import DataOrbit from '../components/3D/DataOrbit'
import { adminAPI } from '../api/client'

export default function AdminAnalytics() {
  const [employees, setEmployees] = useState([])
  const [loadingEmployees, setLoadingEmployees] = useState(true)
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('')
  const [analysisData, setAnalysisData] = useState(null)
  const [loadingAnalysis, setLoadingAnalysis] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [downloadFormat, setDownloadFormat] = useState('txt')
  const [activeTab, setActiveTab] = useState('overview')

  const loadEmployees = async () => {
    setLoadingEmployees(true)
    try {
      const response = await adminAPI.getEmployeeAnalyses()
      const list = response.data?.data || []
      setEmployees(list)

      if (!selectedEmployeeId && list.length > 0) {
        setSelectedEmployeeId(list[0].employee_id)
      }
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to load employee analyses')
    } finally {
      setLoadingEmployees(false)
    }
  }

  const loadSelectedEmployeeAnalysis = async (employeeId) => {
    if (!employeeId) {
      setAnalysisData(null)
      return
    }

    setLoadingAnalysis(true)
    try {
      const response = await adminAPI.getEmployeeAnalysis(employeeId)
      setAnalysisData(response.data?.data || null)
    } catch (error) {
      if (error.response?.status === 404) {
        setAnalysisData(null)
        toast.error('No analysis available for this employee', { id: 'admin-no-analysis' })
      } else {
        toast.error(error.response?.data?.detail || 'Failed to load selected employee analysis')
      }
    } finally {
      setLoadingAnalysis(false)
    }
  }

  useEffect(() => {
    loadEmployees()
  }, [])

  useEffect(() => {
    setActiveTab('overview')
    loadSelectedEmployeeAnalysis(selectedEmployeeId)
  }, [selectedEmployeeId])

  const handleDownloadReport = async () => {
    if (!selectedEmployeeId) {
      return
    }

    try {
      setDownloading(true)
      const response = await adminAPI.downloadEmployeeReport(selectedEmployeeId, downloadFormat)
      const blobUrl = window.URL.createObjectURL(new Blob([response.data]))
      const link = document.createElement('a')
      link.href = blobUrl
      link.setAttribute('download', `employee-${selectedEmployeeId}-expense-analysis-report.${downloadFormat}`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(blobUrl)
      toast.success('Employee report downloaded')
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to download employee report')
    } finally {
      setDownloading(false)
    }
  }

  const analysis = analysisData?.analysis || null
  const reportText = analysis?.report || 'No report text found.'

  const normalizedExpenses = useMemo(() => {
    if (!analysis) {
      return []
    }

    if (Array.isArray(analysis?.categorized)) {
      return analysis.categorized
    }

    if (Array.isArray(analysis?.categorized?.expenses)) {
      return analysis.categorized.expenses
    }

    return []
  }, [analysis])

  const normalizedRows = useMemo(
    () =>
      normalizedExpenses.map((item) => {
        const amount = Number(item.Amount ?? item.amount ?? 0) || 0
        const category =
          item['Expense Category'] || item.category || item.Category || 'Other'
        const dateValue = item['Transaction Date'] || item.date || null

        return {
          amount,
          category,
          date: dateValue,
        }
      }),
    [normalizedExpenses]
  )

  const totalExpenses = normalizedRows.reduce((sum, row) => sum + row.amount, 0)

  const categoriesMap = normalizedRows.reduce((acc, row) => {
    acc[row.category] = (acc[row.category] || 0) + row.amount
    return acc
  }, {})

  const colorPalette = ['#a855f7', '#ec4899', '#f43f5e', '#06b6d4', '#8b5cf6', '#22c55e', '#f59e0b']

  const categoriesData = Object.entries(categoriesMap)
    .sort((a, b) => b[1] - a[1])
    .map(([name, value], index) => ({
      name,
      value,
      fill: colorPalette[index % colorPalette.length],
    }))

  const trendMap = normalizedRows.reduce((acc, row) => {
    if (!row.date) {
      return acc
    }

    const parsedDate = new Date(row.date)
    if (Number.isNaN(parsedDate.getTime())) {
      return acc
    }

    const month = parsedDate.toLocaleString('en-US', { month: 'short' })
    const monthIndex = parsedDate.getMonth()

    if (!acc[month]) {
      acc[month] = { month, monthIndex, expenses: 0 }
    }

    acc[month].expenses += row.amount
    return acc
  }, {})

  const trendData = Object.values(trendMap).sort((a, b) => a.monthIndex - b.monthIndex)
  const averageMonthly = trendData.length > 0 ? totalExpenses / trendData.length : 0
  const topCategory = categoriesData[0]
  const personalCount = normalizedExpenses.filter(
    (item) => item.Is_Personal === true || item.is_personal === true
  ).length
  const complianceScore = normalizedExpenses.length
    ? Math.max(
        0,
        Math.round(
          ((normalizedExpenses.length - personalCount) / normalizedExpenses.length) * 100
        )
      )
    : 0

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'categories', label: 'Categories' },
    { id: 'trends', label: 'Trends' },
    { id: 'report', label: 'Report' },
  ]

  return (
    <div className="min-h-screen pt-20 pb-20">
      <div className="max-w-7xl mx-auto px-4 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-bold gradient-text">Employee Analytics</h1>
            <p className="text-gray-300 mt-2">Admin-only flow to review employee analyses and reports.</p>
          </div>
          <button
            onClick={loadEmployees}
            className="flex items-center gap-2 px-4 py-2 rounded-lg glass hover:bg-white/20 transition-all"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="glass rounded-xl p-5 lg:col-span-1">
            <div className="flex items-center gap-2 mb-4">
              <Users className="w-5 h-5 text-purple-300" />
              <h2 className="text-xl font-semibold">Employees</h2>
            </div>

            {loadingEmployees ? (
              <div className="flex items-center gap-2 text-gray-300">
                <Loader className="w-4 h-4 animate-spin" /> Loading employees...
              </div>
            ) : employees.length === 0 ? (
              <p className="text-gray-300">No employees found.</p>
            ) : (
              <div className="space-y-2 max-h-[520px] overflow-auto pr-1">
                {employees.map((emp) => (
                  <button
                    key={emp.employee_id}
                    onClick={() => setSelectedEmployeeId(emp.employee_id)}
                    className={`w-full text-left p-3 rounded-lg border transition-all ${
                      selectedEmployeeId === emp.employee_id
                        ? 'border-purple-500 bg-purple-500/20'
                        : 'border-white/10 hover:border-white/30 bg-white/5'
                    }`}
                  >
                    <p className="font-medium text-white">{emp.name}</p>
                    <p className="text-xs text-gray-400">{emp.email}</p>
                    <p className="text-xs mt-1 text-purple-300">
                      {emp.has_analysis
                        ? `Analysis ready • ${emp.total_transactions} transactions`
                        : 'No analysis yet'}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="glass rounded-xl p-5 lg:col-span-2">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-purple-300" />
                <h2 className="text-xl font-semibold">Selected Employee Analysis</h2>
              </div>
              <button
                disabled={!analysisData || downloading}
                onClick={handleDownloadReport}
                className="flex items-center gap-2 px-4 py-2 rounded-lg gradient-btn text-white disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                {downloading ? 'Downloading...' : `Download (${downloadFormat.toUpperCase()})`}
              </button>
            </div>
            <div className="mb-4">
              <select
                value={downloadFormat}
                onChange={(e) => setDownloadFormat(e.target.value)}
                className="px-3 py-2 rounded-lg bg-slate-800/80 border border-slate-600/50 text-white"
              >
                <option value="txt">TXT</option>
                <option value="pdf">PDF</option>
                <option value="docx">DOCX</option>
              </select>
            </div>

            {loadingAnalysis ? (
              <div className="flex items-center gap-2 text-gray-300">
                <Loader className="w-4 h-4 animate-spin" /> Loading analysis...
              </div>
            ) : !analysisData ? (
              <p className="text-gray-300">No analysis data for the selected employee.</p>
            ) : (
              <>
                <div className="rounded-lg bg-white/5 p-4 border border-white/10 mb-6">
                  <p className="text-sm text-gray-400">Employee</p>
                  <p className="font-medium text-white">{analysisData.employee?.name}</p>
                  <p className="text-xs text-gray-400">{analysisData.employee?.email}</p>
                  <p className="text-xs text-purple-300 mt-2">
                    Policy used: {analysis?.policy_file || 'Unknown'}
                  </p>
                </div>

                <div className="glass rounded-2xl p-6 mb-6 h-80 neon-box">
                  <h3 className="text-xl font-bold mb-3">3D Data Visualization</h3>
                  <DataOrbit categories={categoriesData} />
                </div>

                <div className="flex gap-2 mb-6 p-1 glass rounded-lg w-fit">
                  {tabs.map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className={`px-5 py-2 rounded-lg transition-all ${
                        activeTab === tab.id ? 'bg-purple-500/30 text-white' : 'text-gray-300 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-6">
                  {activeTab === 'overview' && (
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                      {[
                        {
                          label: 'Total Expenses',
                          value: `$${totalExpenses.toLocaleString()}`,
                          change: `${normalizedExpenses.length} transactions`,
                        },
                        {
                          label: 'Average Monthly',
                          value: `$${Math.round(averageMonthly).toLocaleString()}`,
                          change: `${trendData.length || 0} active months`,
                        },
                        {
                          label: 'Top Category',
                          value: topCategory?.name || 'N/A',
                          change: topCategory ? `$${topCategory.value.toLocaleString()}` : 'No data',
                        },
                        {
                          label: 'Compliance Score',
                          value: `${complianceScore}%`,
                          change: personalCount > 0 ? `${personalCount} personal-flag expenses` : 'No personal flags',
                        },
                      ].map((item, idx) => (
                        <div key={idx} className="glass rounded-xl p-5 neon-box">
                          <p className="text-gray-400 text-sm mb-2">{item.label}</p>
                          <p className="text-2xl font-bold mb-2">{item.value}</p>
                          <p className="text-sm text-green-400">{item.change}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeTab === 'categories' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      <div className="glass rounded-xl p-6 neon-box">
                        <h3 className="text-xl font-bold mb-5">Expenses by Category</h3>
                        <ResponsiveContainer width="100%" height={300}>
                          <PieChart>
                            <Pie
                              data={categoriesData}
                              cx="50%"
                              cy="50%"
                              labelLine={false}
                              label={({ name, value }) => `${name}: $${value}`}
                              outerRadius={80}
                              fill="#8884d8"
                              dataKey="value"
                            >
                              {categoriesData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.fill} />
                              ))}
                            </Pie>
                            <Tooltip formatter={(value) => `$${value}`} />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>

                      <div className="glass rounded-xl p-6 neon-box">
                        <h3 className="text-xl font-bold mb-5">Category Breakdown</h3>
                        <div className="space-y-3">
                          {categoriesData.map((item, idx) => (
                            <div key={idx} className="flex items-center justify-between">
                              <div className="flex items-center gap-3 flex-1">
                                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.fill }} />
                                <span className="text-gray-300">{item.name}</span>
                              </div>
                              <span className="font-semibold">${item.value}</span>
                              <span className="text-gray-400 text-sm ml-4">
                                {totalExpenses > 0 ? ((item.value / totalExpenses) * 100).toFixed(1) : '0.0'}%
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {activeTab === 'trends' && (
                    <div className="glass rounded-xl p-6 neon-box">
                      <h3 className="text-xl font-bold mb-5">Spending Trends</h3>
                      <ResponsiveContainer width="100%" height={380}>
                        <LineChart data={trendData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                          <XAxis stroke="rgba(255,255,255,0.5)" dataKey="month" />
                          <YAxis stroke="rgba(255,255,255,0.5)" />
                          <Tooltip
                            contentStyle={{
                              background: 'rgba(0,0,0,0.8)',
                              border: '1px solid rgba(255,255,255,0.2)',
                            }}
                            formatter={(value) => `$${value}`}
                          />
                          <Legend />
                          <Line
                            type="monotone"
                            dataKey="expenses"
                            stroke="#a855f7"
                            strokeWidth={3}
                            dot={{ fill: '#ec4899', r: 6 }}
                            activeDot={{ r: 8 }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  )}

                  {activeTab === 'report' && (
                    <div className="glass rounded-xl p-6 neon-box">
                      <h3 className="text-xl font-bold mb-5">AI-Generated Report</h3>
                      <div className="bg-white/5 rounded-lg p-5 border border-white/10">
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm]}
                          components={{
                            h1: ({ children }) => <h1 className="text-xl font-bold text-white mb-3 mt-5">{children}</h1>,
                            h2: ({ children }) => <h2 className="text-lg font-bold text-purple-300 mb-2 mt-4">{children}</h2>,
                            h3: ({ children }) => <h3 className="text-base font-semibold text-purple-200 mb-2 mt-3">{children}</h3>,
                            p: ({ children }) => <p className="text-gray-300 leading-relaxed mb-2">{children}</p>,
                            strong: ({ children }) => <strong className="text-white font-semibold">{children}</strong>,
                            ul: ({ children }) => <ul className="list-disc list-inside text-gray-300 space-y-1 mb-2 ml-2">{children}</ul>,
                            ol: ({ children }) => <ol className="list-decimal list-inside text-gray-300 space-y-1 mb-2 ml-2">{children}</ol>,
                            li: ({ children }) => <li className="text-gray-300 leading-relaxed">{children}</li>,
                            table: ({ children }) => (
                              <div className="overflow-x-auto my-3">
                                <table className="w-full text-sm border-collapse">{children}</table>
                              </div>
                            ),
                            thead: ({ children }) => <thead className="bg-purple-500/20">{children}</thead>,
                            th: ({ children }) => <th className="text-left text-purple-200 font-semibold px-2 py-1.5 border border-white/10">{children}</th>,
                            td: ({ children }) => <td className="text-gray-300 px-2 py-1.5 border border-white/10">{children}</td>,
                            tr: ({ children }) => <tr className="hover:bg-white/5 transition-colors">{children}</tr>,
                            hr: () => <hr className="border-white/10 my-3" />,
                            code: ({ children }) => <code className="bg-white/10 text-purple-200 px-1 rounded text-xs">{children}</code>,
                          }}
                        >
                          {reportText}
                        </ReactMarkdown>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
