import type { WorkflowPackKey } from "../types";
import type { View } from "./types";
import NotificationBell from "../components/NotificationBell";
import { Breadcrumbs } from "../components/ui/Breadcrumbs";

type OfficePackOption = {
  key: WorkflowPackKey;
  label: string;
  summary: string;
  slug: string;
  accent: number;
};

interface AppHeaderBarProps {
  currentView: View;
  connected: boolean;
  viewTitle: string;
  tasksPrimaryLabel: string;
  decisionLabel: string;
  decisionInboxLoading: boolean;
  decisionInboxCount: number;
  agentStatusLabel: string;
  reportLabel: string;
  announcementLabel: string;
  roomManagerLabel: string;
  officePackControl?: {
    label: string;
    value: WorkflowPackKey;
    options: OfficePackOption[];
    onChange: (packKey: WorkflowPackKey) => void;
  } | null;
  theme: "light" | "dark";
  mobileHeaderMenuOpen: boolean;
  onOpenMobileNav: () => void;
  onOpenTasks: () => void;
  onOpenDecisionInbox: () => void;
  onOpenAgentStatus: () => void;
  onOpenReportHistory: () => void;
  onOpenAnnouncement: () => void;
  onOpenRoomManager: () => void;
  onOpenProjectManager: () => void;
  onToggleTheme: () => void;
  onToggleMobileHeaderMenu: () => void;
  onCloseMobileHeaderMenu: () => void;
  notificationCount: number;
  onNotificationCountChange: (count: number) => void;
}

export default function AppHeaderBar({
  currentView,
  connected,
  viewTitle,
  tasksPrimaryLabel,
  decisionLabel,
  decisionInboxLoading,
  decisionInboxCount,
  agentStatusLabel,
  reportLabel,
  announcementLabel,
  roomManagerLabel,
  officePackControl,
  theme,
  mobileHeaderMenuOpen,
  onOpenMobileNav,
  onOpenTasks,
  onOpenDecisionInbox,
  onOpenAgentStatus,
  onOpenReportHistory,
  onOpenAnnouncement,
  onOpenRoomManager,
  onOpenProjectManager,
  onToggleTheme,
  onToggleMobileHeaderMenu,
  onCloseMobileHeaderMenu,
  notificationCount,
  onNotificationCountChange,
}: AppHeaderBarProps) {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between px-4 bg-slate-900/80 backdrop-blur-md border-b border-slate-800/50">
      <div className="flex min-w-0 items-center gap-4">
        <button
          onClick={onOpenMobileNav}
          className="inline-flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg transition lg:hidden bg-slate-800 text-slate-400 border border-slate-700 hover:text-emerald-400 hover:border-emerald-500/30"
          aria-label="Open navigation"
        >
          ☰
        </button>
        
        <div className="flex flex-col">
          <Breadcrumbs view={currentView} />
          <h1 className="truncate text-base font-bold text-slate-100 flex items-center gap-2 mt-0.5">
            {currentView === "agents" && (
              <span className="relative inline-flex items-center" style={{ width: 30, height: 22 }}>
                <img
                  src="/sprites/8-D-1.png"
                  alt=""
                  className="absolute left-0 top-0 w-5 h-5 rounded-full object-cover border border-slate-700"
                  style={{ imageRendering: "pixelated", opacity: 0.85 }}
                />
                <img
                  src="/sprites/3-D-1.png"
                  alt=""
                  className="absolute left-2.5 top-0.5 w-5 h-5 rounded-full object-cover border border-emerald-500/50"
                  style={{ imageRendering: "pixelated", zIndex: 1 }}
                />
              </span>
            )}
            <span className="truncate">{viewTitle}</span>
          </h1>
        </div>

        {officePackControl && (
          <div className="hidden xl:flex items-center gap-2 rounded-lg px-2 py-1 bg-slate-800 border border-slate-700">
            <span className="text-[9px] uppercase font-bold tracking-widest text-slate-500">
              {officePackControl.label}
            </span>
            <select
              value={officePackControl.value}
              onChange={(e) => officePackControl.onChange(e.target.value as WorkflowPackKey)}
              className="min-w-[140px] bg-transparent text-[11px] font-semibold text-slate-300 focus:outline-none cursor-pointer hover:text-emerald-400 transition-colors"
            >
              {officePackControl.options.map((option) => (
                <option key={option.key} value={option.key} className="bg-slate-900">
                  {option.slug} · {option.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        <div className="hidden sm:flex items-center gap-1.5 mr-2">
          <button
            onClick={onOpenTasks}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600/90 hover:bg-emerald-500 text-white transition-all shadow-lg shadow-emerald-900/20 active:scale-95"
          >
            📋 {tasksPrimaryLabel}
          </button>
          
          <button
            onClick={onOpenDecisionInbox}
            disabled={decisionInboxLoading}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border ${
              decisionInboxCount > 0 
                ? "bg-amber-500/10 border-amber-500/50 text-amber-400 animate-pulse shadow-[0_0_15px_rgba(245,158,11,0.1)]" 
                : "bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700 hover:border-slate-600"
            } disabled:opacity-50 active:scale-95`}
          >
            <span>{decisionInboxLoading ? "⏳" : "🧭"}</span>
            <span className="hidden md:inline">{decisionLabel}</span>
            {decisionInboxCount > 0 && (
              <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 text-[10px] font-bold text-slate-950 px-1">
                {decisionInboxCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button 
            onClick={onOpenProjectManager} 
            className="p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-lg transition-colors mobile-hidden"
            title="Projects"
          >
            🗂
          </button>
          <button 
            onClick={onOpenRoomManager} 
            className="p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-lg transition-colors mobile-hidden"
            title={roomManagerLabel}
          >
            🚪
          </button>
          <NotificationBell unreadCount={notificationCount} onCountChange={onNotificationCountChange} />
          <button
            onClick={onToggleTheme}
            className="p-2 text-slate-400 hover:text-emerald-400 hover:bg-slate-800 rounded-lg transition-all active:rotate-45"
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            {theme === "dark" ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="5" /><line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" /><line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" /><line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" /><line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
              </svg>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2 px-2 py-1 rounded-full bg-emerald-500/5 border border-emerald-500/10 ml-2">
          <div className={`w-1.5 h-1.5 rounded-full ${connected ? "bg-emerald-500 shadow-[0_0_5px_rgba(16,185,129,0.5)] animate-pulse" : "bg-red-500"}`} />
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-tighter hidden sm:inline">
            {connected ? "Sync" : "Link-Loss"}
          </span>
        </div>

        <div className="relative sm:hidden ml-1">
          <button
            onClick={onToggleMobileHeaderMenu}
            className="p-2 text-slate-400 hover:text-emerald-400 transition-colors"
            aria-label="More menu"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="5" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="12" cy="19" r="1" />
            </svg>
          </button>
          {mobileHeaderMenuOpen && (
            <>
              <button className="fixed inset-0 z-40" onClick={onCloseMobileHeaderMenu} aria-label="Close menu" />
              <div className="absolute right-0 top-full z-50 mt-2 min-w-[200px] rounded-xl bg-slate-900 border border-slate-800 p-2 shadow-2xl">
                {officePackControl && (
                  <div className="p-2 border-b border-slate-800 mb-2">
                    <label htmlFor="mobile-office-pack-selector" className="text-[9px] uppercase font-bold text-slate-500 tracking-widest mb-1 block">
                      {officePackControl.label}
                    </label>
                    <select
                      id="mobile-office-pack-selector"
                      value={officePackControl.value}
                      onChange={(e) => {
                        officePackControl.onChange(e.target.value as WorkflowPackKey);
                        onCloseMobileHeaderMenu();
                      }}
                      className="w-full bg-slate-800 border border-slate-700 rounded-md p-1.5 text-xs text-slate-200"
                    >
                      {officePackControl.options.map((option) => (
                        <option key={option.key} value={option.key}>{option.slug} · {option.label}</option>
                      ))}
                    </select>
                  </div>
                )}
                <button onClick={() => { onOpenAgentStatus(); onCloseMobileHeaderMenu(); }} className="flex w-full items-center gap-2 p-2 rounded-lg text-sm text-slate-300 hover:bg-slate-800 hover:text-emerald-400 transition-all">
                  ⚙️ {agentStatusLabel}
                </button>
                <button onClick={() => { onOpenReportHistory(); onCloseMobileHeaderMenu(); }} className="flex w-full items-center gap-2 p-2 rounded-lg text-sm text-slate-300 hover:bg-slate-800 hover:text-emerald-400 transition-all">
                  📋 {reportLabel}
                </button>
                <button onClick={() => { onOpenRoomManager(); onCloseMobileHeaderMenu(); }} className="flex w-full items-center gap-2 p-2 rounded-lg text-sm text-slate-300 hover:bg-slate-800 hover:text-emerald-400 transition-all">
                  🚪 {roomManagerLabel}
                </button>
                <button onClick={() => { onOpenProjectManager(); onCloseMobileHeaderMenu(); }} className="flex w-full items-center gap-2 p-2 rounded-lg text-sm text-slate-300 hover:bg-slate-800 hover:text-emerald-400 transition-all">
                  🗂 Projects
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
