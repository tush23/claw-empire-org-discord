// src/components/dashboard/VelocityChart.tsx
interface VelocityDay { date: string; completed: number; created: number }

export function VelocityChart({ days }: { days: VelocityDay[] }) {
  if (!days || days.length === 0) return null
  const maxVal = Math.max(...days.map((d) => Math.max(d.completed, d.created)), 1)
  return (
    <div className="p-4 rounded-xl bg-slate-800/60 border border-slate-700/50 flex-1">
      <span className="text-xs text-slate-400 uppercase tracking-wider">7-Day Velocity</span>
      <div className="flex items-end gap-1 h-16 mt-2">
        {days.map((day) => (
          <div key={day.date} className="flex flex-col items-center gap-0.5 flex-1" title={`${day.date}: ${day.completed} done`}>
            <div className="w-full rounded-t bg-emerald-500/70" style={{ height: `${Math.max((day.completed / maxVal) * 52, day.completed > 0 ? 3 : 0)}px` }} />
            <div className="w-full rounded-t bg-blue-400/30" style={{ height: `${Math.max((day.created / maxVal) * 52, day.created > 0 ? 3 : 0)}px` }} />
          </div>
        ))}
      </div>
      <div className="flex gap-3 mt-1">
        <span className="flex items-center gap-1 text-[10px] text-slate-400"><span className="w-2 h-2 rounded bg-emerald-500/70 inline-block" />Done</span>
        <span className="flex items-center gap-1 text-[10px] text-slate-400"><span className="w-2 h-2 rounded bg-blue-400/30 inline-block" />Created</span>
      </div>
    </div>
  )
}
