// src/components/OrgDocsPanel.tsx
import { useEffect, useState } from 'react'

export function OrgDocsPanel() {
  const [docs, setDocs] = useState<{ markdown: string; generatedAt: string } | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/org/docs')
      .then((r) => r.json())
      .then((d) => {
        setDocs(d)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  const handleExport = () => {
    if (!docs) return
    const blob = new Blob([docs.markdown], { type: 'text/markdown' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `org-docs-${new Date().toISOString().slice(0, 10)}.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (loading) return <div className="p-6 text-slate-500">Generating documentation...</div>
  if (!docs) return <div className="p-6 text-red-400">Failed to load documentation</div>

  return (
    <div className="flex flex-col h-full p-6 gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-100">Organization Documentation</h2>
          <p className="text-xs text-slate-400 mt-0.5">Auto-generated snapshot of your autonomous org.</p>
        </div>
        <button
          onClick={handleExport}
          className="px-4 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs font-medium text-slate-300 hover:bg-slate-700 transition-all"
        >
          Export Markdown
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto rounded-xl bg-slate-900/50 border border-slate-800 p-6 font-mono text-sm leading-relaxed text-slate-300 whitespace-pre-wrap">
        {docs.markdown}
      </div>
    </div>
  )
}
