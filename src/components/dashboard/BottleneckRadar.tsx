// src/components/dashboard/BottleneckRadar.tsx
interface Bottleneck { task_id: string; title: string; hours_stuck: number; dept_name: string; dept_icon: string; status: string }

export function BottleneckRadar({ bottlenecks }: { bottlenecks: Bottleneck[] }) {
  if (!bottlenecks || bottlenecks.length === 0) {
    return (
      <div className="p-4 rounded-xl bg-muted/60 border border-border/50 flex-1">
        <span className="text-xs text-muted-foreground uppercase tracking-wider">Bottlenecks</span>
        <p className="text-xs text-primary mt-2">No stuck tasks</p>
      </div>
    )
  }
  return (
    <div className="p-4 rounded-xl bg-muted/60 border border-border/50 flex-1 min-w-0">
      <span className="text-xs text-muted-foreground uppercase tracking-wider">Bottlenecks ({bottlenecks.length})</span>
      <ul className="mt-2 space-y-1 max-h-24 overflow-y-auto">
        {bottlenecks.map((b) => (
          <li key={b.task_id} className="flex items-center gap-2 text-xs">
            <span>{b.dept_icon}</span>
            <span className="truncate flex-1 text-foreground/90">{b.title}</span>
            <span className="text-amber-500 tabular-nums shrink-0">{b.hours_stuck}h</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
