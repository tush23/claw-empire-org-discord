// src/components/dashboard/ConnectorStatusBar.tsx
import { useEffect, useState } from 'react'

interface ConnectorInfo { platform: string; health: { status: string } }

const STATUS_COLOR: Record<string, string> = {
  healthy: '#10b981', degraded: '#f59e0b', auth_expired: '#f59e0b',
  error: '#ef4444', disconnected: '#6b7280',
}

export function ConnectorStatusBar() {
  const [connectors, setConnectors] = useState<ConnectorInfo[]>([])

  useEffect(() => {
    fetch('/api/connectors').then((r) => r.json()).then((d) => setConnectors(d.connectors ?? [])).catch(() => {})
  }, [])

  if (connectors.length === 0) return null

  return (
    <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800/60 border border-slate-700/50">
      <span className="text-xs text-slate-400 uppercase tracking-wider shrink-0">Connectors</span>
      <div className="flex flex-wrap gap-2">
        {connectors.map((c) => (
          <span key={c.platform} className="flex items-center gap-1 text-xs">
            <span className="w-2 h-2 rounded-full inline-block" style={{ background: STATUS_COLOR[c.health?.status ?? 'error'] ?? '#6b7280' }} />
            <span className="text-slate-300 capitalize">{c.platform}</span>
          </span>
        ))}
      </div>
    </div>
  )
}
