// src/components/org/DepartmentGuide.tsx
interface DeptInfo {
  id: string; slug: string; name: string; icon: string; color: string
  description: string; agents: any[]; activeTasks: number; totalTasks: number
}

export function DepartmentGuide({ dept, onClick }: { dept: DeptInfo; onClick?: () => void }) {
  return (
    <button
      onClick={onClick}
      className="text-left w-full p-4 rounded-xl bg-card/60 border border-border/50 hover:border-border transition-all"
    >
      <div className="flex items-center gap-2 mb-2">
        <span className="text-xl">{dept.icon}</span>
        <span className="font-semibold text-foreground">{dept.name}</span>
        <span className="ml-auto text-xs text-muted-foreground">{dept.agents.length} agents</span>
      </div>
      {dept.description && <p className="text-xs text-muted-foreground mb-2 line-clamp-2">{dept.description}</p>}
      <div className="flex items-center gap-3 text-xs">
        <span className="text-muted-foreground">{dept.activeTasks} active</span>
        <span className="text-muted-foreground">·</span>
        <span className="text-muted-foreground">{dept.totalTasks} total</span>
        <div className="ml-auto flex gap-1">
          {dept.agents.slice(0, 5).map((a) => (
            <span key={a.id} title={`${a.name} (${a.status})`}
              className={`w-2 h-2 rounded-full ${a.status === 'working' ? 'bg-primary' : a.status === 'break' ? 'bg-amber-400' : 'bg-muted-foreground'}`}
            />
          ))}
        </div>
      </div>
    </button>
  )
}
