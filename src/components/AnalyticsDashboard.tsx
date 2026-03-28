// src/components/AnalyticsDashboard.tsx
import { useState, useEffect } from 'react'
import { connectorsApi } from '../api/connectors.js'
import StrategyEngine from './StrategyEngine.js'
import EngagementHeatmap from './EngagementHeatmap.js'

export default function AnalyticsDashboard() {
  const [data, setData] = useState<{ summary: any[], history: any[] } | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadData = async () => {
    try {
      const res = await connectorsApi.getAnalytics()
      setData(res)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics')
    } finally {
      setIsLoading(false)
    }
  }

  const handleRefresh = async () => {
    setIsRefreshing(true)
    try {
      await connectorsApi.refreshAnalytics()
      await loadData()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Refresh failed')
    } finally {
      setIsRefreshing(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  if (isLoading) return <div className="p-8 text-center text-slate-400">Loading metrics...</div>

  return (
    <div className="space-y-6">
      <StrategyEngine />
      
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-white">Metric Intelligence</h2>
        <button
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="text-xs px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white transition-colors flex items-center gap-2"
        >
          <span>{isRefreshing ? 'Scraping...' : '🔄 Refresh Metrics'}</span>
        </button>
      </div>

      {/* Summary Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {data?.summary.map((s: any) => (
          <div key={s.platform} className="bg-slate-800 border border-slate-700 rounded-xl p-4">
            <div className="text-[10px] uppercase font-bold text-slate-500 mb-1">{s.platform}</div>
            <div className="grid grid-cols-2 gap-4 mt-2">
              <div>
                <div className="text-2xl font-bold text-white">{s.total_likes}</div>
                <div className="text-[10px] text-slate-400">Total Likes</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-white">{s.total_comments}</div>
                <div className="text-[10px] text-slate-400">Comments</div>
              </div>
            </div>
            <div className="mt-4 pt-4 border-t border-slate-700/50">
              <div className="text-[10px] text-slate-400">Posts tracked: <span className="text-white">{s.total_posts}</span></div>
            </div>
          </div>
        ))}
      </div>

      <EngagementHeatmap history={data?.history || []} />

      {/* Recent Snapshots */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-700 bg-slate-800/80">
          <h3 className="text-sm font-semibold text-slate-300">Historical Benchmarks</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-700 text-slate-500 uppercase tracking-wider">
                <th className="px-4 py-3 font-semibold">Content</th>
                <th className="px-4 py-3 font-semibold text-center">Platform</th>
                <th className="px-4 py-3 font-semibold text-right">Likes</th>
                <th className="px-4 py-3 font-semibold text-right">Shares</th>
                <th className="px-4 py-3 font-semibold text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/50">
              {data?.history.map((h: any) => (
                <tr key={h.id} className="hover:bg-slate-700/30 transition-colors">
                  <td className="px-4 py-3 text-slate-200 max-w-xs truncate">{h.content}</td>
                  <td className="px-4 py-3 text-center">
                    <span className="px-2 py-0.5 rounded bg-slate-700 text-slate-300 uppercase text-[10px]">{h.platform}</span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-blue-400">{h.likes}</td>
                  <td className="px-4 py-3 text-right font-mono text-slate-400">{h.shares}</td>
                  <td className="px-4 py-3 text-right text-slate-500 whitespace-nowrap">
                    {new Date(h.captured_at).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
