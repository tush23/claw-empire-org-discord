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
    <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-muted/60 border border-border/50">
      <span className="text-xs text-muted-foreground uppercase tracking-wider shrink-0">Connectors</span>
      <div className="flex flex-wrap gap-2">
        {connectors.map((c) => (
          <span key={c.platform} className="flex items-center gap-1 text-xs">
            <span className="w-2 h-2 rounded-full inline-block" style={{ background: STATUS_COLOR[c.health?.status ?? 'error'] ?? '#6b7280' }} />
            <span className="text-foreground/80 capitalize">{c.platform}</span>
          </span>
        ))}
      </div>
    </div>
  )
}
