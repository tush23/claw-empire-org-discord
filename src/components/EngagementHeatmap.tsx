// src/components/EngagementHeatmap.tsx
import { useMemo } from 'react'

interface HeatmapProps {
  history: any[]
}

export default function EngagementHeatmap({ history }: HeatmapProps) {
  // Map engagement levels to colors
  const getColor = (likes: number) => {
    if (likes === 0) return 'bg-slate-800'
    if (likes < 5) return 'bg-blue-900/40'
    if (likes < 20) return 'bg-blue-700/60'
    if (likes < 50) return 'bg-blue-500/80'
    return 'bg-blue-400'
  }

  const grid = useMemo(() => {
    // Show last 28 days (4 weeks)
    const days = 28
    const cells = []
    const now = new Date()
    for (let i = days - 1; i >= 0; i--) {
      const date = new Date(now)
      date.setDate(now.getDate() - i)
      const dateStr = date.toISOString().slice(0, 10)
      
      const dayEngagement = history
        .filter(h => new Date(h.captured_at).toISOString().startsWith(dateStr))
        .reduce((sum, h) => sum + h.likes, 0)
      
      cells.push({ date: dateStr, likes: dayEngagement })
    }
    return cells
  }, [history])

  return (
    <div className="bg-slate-800/30 border border-slate-700/50 rounded-xl p-4">
      <h3 className="text-[10px] uppercase font-bold text-slate-500 mb-3 tracking-widest">28-Day Engagement Heatmap</h3>
      <div className="flex flex-wrap gap-1.5">
        {grid.map(cell => (
          <div
            key={cell.date}
            title={`${cell.date}: ${cell.likes} likes`}
            className={`w-3 h-3 rounded-sm ${getColor(cell.likes)} transition-all hover:scale-125 cursor-help`}
          />
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between text-[9px] text-slate-500">
        <span>Earlier</span>
        <div className="flex gap-1 items-center">
          <span>Less</span>
          <div className="w-2 h-2 rounded-sm bg-slate-800" />
          <div className="w-2 h-2 rounded-sm bg-blue-900/40" />
          <div className="w-2 h-2 rounded-sm bg-blue-500/80" />
          <div className="w-2 h-2 rounded-sm bg-blue-400" />
          <span>More</span>
        </div>
        <span>Today</span>
      </div>
    </div>
  )
}
