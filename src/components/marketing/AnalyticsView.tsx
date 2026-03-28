import React, { useState, useEffect } from 'react';
import { Heart, MessageSquare, Share2, RefreshCw } from 'lucide-react';
import { api } from '../../api';

interface AnalyticsEntry {
  id: string;
  timestamp: string;
  platform: string;
  likes: number;
  comments: number;
  shares: number;
  impressions?: number;
}

export const AnalyticsView = () => {
  const [stats, setStats] = useState<AnalyticsEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get<{ rows: AnalyticsEntry[] }>('/marketing/analytics').then((res) => {
      setStats(res.rows || []);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-8 text-slate-500 flex items-center gap-2"><RefreshCw className="animate-spin" size={16} /> Loading Analytics...</div>;

  const totalEngagement = stats.reduce((acc, s) => acc + s.likes + s.shares + s.comments, 0);

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-end">
        <div>
          <h3 className="text-lg font-semibold text-white">Engagement Overview</h3>
          <p className="text-xs text-slate-500">Real-time performance across all connected channels.</p>
        </div>
        <div className="flex gap-4">
          <div className="text-right">
            <div className="text-[10px] uppercase font-bold text-slate-500">Total Interactions</div>
            <div className="text-2xl font-black text-indigo-400">{totalEngagement.toLocaleString()}</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-slate-800/40 p-4 rounded-2xl border border-slate-700/50 flex items-center gap-4">
          <div className="w-10 h-10 rounded-full bg-rose-500/10 flex items-center justify-center text-rose-500"><Heart size={20} /></div>
          <div>
            <div className="text-2xl font-bold text-white">{stats.reduce((acc, s) => acc + s.likes, 0)}</div>
            <div className="text-[10px] uppercase font-bold text-slate-500">Total Likes</div>
          </div>
        </div>
        <div className="bg-slate-800/40 p-4 rounded-2xl border border-slate-700/50 flex items-center gap-4">
          <div className="w-10 h-10 rounded-full bg-sky-500/10 flex items-center justify-center text-sky-500"><MessageSquare size={20} /></div>
          <div>
            <div className="text-2xl font-bold text-white">{stats.reduce((acc, s) => acc + s.comments, 0)}</div>
            <div className="text-[10px] uppercase font-bold text-slate-500">Total Comments</div>
          </div>
        </div>
        <div className="bg-slate-800/40 p-4 rounded-2xl border border-slate-700/50 flex items-center gap-4">
          <div className="w-10 h-10 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-500"><Share2 size={20} /></div>
          <div>
            <div className="text-2xl font-bold text-white">{stats.reduce((acc, s) => acc + s.shares, 0)}</div>
            <div className="text-[10px] uppercase font-bold text-slate-500">Total Shares</div>
          </div>
        </div>
      </div>

      <div className="bg-slate-800/50 rounded-2xl border border-slate-700 overflow-hidden shadow-2xl">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-800 text-slate-400 font-medium border-b border-slate-700">
            <tr>
              <th className="px-6 py-4">Timestamp</th>
              <th className="px-6 py-4">Platform</th>
              <th className="px-6 py-4 text-right">Likes</th>
              <th className="px-6 py-4 text-right">Comments</th>
              <th className="px-6 py-4 text-right">Shares</th>
              <th className="px-6 py-4 text-right">Impressions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-700/50">
            {stats.length === 0 ? (
              <tr><td colSpan={6} className="px-6 py-12 text-center text-slate-500 italic">No analytics data recorded yet.</td></tr>
            ) : stats.map((s) => (
              <tr key={s.id} className="hover:bg-slate-700/30 transition-colors">
                <td className="px-6 py-4 text-xs font-mono text-slate-400">{new Date(s.timestamp).toLocaleString()}</td>
                <td className="px-6 py-4"><span className="uppercase text-[10px] font-bold px-2 py-0.5 rounded-lg bg-slate-700 text-slate-200 border border-slate-600">{s.platform}</span></td>
                <td className="px-6 py-4 text-right font-semibold text-rose-400">{s.likes}</td>
                <td className="px-6 py-4 text-right font-semibold text-sky-400">{s.comments}</td>
                <td className="px-6 py-4 text-right font-semibold text-emerald-400">{s.shares}</td>
                <td className="px-6 py-4 text-right font-mono text-slate-500">{s.impressions || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
