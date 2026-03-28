// src/components/org/DepartmentGuide.tsx
interface DeptInfo {
  id: string; slug: string; name: string; icon: string; color: string
  description: string; agents: any[]; activeTasks: number; totalTasks: number
}

export function DepartmentGuide({ dept, onClick }: { dept: DeptInfo; onClick?: () => void }) {
  return (
    <button
      onClick={onClick}
      className="text-left w-full p-4 rounded-xl bg-slate-800/60 border border-slate-700/50 hover:border-slate-500/70 transition-all"
    >
      <div className="flex items-center gap-2 mb-2">
        <span className="text-xl">{dept.icon}</span>
        <span className="font-semibold text-slate-100">{dept.name}</span>
        <span className="ml-auto text-xs text-slate-400">{dept.agents.length} agents</span>
      </div>
      {dept.description && <p className="text-xs text-slate-400 mb-2 line-clamp-2">{dept.description}</p>}
      <div className="flex items-center gap-3 text-xs">
        <span className="text-slate-400">{dept.activeTasks} active</span>
        <span className="text-slate-600">·</span>
        <span className="text-slate-400">{dept.totalTasks} total</span>
        <div className="ml-auto flex gap-1">
          {dept.agents.slice(0, 5).map((a) => (
            <span key={a.id} title={`${a.name} (${a.status})`}
              className={`w-2 h-2 rounded-full ${a.status === 'working' ? 'bg-emerald-400' : a.status === 'break' ? 'bg-amber-400' : 'bg-slate-500'}`}
            />
          ))}
        </div>
      </div>
    </button>
  )
}
