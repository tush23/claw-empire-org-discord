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
    <div className="flex flex-col h-full bg-[var(--th-bg-main)] overflow-hidden rounded-2xl border" style={{ borderColor: "var(--th-card-border)" }}>
      <style>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
      
      {/* Internal Sub-navigation Header */}
      <div className="flex items-center gap-4 px-6 py-4 border-b bg-[var(--th-bg-surface)]" style={{ borderColor: "var(--th-card-border)" }}>
        <div className="flex-1 min-w-0 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all whitespace-nowrap ${
                activeTab === tab.id 
                  ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20' 
                  : 'text-[var(--th-text-secondary)] hover:bg-[var(--th-bg-surface-hover)]'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex-shrink-0 flex items-center gap-3 ml-auto border-l pl-4" style={{ borderColor: "var(--th-card-border)" }}>
          {syncResult && (
            <div className="hidden lg:flex items-center gap-2 text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-3 py-1.5 rounded-full border border-emerald-500/20 animate-in fade-in zoom-in-95">
              ✨ Synced {syncResult.calendar} cal, {syncResult.leads} leads
            </div>
          )}
          <button 
            onClick={handleSync}
            disabled={syncing}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-lg active:scale-95 whitespace-nowrap"
          >
            <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
            {syncing ? 'Syncing...' : 'Sync from Sheets'}
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-auto p-6 relative bg-[var(--th-bg-main)]">
        <div className="max-w-7xl mx-auto">
          {activeTab === 'calendar' && <CalendarView />}
          {activeTab === 'crm' && <CrmView />}
          {activeTab === 'analytics' && <AnalyticsView />}
          {activeTab === 'inbound' && <InboundFeedView />}
          {activeTab !== 'calendar' && activeTab !== 'crm' && activeTab !== 'analytics' && activeTab !== 'inbound' && (
            <div className="flex flex-col items-center justify-center py-32 text-[var(--th-text-muted)]">
              <div className="w-20 h-20 rounded-full bg-[var(--th-bg-surface)] flex items-center justify-center mb-6 border border-[var(--th-card-border)] shadow-2xl">
                <Database size={32} className="opacity-20" />
              </div>
              <p className="text-xl font-bold tracking-tight">Feature Incoming</p>
              <p className="text-sm mt-2 opacity-60">The local {activeTab} module is currently being optimized.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
