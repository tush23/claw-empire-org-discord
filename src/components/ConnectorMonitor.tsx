// src/components/ConnectorMonitor.tsx
import { useState, useEffect } from 'react'
import { connectorsApi, type InboundEventRow } from '../api/connectors.js'
import { useWebSocket } from '../hooks/useWebSocket.js'

const PLATFORM_ICONS: Record<string, string> = {
  'x': '𝕏',
  'reddit': 'Reddit',
  'google-sheets': 'Sheets',
}

export default function ConnectorMonitor() {
  const [events, setEvents] = useState<InboundEventRow[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { on } = useWebSocket()

  const loadEvents = async () => {
    try {
      const data = await connectorsApi.listEvents()
      setEvents(data)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load events')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    void loadEvents()
  }, [])

  useEffect(() => {
    const unsub1 = on('connector_event', () => { void loadEvents() })
    const unsub2 = on('draft_published', () => { void loadEvents() })
    return () => { unsub1(); unsub2() }
  }, [on])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-muted-foreground text-sm">Loading activity...</div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">Recent Inbound Activity</h3>
        <button
          onClick={loadEvents}
          className="text-[10px] px-2 py-1 rounded bg-muted hover:bg-muted/80 text-foreground transition-colors"
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="text-destructive text-sm bg-destructive/10 border border-destructive/30 rounded-lg p-3">
          {error}
        </div>
      )}

      {events.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground text-sm border border-dashed border-border rounded-xl">
          No recent activity detected
        </div>
      ) : (
        <div className="space-y-2">
          {events.map((event) => (
            <div
              key={`${event.platform}-${event.id}`}
              className="bg-card/40 border border-border/50 rounded-lg p-3 hover:bg-card/60 transition-colors"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[10px] font-bold text-primary uppercase tracking-wider">
                      {PLATFORM_ICONS[event.platform] ?? event.platform}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-foreground">
                      {event.type.replace('_', ' ')}
                    </span>
                    <span className="text-[10px] text-muted-foreground italic">
                      by @{event.author}
                    </span>
                  </div>
                  <p className="text-sm text-foreground line-clamp-2">{event.content}</p>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-muted-foreground whitespace-nowrap">
                    {new Date(event.received_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                  {event.url && (
                    <a
                      href={event.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[10px] text-primary hover:underline block mt-1"
                    >
                      View Original
                    </a>
                  )}
                </div>
              </div>
              {event.task_id && (
                <div className="mt-2 pt-2 border-t border-border/30 flex items-center gap-2">
                  <span className="text-[9px] text-muted-foreground uppercase font-semibold">Linked Task:</span>
                  <span className="text-[10px] text-muted-foreground font-mono truncate">{event.task_id}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
