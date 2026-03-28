// src/components/dashboard/OrgHealthScore.tsx
interface OrgHealthScoreProps {
  completionRate: number
  agentUtilization: number
  pendingBottlenecks: number
  pendingDrafts: number
}

export function OrgHealthScore({ completionRate, agentUtilization, pendingBottlenecks, pendingDrafts }: OrgHealthScoreProps) {
  const bottleneckPenalty = Math.min(pendingBottlenecks * 5, 20)
  const draftPenalty = Math.min(pendingDrafts * 2, 10)
  const score = Math.max(0, Math.round((completionRate + agentUtilization) / 2 - bottleneckPenalty - draftPenalty))
  const color = score >= 70 ? '#10b981' : score >= 40 ? '#f59e0b' : '#ef4444'
  const label = score >= 70 ? 'Healthy' : score >= 40 ? 'Moderate' : 'At Risk'
  return (
    <div className="flex flex-col items-center gap-1 p-4 rounded-xl bg-slate-800/60 border border-slate-700/50 min-w-[120px]">
      <span className="text-xs text-slate-400 uppercase tracking-wider">Org Health</span>
      <span className="text-4xl font-bold tabular-nums" style={{ color }}>{score}</span>
      <span className="text-xs font-medium" style={{ color }}>{label}</span>
    </div>
  )
}
