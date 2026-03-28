// src/components/org/OrgFlowWalkthrough.tsx
import { useState } from 'react'

interface FlowStep { step: number; title: string; description: string }

const STEP_ICONS = ['📝', '🎯', '🤖', '⚡', '🔀', '✅', '📊']

export function OrgFlowWalkthrough({ steps }: { steps: FlowStep[] }) {
  const [active, setActive] = useState(0)

  return (
    <div className="flex flex-col gap-4">
      {/* Step nav */}
      <div className="flex gap-2 flex-wrap">
        {steps.map((s, i) => (
          <button
            key={s.step}
            onClick={() => setActive(i)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              i === active
                ? 'bg-blue-600 text-white'
                : 'bg-slate-700/60 text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>{STEP_ICONS[i] ?? '•'}</span>
            <span>{s.title}</span>
          </button>
        ))}
      </div>
      {/* Active step detail */}
      {steps[active] && (
        <div className="p-4 rounded-xl bg-blue-950/40 border border-blue-800/40">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-2xl">{STEP_ICONS[active] ?? '•'}</span>
            <span className="font-semibold text-blue-200">Step {steps[active].step}: {steps[active].title}</span>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">{steps[active].description}</p>
          <div className="flex gap-2 mt-3">
            <button onClick={() => setActive((p) => Math.max(0, p - 1))} disabled={active === 0}
              className="px-3 py-1 text-xs rounded bg-slate-700 text-slate-300 disabled:opacity-40">← Prev</button>
            <button onClick={() => setActive((p) => Math.min(steps.length - 1, p + 1))} disabled={active === steps.length - 1}
              className="px-3 py-1 text-xs rounded bg-slate-700 text-slate-300 disabled:opacity-40">Next →</button>
          </div>
        </div>
      )}
    </div>
  )
}
