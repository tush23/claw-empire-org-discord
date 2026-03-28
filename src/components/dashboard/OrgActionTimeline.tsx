// src/components/dashboard/OrgActionTimeline.tsx
import { useEffect, useState, useCallback } from 'react'
import { useWebSocket } from '../../hooks/useWebSocket'

interface OrgAction {
  id: string; actor_type: string; actor_id: string | null
  action: string; entity_type: string | null; entity_id: string | null; created_at: number
}

const ACTION_ICON: Record<string, string> = {
  task_started: '▶️', task_completed: '✅', task_failed: '❌',
  draft_created: '📝', draft_published: '📣', draft_rejected: '🚫',
  agent_spawned: '🤖', server_started: '🚀', connector_connected: '🔌',
}

export function OrgActionTimeline() {
  const [actions, setActions] = useState<OrgAction[]>([])
  const { on } = useWebSocket()

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/org/actions?limit=20')
      if (res.ok) { const d = await res.json(); setActions(d.actions ?? []) }
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => { void load() }, [load])

  useEffect(() => {
    return on('org_action', () => { void load() })
  }, [on, load])

  return (
    <div className="p-4 rounded-xl bg-muted/60 border border-border/50">
      <span className="text-xs text-muted-foreground uppercase tracking-wider">Live Activity</span>
      <ul className="mt-2 space-y-1.5 max-h-40 overflow-y-auto text-foreground/90">
        {actions.length === 0 && <li className="text-xs text-muted-foreground">No recent activity</li>}
        {actions.map((a) => (
          <li key={a.id} className="flex items-start gap-2 text-xs">
            <span className="shrink-0 mt-0.5">{ACTION_ICON[a.action] ?? '•'}</span>
            <span className="flex-1">
              <span className="text-muted-foreground">{a.actor_type}{a.actor_id ? ` (${a.actor_id.slice(0, 8)})` : ''}</span>
              {' '}{a.action.replace(/_/g, ' ')}
              {a.entity_type ? ` ${a.entity_type}` : ''}
            </span>
            <span className="shrink-0 text-muted-foreground tabular-nums">
              {new Date(a.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
