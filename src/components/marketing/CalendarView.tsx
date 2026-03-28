import React, { useState, useEffect } from 'react';
import { CheckCircle, RefreshCw } from 'lucide-react';
import { api } from '../../api';

interface CalendarEntry {
  id: string;
  date: string;
  platform: string;
  brief: string;
  agent_id?: string | null;
  status: string;
}

export const CalendarView = () => {
  const [entries, setEntries] = useState<CalendarEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get<{ rows: CalendarEntry[] }>('/marketing/calendar').then((res) => {
      setEntries(res.rows || []);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-8 text-slate-500 flex items-center gap-2"><RefreshCw className="animate-spin" size={16} /> Loading Calendar...</div>;

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold text-white">Content Calendar</h3>
      </div>
      <div className="bg-slate-800/50 rounded-xl border border-slate-700 overflow-hidden shadow-xl">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-800 text-slate-400 font-medium border-b border-slate-700">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Platform</th>
              <th className="px-4 py-3">Brief</th>
              <th className="px-4 py-3">Agent</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-700/50">
            {entries.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500 italic">No calendar entries found locally.</td></tr>
            ) : entries.map((entry) => (
              <tr key={entry.id} className="hover:bg-slate-700/30 transition-colors">
                <td className="px-4 py-3 font-mono text-xs">{entry.date}</td>
                <td className="px-4 py-3"><span className="uppercase text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-900/50 text-indigo-300 border border-indigo-700/50">{entry.platform}</span></td>
                <td className="px-4 py-3 text-slate-300 max-w-xs truncate">{entry.brief}</td>
                <td className="px-4 py-3 text-slate-400">{entry.agent_id || 'Auto'}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                    entry.status === 'pending' ? 'bg-amber-900/30 text-amber-300 border-amber-700/50' : 
                    entry.status === 'completed' ? 'bg-emerald-900/30 text-emerald-300 border-emerald-700/50' :
                    'bg-slate-700 text-slate-300 border-slate-600'
                  }`}>
                    {entry.status === 'completed' && <CheckCircle size={10} />}
                    {entry.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
