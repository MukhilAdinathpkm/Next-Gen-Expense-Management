import React, { useEffect, useMemo, useState } from 'react'
import { Upload, Eye, RefreshCw, Loader, CheckCircle2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { adminAPI } from '../api/client'

export default function AdminPolicyRules() {
  const [policies, setPolicies] = useState([])
  const [activePolicyKey, setActivePolicyKey] = useState('default')
  const [loadingPolicies, setLoadingPolicies] = useState(true)
  const [uploadingPolicy, setUploadingPolicy] = useState(false)
  const [previewKey, setPreviewKey] = useState('')
  const [previewUrl, setPreviewUrl] = useState('')
  const [loadingPreview, setLoadingPreview] = useState(false)

  const selectedPolicy = useMemo(
    () => policies.find((p) => p.key === previewKey) || null,
    [policies, previewKey]
  )

  const revokePreviewUrl = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl)
    }
  }

  const loadPolicies = async () => {
    setLoadingPolicies(true)
    try {
      const response = await adminAPI.getPolicies()
      const payload = response.data?.data || {}
      const items = payload.items || []
      const activeKey = payload.active_policy_key || 'default'
      setPolicies(items)
      setActivePolicyKey(activeKey)
      if (!previewKey && items.length > 0) {
        setPreviewKey(activeKey)
      }
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to load policy files')
    } finally {
      setLoadingPolicies(false)
    }
  }

  const loadPreview = async (policyKey) => {
    if (!policyKey) {
      return
    }

    setLoadingPreview(true)
    try {
      const response = await adminAPI.getPolicyFile(policyKey)
      revokePreviewUrl()
      const blobUrl = URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }))
      setPreviewUrl(blobUrl)
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to load policy preview')
    } finally {
      setLoadingPreview(false)
    }
  }

  const handlePolicyUpload = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) {
      return
    }
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      toast.error('Only PDF policy files are supported')
      return
    }

    try {
      setUploadingPolicy(true)
      const response = await adminAPI.uploadPolicy(file)
      const nextActive = response.data?.data?.active_policy_key || 'default'
      toast.success('Policy uploaded and set as active')
      await loadPolicies()
      setPreviewKey(nextActive)
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to upload policy file')
    } finally {
      setUploadingPolicy(false)
    }
  }

  const handleSetActive = async (policyKey) => {
    try {
      await adminAPI.selectPolicy(policyKey)
      setActivePolicyKey(policyKey)
      toast.success('Active policy updated')
      await loadPolicies()
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to select policy file')
    }
  }

  const handleOpenInNewTab = () => {
    if (!previewUrl) {
      return
    }
    window.open(previewUrl, '_blank', 'noopener,noreferrer')
  }

  useEffect(() => {
    loadPolicies()
    return () => {
      revokePreviewUrl()
    }
  }, [])

  useEffect(() => {
    if (previewKey) {
      loadPreview(previewKey)
    }
  }, [previewKey])

  return (
    <div className="min-h-screen pt-20 pb-20">
      <div className="max-w-7xl mx-auto px-4 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-bold gradient-text">Policy Rules Management</h1>
            <p className="text-gray-300 mt-2">
              Upload, select, and preview the policy PDF used for all new analyses.
            </p>
          </div>
          <button
            onClick={loadPolicies}
            className="flex items-center gap-2 px-4 py-2 rounded-lg glass hover:bg-white/20 transition-all"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
        </div>

        <div className="glass rounded-xl p-4 border border-purple-500/20">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg gradient-btn text-white cursor-pointer w-fit">
              <Upload className="w-4 h-4" />
              {uploadingPolicy ? 'Uploading...' : 'Upload PDF Policy'}
              <input
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                disabled={uploadingPolicy}
                onChange={handlePolicyUpload}
              />
            </label>
            <p className="text-sm text-gray-300">
              Active policy: <span className="text-white font-medium">{activePolicyKey}</span>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="glass rounded-xl p-5 lg:col-span-1">
            <h2 className="text-xl font-semibold mb-4">Available Policies</h2>
            {loadingPolicies ? (
              <div className="flex items-center gap-2 text-gray-300">
                <Loader className="w-4 h-4 animate-spin" /> Loading policies...
              </div>
            ) : policies.length === 0 ? (
              <p className="text-gray-300">No policy files found.</p>
            ) : (
              <div className="space-y-2 max-h-[560px] overflow-auto pr-1">
                {policies.map((policy) => (
                  <div
                    key={policy.key}
                    className={`p-3 rounded-lg border ${
                      previewKey === policy.key
                        ? 'border-purple-500 bg-purple-500/20'
                        : 'border-white/10 bg-white/5'
                    }`}
                  >
                    <button
                      onClick={() => setPreviewKey(policy.key)}
                      className="text-left w-full"
                    >
                      <p className="text-sm font-medium text-white break-all">{policy.name}</p>
                      <p className="text-xs text-gray-400 mt-1">
                        {policy.is_default ? 'Default policy' : `Uploaded: ${policy.uploaded_at || 'Unknown'}`}
                      </p>
                    </button>

                    <div className="flex items-center gap-2 mt-3">
                      {activePolicyKey === policy.key ? (
                        <span className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded bg-green-500/20 text-green-300 border border-green-500/30">
                          <CheckCircle2 className="w-3 h-3" /> Active
                        </span>
                      ) : (
                        <button
                          onClick={() => handleSetActive(policy.key)}
                          className="px-2 py-1 text-xs rounded bg-purple-500/20 text-purple-200 border border-purple-500/30 hover:bg-purple-500/30"
                        >
                          Set Active
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass rounded-xl p-5 lg:col-span-2">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-semibold">Policy Preview</h2>
              <button
                onClick={handleOpenInNewTab}
                disabled={!previewUrl || loadingPreview}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg glass hover:bg-white/20 disabled:opacity-50"
              >
                <Eye className="w-4 h-4" />
                Open In Browser
              </button>
            </div>

            {loadingPreview ? (
              <div className="flex items-center gap-2 text-gray-300">
                <Loader className="w-4 h-4 animate-spin" /> Loading preview...
              </div>
            ) : !previewUrl ? (
              <p className="text-gray-300">Select a policy file to preview.</p>
            ) : (
              <div className="border border-white/10 rounded-lg overflow-hidden bg-white min-h-[640px]">
                <iframe
                  title={`Policy Preview ${selectedPolicy?.name || ''}`}
                  src={previewUrl}
                  className="w-full h-[640px]"
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
