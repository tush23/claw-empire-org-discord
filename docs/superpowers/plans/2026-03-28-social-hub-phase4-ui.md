# Social & Data Hub Phase 4: Hub UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create a unified internal dashboard to visualize and manage marketing data.

**Architecture:**
- **Hub UI:** A centralized `MarketingHub` component with sub-navigation for each module.
- **Frontend Services:** Connect to a new `/api/marketing` endpoint for data fetching.

---

### Task 1: Create MarketingHub Layout

**Files:**
- Create: `src/components/marketing/MarketingHub.tsx`
- Create: `src/components/marketing/CalendarView.tsx`
- Create: `src/components/marketing/CrmView.tsx`

- [ ] **Step 1: Implement Hub Layout with Module Tabs**

```tsx
import React, { useState } from 'react';
import { Calendar, Users, BarChart, History, Inbox, Database, Settings } from 'lucide-react';
import { CalendarView } from './CalendarView';
import { CrmView } from './CrmView';

export const MarketingHub: React.FC = () => {
  const [activeTab, setActiveTab] = useState('calendar');
  
  const tabs = [
    { id: 'calendar', label: 'Calendar', icon: <Calendar size={18} /> },
    { id: 'crm', label: 'CRM / Leads', icon: <Users size={18} /> },
    { id: 'analytics', label: 'Analytics', icon: <BarChart size={18} /> },
    { id: 'archive', label: 'Post Archive', icon: <History size={18} /> },
    { id: 'inbound', label: 'Inbound Feed', icon: <Inbox size={18} /> },
    { id: 'staging', label: 'Bulk Staging', icon: <Database size={18} /> },
    { id: 'config', label: 'Config', icon: <Settings size={18} /> },
  ];

  return (
    <div className="flex h-full bg-slate-900 text-slate-100">
      <div className="w-64 border-r border-slate-800 p-4">
        <h2 className="text-xl font-bold mb-6 flex items-center gap-2">Marketing Hub</h2>
        <nav className="space-y-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`w-full flex items-center gap-3 px-4 py-2 rounded-lg text-sm transition-colors ${
                activeTab === tab.id ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:bg-slate-800'
              }`}
            >
              {tab.icon} {tab.label}
            </button>
          ))}
        </nav>
      </div>
      <div className="flex-1 p-6 overflow-auto">
        {activeTab === 'calendar' && <CalendarView />}
        {activeTab === 'crm' && <CrmView />}
        {/* ... (Other views) */}
      </div>
    </div>
  );
};
```

- [ ] **Step 2: Implement Calendar View with Data Fetching**

```tsx
import React, { useEffect, useState } from 'react';
import { api } from '../../api';

export const CalendarView: React.FC = () => {
  const [entries, setEntries] = useState([]);

  useEffect(() => {
    api.get('/marketing/calendar').then(setEntries);
  }, []);

  return (
    <div>
      <h3 className="text-lg font-semibold mb-4">Content Calendar</h3>
      <table className="w-full text-left border-collapse">
        <thead className="bg-slate-800 text-slate-400 text-xs uppercase">
          <tr>
            <th className="p-3">Date</th>
            <th className="p-3">Platform</th>
            <th className="p-3">Brief</th>
            <th className="p-3">Status</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.id} className="border-b border-slate-800 hover:bg-slate-800/50">
              <td className="p-3">{entry.date}</td>
              <td className="p-3 capitalize">{entry.platform}</td>
              <td className="p-3">{entry.brief}</td>
              <td className="p-3">
                <span className={`px-2 py-1 rounded-full text-[10px] ${
                  entry.status === 'pending' ? 'bg-yellow-900 text-yellow-200' : 'bg-green-900 text-green-200'
                }`}>
                  {entry.status}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
```

- [ ] **Step 3: Verification - UI Integration**

Register `MarketingHub` in `App.tsx` and verify that the tab is accessible and displays data.

- [ ] **Step 4: Commit Phase 4**
