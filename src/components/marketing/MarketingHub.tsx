import React, { useState } from 'react';
import { 
  Calendar, Users, BarChart, History, Inbox, Database, 
  Settings, RefreshCw 
} from 'lucide-react';
import { api } from '../../api';
import { CalendarView } from './CalendarView';
import { CrmView } from './CrmView';
import { AnalyticsView } from './AnalyticsView';
import { InboundFeedView } from './InboundFeedView';

interface SyncResult {
  calendar: number;
  leads: number;
  analytics: number;
  inbound: number;
}

export const MarketingHub: React.FC = () => {
  const [activeTab, setActiveTab] = useState('calendar');
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<SyncResult | null>(null);

  const tabs = [
    { id: 'calendar', label: 'Calendar', icon: <Calendar size={16} /> },
    { id: 'crm', label: 'CRM / Leads', icon: <Users size={16} /> },
    { id: 'analytics', label: 'Analytics', icon: <BarChart size={16} /> },
    { id: 'inbound', label: 'Inbound Feed', icon: <Inbox size={16} /> },
    { id: 'staging', label: 'Bulk Staging', icon: <Database size={16} /> },
    { id: 'config', label: 'Config', icon: <Settings size={16} /> },
  ];

  const handleSync = async () => {
    setSyncing(true);
    setSyncResult(null);
    try {
      const res = await api.post<SyncResult>('/marketing/sync');
      setSyncResult(res);
      setTimeout(() => setSyncResult(null), 5000);
    } catch (err) {
      console.error(err);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="flex h-full bg-slate-950 overflow-hidden">
      {/* Sidebar Nav */}
      <div className="w-56 bg-slate-900/50 border-r border-slate-800 p-4 flex flex-col gap-6 backdrop-blur-md">
        <div>
          <h2 className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] px-2 mb-6">Marketing Hub</h2>
          <nav className="space-y-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all duration-300 group ${
                  activeTab === tab.id 
                    ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-900/40 translate-x-1' 
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                <span className={`${activeTab === tab.id ? 'text-white' : 'text-slate-500 group-hover:text-indigo-400'} transition-colors`}>
                  {tab.icon}
                </span>
                <span className="font-semibold">{tab.label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="mt-auto border-t border-slate-800 pt-6">
          <button 
            onClick={handleSync}
            disabled={syncing}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-indigo-600 disabled:opacity-50 text-slate-200 rounded-xl text-xs font-bold transition-all duration-300 shadow-lg active:scale-95"
          >
            <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
            {syncing ? 'Syncing...' : 'Sync from Sheets'}
          </button>
          {syncResult && (
            <div className="mt-3 text-[10px] text-emerald-400 bg-emerald-900/10 p-3 rounded-xl border border-emerald-800/30 animate-in fade-in slide-in-from-bottom-2">
              <div className="font-bold mb-1 flex items-center gap-1">✨ Sync Complete</div>
              Synced {syncResult.calendar} calendar, {syncResult.leads} leads.
            </div>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-auto p-8 relative scrollbar-hide">
        <div className="max-w-6xl mx-auto">
          {activeTab === 'calendar' && <CalendarView />}
          {activeTab === 'crm' && <CrmView />}
          {activeTab === 'analytics' && <AnalyticsView />}
          {activeTab === 'inbound' && <InboundFeedView />}
          {activeTab !== 'calendar' && activeTab !== 'crm' && activeTab !== 'analytics' && activeTab !== 'inbound' && (
            <div className="flex flex-col items-center justify-center py-32 text-slate-700 animate-in fade-in zoom-in-95 duration-500">
              <div className="w-20 h-20 rounded-full bg-slate-900 flex items-center justify-center mb-6 border border-slate-800 shadow-2xl">
                <Database size={32} className="opacity-20" />
              </div>
              <p className="text-xl font-bold tracking-tight text-slate-500">Feature Incoming</p>
              <p className="text-sm text-slate-600 mt-2">The local {activeTab} module is currently being optimized.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
