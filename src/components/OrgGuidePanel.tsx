// src/components/OrgGuidePanel.tsx
import { useEffect, useState } from 'react'
import { OrgFlowWalkthrough } from './org/OrgFlowWalkthrough'
import { OrgTopologyMap } from './org/OrgTopologyMap'

type Tab = 'flow' | 'map' | 'architecture'

export function OrgGuidePanel() {
  const [tab, setTab] = useState<Tab>('flow')
  const [howItWorks, setHowItWorks] = useState<any>(null)
  const [topology, setTopology] = useState<any>(null)

  useEffect(() => {
    fetch('/api/org/how-it-works').then((r) => r.json()).then(setHowItWorks).catch(() => {})
    fetch('/api/org/topology').then((r) => r.json()).then(setTopology).catch(() => {})
  }, [])

  const TABS: { key: Tab; label: string }[] = [
    { key: 'flow', label: '⚡ Task Flow' },
    { key: 'map', label: '🗺️ Org Map' },
    { key: 'architecture', label: '🏗️ Architecture' },
  ]

  return (
    <div className="flex flex-col h-full p-6 gap-4">
      <div>
        <h2 className="text-lg font-bold text-slate-100">How the Org Works</h2>
        <p className="text-xs text-slate-400 mt-0.5">Understand the autonomous workflow and structure of your org.</p>
      </div>
      {/* Tab bar */}
      <div className="flex gap-2">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-4 py-2 rounded-lg text-xs font-medium transition-all ${
              tab === t.key ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-slate-200'
            }`}>
            {t.label}
          </button>
        ))}
      </div>
      {/* Content */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {tab === 'flow' && howItWorks && <OrgFlowWalkthrough steps={howItWorks.taskFlow ?? []} />}
        {tab === 'map' && <OrgTopologyMap data={topology} />}
        {tab === 'architecture' && howItWorks && (
          <div className="space-y-3">
            {Object.entries(howItWorks.architecture ?? {}).map(([key, val]) => (
              <div key={key} className="p-3 rounded-lg bg-slate-800/60 border border-slate-700/50">
                <span className="text-xs font-semibold text-slate-300 capitalize">{key.replace(/([A-Z])/g, ' $1')}</span>
                <p className="text-xs text-slate-400 mt-1">{String(val)}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
