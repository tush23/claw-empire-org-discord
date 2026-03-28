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
  const colorClass = score >= 70 ? 'text-primary' : score >= 40 ? 'text-amber-500' : 'text-destructive'
  const label = score >= 70 ? 'Healthy' : score >= 40 ? 'Moderate' : 'At Risk'
  return (
    <div className="flex flex-col items-center gap-1 p-4 rounded-xl bg-muted/60 border border-border/50 min-w-[120px]">
      <span className="text-xs text-muted-foreground uppercase tracking-wider">Org Health</span>
      <span className={`text-4xl font-bold tabular-nums ${colorClass}`}>{score}</span>
      <span className={`text-xs font-medium ${colorClass}`}>{label}</span>
    </div>
  )
}
