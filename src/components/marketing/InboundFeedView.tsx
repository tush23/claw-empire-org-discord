import React, { useState, useEffect } from 'react';
import { Inbox, MessageCircle, AtSign, Search, RefreshCw } from 'lucide-react';
import { api } from '../../api';

interface InboundEntry {
  id: string;
  author: string;
  type: string;
  timestamp: string;
  platform: string;
  content: string;
}

export const InboundFeedView = () => {
  const [events, setEvents] = useState<InboundEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get<{ rows: InboundEntry[] }>('/marketing/inbound').then((res) => {
      setEvents(res.rows || []);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-8 text-slate-500 flex items-center gap-2"><RefreshCw className="animate-spin" size={16} /> Loading Inbound Feed...</div>;

  const getIcon = (type: string) => {
    switch (type) {
      case 'dm': return <MessageCircle size={14} className="text-sky-400" />;
      case 'mention': return <AtSign size={14} className="text-indigo-400" />;
      case 'keyword_match': return <Search size={14} className="text-amber-400" />;
      default: return <Inbox size={14} className="text-slate-400" />;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold text-white">Inbound Feed</h3>
        <span className="text-[10px] uppercase font-bold text-slate-500 px-3 py-1 rounded-full bg-slate-800 border border-slate-700">Live Updates</span>
      </div>

      <div className="space-y-3">
        {events.length === 0 ? (
          <div className="py-20 text-center text-slate-600 italic border border-dashed border-slate-800 rounded-3xl">
            No inbound interactions recorded locally.
          </div>
        ) : events.map((event) => (
          <div key={event.id} className="bg-slate-900/40 p-5 rounded-2xl border border-slate-800 hover:border-indigo-500/30 transition-all group relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full bg-indigo-500/20 group-hover:bg-indigo-500 transition-colors" />
            <div className="flex justify-between items-start mb-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center border border-slate-700 font-bold text-xs text-indigo-400">
                  {event.author.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className="font-bold text-slate-200">{event.author}</div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="flex items-center gap-1 text-[10px] uppercase font-bold text-slate-500 bg-slate-800/50 px-1.5 py-0.5 rounded">
                      {getIcon(event.type)} {event.type}
                    </span>
                    <span className="text-[10px] text-slate-600 font-mono">{new Date(event.timestamp).toLocaleString()}</span>
                  </div>
                </div>
              </div>
              <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest">{event.platform}</span>
            </div>
            <p className="text-sm text-slate-400 leading-relaxed pl-11 italic">"{event.content}"</p>
            <div className="mt-4 flex gap-2 pl-11">
              <button className="text-[10px] font-bold text-indigo-400 hover:text-white transition-colors bg-indigo-500/10 px-3 py-1 rounded-lg border border-indigo-500/20 hover:bg-indigo-500">Draft Reply</button>
              <button className="text-[10px] font-bold text-slate-500 hover:text-slate-300 transition-colors px-3 py-1 rounded-lg border border-slate-800 hover:bg-slate-800">Ignore</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
