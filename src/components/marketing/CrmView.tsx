import React, { useState, useEffect } from 'react';
import { RefreshCw } from 'lucide-react';
import { api } from '../../api';

interface LeadEntry {
  id: string;
  handle: string;
  platform: string;
  timestamp: string;
  score: number;
  content: string;
  status: string;
}

export const CrmView = () => {
  const [leads, setLeads] = useState<LeadEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get<{ rows: LeadEntry[] }>('/marketing/leads').then((res) => {
      setLeads(res.rows || []);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-8 text-slate-500 flex items-center gap-2"><RefreshCw className="animate-spin" size={16} /> Loading CRM...</div>;

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-white">Leads & CRM</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {leads.length === 0 ? (
          <div className="col-span-full py-12 text-center text-slate-500 italic border border-dashed border-slate-700 rounded-xl">No leads tracked locally.</div>
        ) : leads.map((lead) => (
          <div key={lead.id} className="bg-slate-800/50 p-4 rounded-xl border border-slate-700 space-y-3 shadow-lg hover:border-indigo-500/50 transition-all group">
            <div className="flex justify-between items-start">
              <div>
                <div className="font-bold text-slate-200 group-hover:text-white transition-colors">{lead.handle}</div>
                <div className="text-[10px] text-slate-500 uppercase tracking-tighter">{lead.platform} • {new Date(lead.timestamp).toLocaleDateString()}</div>
              </div>
              <div className={`px-2 py-0.5 rounded font-mono text-xs ${lead.score > 70 ? 'bg-emerald-900/50 text-emerald-300 border border-emerald-700/50' : 'bg-amber-900/50 text-amber-300 border border-amber-700/50'}`}>
                {lead.score}
              </div>
            </div>
            <p className="text-sm text-slate-400 line-clamp-2 italic leading-relaxed">"{lead.content}"</p>
            <div className="flex justify-between items-center pt-3 border-t border-slate-700/50">
              <span className="text-[10px] font-bold uppercase text-slate-500">{lead.status}</span>
              <button className="text-[10px] text-indigo-400 hover:text-indigo-300 font-bold uppercase tracking-wide">Details</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
