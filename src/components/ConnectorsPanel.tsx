// src/components/ConnectorsPanel.tsx
import { useState, useEffect } from 'react'
import { connectorsApi, type ConnectorInfo } from '../api/connectors.js'
import ConnectorCard from './ConnectorCard.js'
import ConnectorMonitor from './ConnectorMonitor.js'
import DraftApprovalQueue from './DraftApprovalQueue.js'
import AnalyticsDashboard from './AnalyticsDashboard.js'

type Tab = 'connectors' | 'drafts' | 'monitor' | 'analytics'

export default function ConnectorsPanel() {
  const [activeTab, setActiveTab] = useState<Tab>('connectors')
  const [connectors, setConnectors] = useState<ConnectorInfo[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadConnectors = async () => {
    try {
      const data = await connectorsApi.list()
      setConnectors(data)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load connectors')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadConnectors()
  }, [])

  const renderContent = () => {
    if (isLoading) {
      return (
        <div className="flex items-center justify-center py-12">
          <div className="text-slate-400 text-sm">Loading connectors...</div>
        </div>
      )
    }

    if (error) {
      return (
        <div className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-lg p-4">
          {error}
          <button
            onClick={loadConnectors}
            className="ml-2 text-xs underline hover:text-red-300"
          >
            Retry
          </button>
        </div>
      )
    }

    switch (activeTab) {
      case 'connectors':
        return (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(['x', 'reddit', 'google-sheets', 'instagram', 'linkedin', 'research'] as const).map((platform) => {
              const info = connectors.find((c) => c.platform === platform) ?? {
                platform,
                status: 'disconnected' as const,
              }
              return (
                <ConnectorCard
                  key={platform}
                  platform={platform}
                  info={info}
                  onStatusChange={loadConnectors}
                />
              )
            })}
          </div>
        )

      case 'drafts':
        return <DraftApprovalQueue />

      case 'monitor':
        return <ConnectorMonitor />
      case 'analytics':
        return <AnalyticsDashboard />
      default:

        return null
    }
  }

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-white">Social Media Connectors</h2>
        <div className="flex items-center gap-1 bg-slate-700/50 rounded-lg p-1">
          <button
            onClick={() => setActiveTab('connectors')}
            className={`text-xs px-3 py-1.5 rounded-md transition-colors ${
              activeTab === 'connectors'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-white hover:bg-slate-600/50'
            }`}
          >
            Connectors
          </button>
          <button
            onClick={() => setActiveTab('drafts')}
            className={`text-xs px-3 py-1.5 rounded-md transition-colors ${
              activeTab === 'drafts'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-white hover:bg-slate-600/50'
            }`}
          >
            Drafts
          </button>
          <button
            onClick={() => setActiveTab('monitor')}
            className={`text-xs px-3 py-1.5 rounded-md transition-colors ${
              activeTab === 'monitor'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-white hover:bg-slate-600/50'
            }`
            }
            >
            Monitor
            </button>
            <button
            onClick={() => setActiveTab('analytics')}
            className={`px-4 py-2 text-xs font-medium rounded-lg transition-all ${activeTab === 'analytics'
              ? 'bg-blue-600 text-white'
              : 'text-slate-400 hover:text-white hover:bg-slate-600/50'
            }`
            }
            >
            Analytics
            </button>
            </div>

      </div>

      {renderContent()}
    </div>
  )
}
