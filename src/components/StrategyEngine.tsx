// src/components/StrategyEngine.tsx
import { useState } from 'react'
import { connectorsApi } from '../api/connectors.js'

export default function StrategyEngine() {
  const [isGenerating, setIsGenerating] = useState(false)
  const [lastSummary, setLastSummary] = useState<string | null>(null)

  const handleDeepDive = async () => {
    if (!confirm('This will trigger a high-level agent to research trends and draft 3-5 new posts. Proceed?')) return
    setIsGenerating(true)
    try {
      // In a real app, this would call an API that spawns a special Task
      // For now, we simulate by creating a task directly or calling a mock strategy endpoint
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Strategic Social Media Deep Dive',
          description: 'Analyze current LegalTech trends via search_web and check Analytics Hub performance. Draft 5 high-impact posts.',
          department_id: 'marketing_dept_id', // Needs real ID in prod
          status: 'inbox',
          task_type: 'general',
          workflow_pack_key: 'development'
        })
      })
      if (!res.ok) throw new Error('Failed to spawn strategy task')
      setLastSummary('Strategic task spawned! Agents are now researching and drafting.')
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Deep dive failed')
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <div className="bg-gradient-to-br from-indigo-900/40 to-blue-900/40 border border-indigo-500/30 rounded-xl p-6 shadow-xl">
      <div className="flex items-start justify-between gap-8">
        <div className="flex-1">
          <h2 className="text-xl font-bold text-white mb-2 flex items-center gap-2">
            <span>🧠</span> Strategic Strategy Engine
          </h2>
          <p className="text-sm text-indigo-200 leading-relaxed max-w-2xl">
            Leverage industry-wide intelligence. When triggered, specialized "Scout" agents will crawl the web for trending 
            legal technology topics, analyze your top-performing content, and prepare an optimized content batch for your review.
          </p>
          
          {lastSummary && (
            <div className="mt-4 p-3 rounded-lg bg-green-500/10 border border-green-500/20 text-green-400 text-xs">
              {lastSummary}
            </div>
          )}
        </div>

        <button
          onClick={handleDeepDive}
          disabled={isGenerating}
          className="shrink-0 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold transition-all shadow-lg shadow-indigo-500/20 flex flex-col items-center gap-1"
        >
          <span className="text-2xl">{isGenerating ? '⌛' : '🚀'}</span>
          <span className="text-xs uppercase tracking-tighter">Analyze & Generate</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-8">
        <div className="bg-slate-900/50 rounded-lg p-3 border border-slate-700/50">
          <div className="text-[10px] text-indigo-400 font-bold uppercase mb-1">External Focus</div>
          <div className="text-xs text-slate-300">Scans Google Search, X Trends, and Industry News.</div>
        </div>
        <div className="bg-slate-900/50 rounded-lg p-3 border border-slate-700/50">
          <div className="text-[10px] text-indigo-400 font-bold uppercase mb-1">Internal Memory</div>
          <div className="text-xs text-slate-300">Matches new content to your highest-engagement posts.</div>
        </div>
        <div className="bg-slate-900/50 rounded-lg p-3 border border-slate-700/50">
          <div className="text-[10px] text-indigo-400 font-bold uppercase mb-1">SEO Optimized</div>
          <div className="text-xs text-slate-300">Automatically includes trending keywords and hashtags.</div>
        </div>
      </div>
    </div>
  )
}
