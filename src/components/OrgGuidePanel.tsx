// src/components/OrgGuidePanel.tsx
import { useEffect, useState, useCallback } from 'react'
import { Wifi, WifiOff, RefreshCw, FolderOpen, Building2, Users, BookOpen, Loader2, Clock } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardContent } from './ui/Card'
import { Badge } from './ui/Badge'
import { Button } from './ui/Button'
import { OnboardingWizard } from './org/OnboardingWizard'
import { getOrgStatus, resyncOrg } from '../api/org'
import type { OrgStatus } from '../api/org'
import { OrgFlowWalkthrough } from './org/OrgFlowWalkthrough'
import { OrgTopologyMap } from './org/OrgTopologyMap'

type Tab = 'flow' | 'map' | 'architecture'

export function OrgGuidePanel() {
  const [status, setStatus] = useState<OrgStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [resyncing, setResyncing] = useState(false)
  const [showWizard, setShowWizard] = useState(false)
  const [tab, setTab] = useState<Tab>('flow')
  const [howItWorks, setHowItWorks] = useState<any>(null)
  const [topology, setTopology] = useState<any>(null)

  const loadStatus = useCallback(async () => {
    try {
      const s = await getOrgStatus()
      setStatus(s)
    } catch {
      setStatus({ connected: false })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadStatus()
    fetch('/api/org/how-it-works').then((r) => r.json()).then(setHowItWorks).catch(() => {})
    fetch('/api/org/topology').then((r) => r.json()).then(setTopology).catch(() => {})
  }, [loadStatus])

  async function handleResync() {
    setResyncing(true)
    try {
      await resyncOrg()
      await loadStatus()
    } finally {
      setResyncing(false)
    }
  }

  const TABS: { key: Tab; label: string }[] = [
    { key: 'flow', label: '⚡ Task Flow' },
    { key: 'map', label: '🗺️ Org Map' },
    { key: 'architecture', label: '🏗️ Architecture' },
  ]

  return (
    <div className="flex flex-col h-full p-6 gap-4">
      {/* Connection status card */}
      {loading ? (
        <div className="flex items-center justify-center h-24">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </div>
      ) : (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                {status?.connected
                  ? <Wifi className="w-5 h-5 text-primary" />
                  : <WifiOff className="w-5 h-5 text-muted-foreground" />
                }
                <div>
                  <CardTitle className="text-sm">
                    {status?.connected ? status.orgName ?? 'Connected' : 'Not Connected'}
                  </CardTitle>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {status?.connected
                      ? status.orgRoot
                      : 'No organization folder linked'
                    }
                  </p>
                </div>
              </div>
              <Badge variant={status?.connected ? 'primary' : 'secondary'}>
                {status?.connected ? 'Live' : 'Offline'}
              </Badge>
            </div>
          </CardHeader>

          {status?.connected && (
            <CardContent className="pb-4">
              <div className="grid grid-cols-3 gap-3 mb-4">
                <div className="flex flex-col items-center p-2 rounded-lg bg-muted/40">
                  <Building2 className="w-4 h-4 text-primary mb-1" />
                  <span className="text-lg font-black text-foreground">{status.departments ?? 0}</span>
                  <span className="text-[10px] text-muted-foreground">Depts</span>
                </div>
                <div className="flex flex-col items-center p-2 rounded-lg bg-muted/40">
                  <Users className="w-4 h-4 text-primary mb-1" />
                  <span className="text-lg font-black text-foreground">{status.agents ?? 0}</span>
                  <span className="text-[10px] text-muted-foreground">Agents</span>
                </div>
                <div className="flex flex-col items-center p-2 rounded-lg bg-muted/40">
                  <BookOpen className="w-4 h-4 text-primary mb-1" />
                  <span className="text-lg font-black text-foreground">{status.knowledgeFiles ?? 0}</span>
                  <span className="text-[10px] text-muted-foreground">Docs</span>
                </div>
              </div>

              {status.syncedAt && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
                  <Clock className="w-3.5 h-3.5" />
                  Last synced: {new Date(status.syncedAt).toLocaleString()}
                </div>
              )}

              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleResync}
                  disabled={resyncing}
                  className="flex-1"
                >
                  {resyncing
                    ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />
                    : <RefreshCw className="w-3.5 h-3.5 mr-1" />
                  }
                  {resyncing ? 'Syncing...' : 'Re-Sync'}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowWizard(true)}
                >
                  <FolderOpen className="w-3.5 h-3.5 mr-1" />
                  Change
                </Button>
              </div>
            </CardContent>
          )}

          {!status?.connected && (
            <CardContent className="pb-4">
              <Button onClick={() => setShowWizard(true)} variant="primary" size="sm" className="w-full">
                <FolderOpen className="w-4 h-4 mr-1" />
                Connect Organization Folder
              </Button>
            </CardContent>
          )}
        </Card>
      )}

      {/* Org guide tabs */}
      <div>
        <h2 className="text-sm font-bold text-foreground mb-1">How the Org Works</h2>
        <p className="text-xs text-muted-foreground mb-3">Understand the autonomous workflow and structure of your org.</p>
        <div className="flex gap-2 mb-3">
          {TABS.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={`px-4 py-2 rounded-lg text-xs font-medium transition-all ${
                tab === t.key ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'
              }`}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="min-h-0 overflow-y-auto">
          {tab === 'flow' && howItWorks && <OrgFlowWalkthrough steps={howItWorks.taskFlow ?? []} />}
          {tab === 'map' && <OrgTopologyMap data={topology} />}
          {tab === 'architecture' && howItWorks && (
            <div className="space-y-3">
              {Object.entries(howItWorks.architecture ?? {}).map(([key, val]) => (
                <div key={key} className="p-3 rounded-lg bg-muted/40 border border-border">
                  <span className="text-xs font-semibold text-foreground capitalize">{key.replace(/([A-Z])/g, ' $1')}</span>
                  <p className="text-xs text-muted-foreground mt-1">{String(val)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Wizard */}
      <OnboardingWizard
        open={showWizard}
        onConnected={() => { setShowWizard(false); loadStatus() }}
      />
    </div>
  )
}
