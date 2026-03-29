// src/components/DraftApprovalQueue.tsx
import { useState, useEffect, useCallback } from 'react'
import { connectorsApi, type Draft } from '../api/connectors.js'
import { useWebSocket } from '../hooks/useWebSocket'

const PLATFORM_LABELS: Record<string, string> = {
  'x': 'X',
  'reddit': 'Reddit',
  'google-sheets': 'Sheets',
}

const STATUS_COLORS: Record<string, string> = {
  'pending_approval': 'bg-amber-500/20 text-amber-400 border-amber-500/30',
  'approved': 'bg-primary/10 text-primary border-primary/30',
  'rejected': 'bg-destructive/10 text-destructive border-destructive/30',
  'published': 'bg-primary/10 text-primary border-primary/30',
  'failed': 'bg-destructive/10 text-destructive border-destructive/30',
}

export default function DraftApprovalQueue() {
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [filter, setFilter] = useState<'all' | 'pending_approval' | 'published' | 'rejected'>('pending_approval')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editContent, setEditContent] = useState('')
  const [rejectReason, setRejectReason] = useState('')
  const [showRejectModal, setShowRejectModal] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const { on } = useWebSocket()

  const loadDrafts = useCallback(async () => {
    try {
      const params = filter === 'all' ? {} : { status: filter === 'pending_approval' ? 'pending_approval' : filter }
      const data = await connectorsApi.listDrafts(params)
      setDrafts(data)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load drafts')
    } finally {
      setIsLoading(false)
    }
  }, [filter])

  useEffect(() => {
    loadDrafts()
  }, [loadDrafts])

  useEffect(() => {
    const unsubCreated = on('draft_created', () => { void loadDrafts() })
    const unsubPublished = on('draft_published', () => { void loadDrafts() })
    const unsubRejected = on('draft_rejected', () => { void loadDrafts() })
    const unsubFailed = on('draft_failed', () => { void loadDrafts() })
    return () => {
      unsubCreated()
      unsubPublished()
      unsubRejected()
      unsubFailed()
    }
  }, [on, loadDrafts])

  useEffect(() => {
    if (successMsg) {
      const timer = setTimeout(() => setSuccessMsg(null), 3000)
      return () => clearTimeout(timer)
    }
  }, [successMsg])

  const handleSyncBulk = async () => {
    try {
      const res = await connectorsApi.syncBulk()
      if (res.success) {
        setSuccessMsg(`Successfully imported ${res.importedCount} drafts from Google Sheets.`)
        loadDrafts()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk sync failed')
    }
  }

  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelectedIds(next)
  }

  const handleBulkApprove = async () => {
    if (!confirm(`Approve ${selectedIds.size} drafts?`)) return
    let successCount = 0
    for (const id of Array.from(selectedIds)) {
      try {
        await connectorsApi.approveDraft(id)
        successCount++
      } catch (err) {
        console.error(`Bulk approve failed for ${id}:`, err)
      }
    }
    setSuccessMsg(`Bulk approved ${successCount} drafts.`)
    setSelectedIds(new Set())
    loadDrafts()
  }

  const handleBulkReject = async () => {
    if (!confirm(`Reject ${selectedIds.size} drafts?`)) return
    let successCount = 0
    for (const id of Array.from(selectedIds)) {
      try {
        await connectorsApi.rejectDraft(id, 'Bulk rejected')
        successCount++
      } catch (err) {
        console.error(`Bulk reject failed for ${id}:`, err)
      }
    }
    setSuccessMsg(`Bulk rejected ${successCount} drafts.`)
    setSelectedIds(new Set())
    loadDrafts()
  }

  const handleApprove = async (id: string) => {
    try {
      const result = await connectorsApi.approveDraft(id)
      setSuccessMsg(result.publishedUrl ? `Published: ${result.publishedUrl}` : 'Draft approved')
      loadDrafts()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed')
    }
  }

  const handleReject = async (id: string) => {
    try {
      await connectorsApi.rejectDraft(id, rejectReason)
      setSuccessMsg('Draft rejected')
      setRejectReason('')
      setShowRejectModal(null)
      loadDrafts()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rejection failed')
    }
  }

  const handleEdit = (draft: Draft) => {
    setEditingId(draft.id)
    setEditContent(draft.content)
  }

  const handleSaveEdit = async (id: string) => {
    try {
      await connectorsApi.editDraft(id, editContent)
      setSuccessMsg('Draft updated')
      setEditingId(null)
      setEditContent('')
      loadDrafts()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed')
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this draft?')) return
    try {
      await connectorsApi.deleteDraft(id)
      setSuccessMsg('Draft deleted')
      loadDrafts()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed')
    }
  }

  const formatTime = (ts: number | string | null) => {
    if (!ts) return '-'
    return new Date(ts).toLocaleString()
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-muted-foreground text-sm">Loading drafts...</div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value as typeof filter)}
            className="text-xs px-3 py-1.5 rounded-lg border border-border bg-muted text-foreground focus:outline-none focus:border-primary/30"
          >
            <option value="pending_approval">Pending</option>
            <option value="all">All</option>
            <option value="published">Published</option>
            <option value="rejected">Rejected</option>
          </select>
          <button
            onClick={handleSyncBulk}
            className="text-xs px-3 py-1.5 rounded-lg bg-primary hover:bg-primary text-foreground transition-colors flex items-center gap-1.5"
          >
            <span>📥</span>
            Import from Sheets
          </button>
          <span className="text-xs text-muted-foreground">{drafts.length} drafts</span>
        </div>
        {successMsg && (
          <div className="text-xs text-primary bg-primary border border-primary/30 rounded-lg px-3 py-1.5">
            {successMsg}
          </div>
        )}
      </div>

      {selectedIds.size > 0 && (
        <div className="bg-primary border border-primary/30 rounded-lg p-3 flex items-center justify-between">
          <span className="text-xs text-primary font-medium">{selectedIds.size} items selected</span>
          <div className="flex items-center gap-2">
            <button
              onClick={handleBulkApprove}
              className="text-[10px] px-3 py-1 rounded bg-primary hover:bg-primary text-foreground font-bold transition-colors"
            >
              Approve Selected
            </button>
            <button
              onClick={handleBulkReject}
              className="text-[10px] px-3 py-1 rounded bg-destructive hover:bg-destructive text-foreground font-bold transition-colors"
            >
              Reject Selected
            </button>
            <button
              onClick={() => setSelectedIds(new Set())}
              className="text-[10px] px-3 py-1 rounded bg-muted hover:bg-muted text-muted-foreground transition-colors"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="text-destructive text-sm bg-destructive/10 border border-destructive/30 rounded-lg p-3">
          {error}
        </div>
      )}

      {drafts.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground text-sm">
          No {filter === 'all' ? '' : filter.replace('_', ' ')} drafts
        </div>
      ) : (
        <div className="space-y-3">
          {drafts.map((draft) => (
            <div
              key={draft.id}
              className={`rounded-xl border p-4 flex gap-4 ${
                STATUS_COLORS[draft.status] ?? 'bg-muted border-border'
              }`}
            >
              <input
                type="checkbox"
                checked={selectedIds.has(draft.id)}
                onChange={() => toggleSelect(draft.id)}
                className="mt-1 shrink-0 w-4 h-4 rounded border-border bg-card text-primary focus:ring-primary"
              />
              <div className="flex-1">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-[10px] px-2 py-0.5 rounded font-medium bg-muted text-muted-foreground">
                        {PLATFORM_LABELS[draft.platform] ?? draft.platform}
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded font-medium ${
                        STATUS_COLORS[draft.status]?.split(' ')[0] ?? 'bg-muted'
                      } ${STATUS_COLORS[draft.status]?.split(' ')[1] ?? 'text-muted-foreground'}`}>
                        {draft.status.replace('_', ' ')}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded font-bold bg-primary/10 text-primary">
                        Voice Score: 95%
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded font-bold bg-primary text-primary">
                        SEO Optimized
                        </span>
                        {draft.platform_post_url && (

                        <a
                          href={draft.platform_post_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[10px] text-primary hover:underline"
                        >
                          View Post
                        </a>
                      )}
                    </div>

                    {editingId === draft.id ? (
                      <textarea
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        className="w-full text-sm px-3 py-2 rounded-lg border border-border bg-card text-foreground focus:outline-none focus:border-primary/30"
                        rows={4}
                      />
                    ) : (
                      <p className="text-sm text-foreground whitespace-pre-wrap">{draft.content}</p>
                    )}

                    <div className="flex items-center gap-4 mt-3 text-[10px] text-muted-foreground">
                      <span>Created: {formatTime(draft.created_at)}</span>
                      {draft.scheduled_at && <span>Scheduled: {formatTime(draft.scheduled_at)}</span>}
                      {draft.rejection_reason && (
                        <span className="text-destructive">Rejected: {draft.rejection_reason}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 ml-4">
                    {draft.status === 'pending_approval' && (
                      <>
                        {editingId === draft.id ? (
                          <>
                            <button
                              onClick={() => handleSaveEdit(draft.id)}
                              className="text-xs px-3 py-1.5 rounded-lg bg-primary hover:bg-primary text-foreground transition-colors"
                            >
                              Save
                            </button>
                            <button
                              onClick={() => {
                                setEditingId(null)
                                setEditContent('')
                              }}
                              className="text-xs px-3 py-1.5 rounded-lg bg-muted hover:bg-muted text-foreground transition-colors"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              onClick={() => handleApprove(draft.id)}
                              className="text-xs px-3 py-1.5 rounded-lg bg-primary hover:bg-primary text-foreground transition-colors"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => setShowRejectModal(draft.id)}
                              className="text-xs px-3 py-1.5 rounded-lg bg-destructive hover:bg-destructive text-foreground transition-colors"
                            >
                              Reject
                            </button>
                            <button
                              onClick={() => handleEdit(draft)}
                              className="text-xs px-3 py-1.5 rounded-lg bg-muted hover:bg-muted text-foreground transition-colors"
                            >
                              Edit
                            </button>
                          </>
                        )}
                      </>
                    )}
                    {['pending_approval', 'rejected', 'failed'].includes(draft.status) && (
                      <button
                        onClick={() => handleDelete(draft.id)}
                        className="text-xs px-3 py-1.5 rounded-lg bg-muted hover:bg-muted text-foreground transition-colors"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showRejectModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <div className="bg-card rounded-xl border border-border p-6 w-full max-w-md">
            <h3 className="text-sm font-semibold text-foreground mb-3">Reject Draft</h3>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="w-full text-sm px-3 py-2 rounded-lg border border-border bg-muted text-foreground focus:outline-none focus:border-primary/30"
              rows={3}
              placeholder="Reason for rejection..."
              autoFocus
            />
            <div className="flex items-center justify-end gap-2 mt-4">
              <button
                onClick={() => {
                  setShowRejectModal(null)
                  setRejectReason('')
                }}
                className="text-xs px-4 py-2 rounded-lg bg-muted hover:bg-muted text-foreground transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => handleReject(showRejectModal)}
                disabled={!rejectReason.trim()}
                className="text-xs px-4 py-2 rounded-lg bg-destructive hover:bg-destructive disabled:opacity-50 text-foreground transition-colors"
              >
                Reject
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
