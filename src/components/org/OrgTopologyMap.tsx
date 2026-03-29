// src/components/org/OrgTopologyMap.tsx
import { useState } from 'react'
import { DepartmentGuide } from './DepartmentGuide'

interface TopologyData { departments: any[] }

export function OrgTopologyMap({ data }: { data: TopologyData | null }) {
  const [selected, setSelected] = useState<any | null>(null)

  if (!data) return <div className="text-xs text-muted-foreground">Loading org map…</div>

  return (
    <div className="flex gap-4 h-full">
      {/* Dept grid */}
      <div className="flex-1 grid grid-cols-2 gap-3 content-start">
        {data.departments.map((dept) => (
          <DepartmentGuide
            key={dept.id}
            dept={dept}
            onClick={() => setSelected(selected?.id === dept.id ? null : dept)}
          />
        ))}
      </div>
      {/* Detail panel */}
      {selected && (
        <div className="w-64 shrink-0 p-4 rounded-xl bg-card/80 border border-border/50">
          <div className="flex items-center gap-2 mb-3">
            <span className="text-2xl">{selected.icon}</span>
            <span className="font-semibold text-foreground">{selected.name}</span>
          </div>
          <p className="text-xs text-muted-foreground mb-3">{selected.description}</p>
          <div className="space-y-1">
            <span className="text-[10px] text-muted-foreground uppercase tracking-wider">Agents</span>
            {selected.agents?.map((a: any) => (
              <div key={a.id} className="flex items-center gap-2 text-xs">
                <span className={`w-2 h-2 rounded-full shrink-0 ${a.status === 'working' ? 'bg-primary' : a.status === 'break' ? 'bg-amber-400' : 'bg-muted-foreground'}`} />
                <span className="text-foreground">{a.name}</span>
                <span className="text-muted-foreground capitalize ml-auto">{a.role}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
