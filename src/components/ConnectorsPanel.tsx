// src/components/ConnectorsPanel.tsx
import { useState, useEffect } from 'react'
import { connectorsApi, type ConnectorInfo } from '../api/connectors.js'
import ConnectorCard from './ConnectorCard.js'
import ConnectorMonitor from './ConnectorMonitor.js'
import DraftApprovalQueue from './DraftApprovalQueue.js'
import AnalyticsDashboard from './AnalyticsDashboard.js'
import { Tabs, TabsList, TabsTrigger, TabsContent } from './ui/Tabs'
import { Plug, ClipboardCheck, Activity, BarChart2 } from 'lucide-react'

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

  return (
    <div className="p-4 space-y-4">
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as Tab)} className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-foreground">Social Media Connectors</h2>
          <TabsList className="bg-muted p-1">
            <TabsTrigger value="connectors" className="gap-2">
              <Plug className="w-4 h-4" />
              Connectors
            </TabsTrigger>
            <TabsTrigger value="drafts" className="gap-2">
              <ClipboardCheck className="w-4 h-4" />
              Drafts
            </TabsTrigger>
            <TabsTrigger value="monitor" className="gap-2">
              <Activity className="w-4 h-4" />
              Monitor
            </TabsTrigger>
            <TabsTrigger value="analytics" className="gap-2">
              <BarChart2 className="w-4 h-4" />
              Analytics
            </TabsTrigger>
          </TabsList>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <div className="text-muted-foreground text-sm">Loading connectors...</div>
          </div>
        ) : error ? (
          <div className="text-destructive text-sm bg-destructive/10 border border-destructive/30 rounded-lg p-4">
            {error}
            <button
              onClick={loadConnectors}
              className="ml-2 text-xs underline hover:text-destructive"
            >
              Retry
            </button>
          </div>
        ) : (
          <>
            <TabsContent value="connectors" className="mt-0">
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
            </TabsContent>

            <TabsContent value="drafts" className="mt-0">
              <DraftApprovalQueue />
            </TabsContent>

            <TabsContent value="monitor" className="mt-0">
              <ConnectorMonitor />
            </TabsContent>

            <TabsContent value="analytics" className="mt-0">
              <AnalyticsDashboard />
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  )
}
