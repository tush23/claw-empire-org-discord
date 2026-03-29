import type { WorkflowPackKey } from "../types";
import type { View } from "./types";
import NotificationBell from "../components/NotificationBell";
import { Breadcrumbs } from "../components/ui/Breadcrumbs";
import { 
  Menu, 
  Sun, 
  Moon, 
  Search, 
  Bell, 
  Folder, 
  DoorOpen, 
  Settings, 
  ClipboardList, 
  Compass, 
  Loader2 
} from "lucide-react";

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
  onOpenSearch: () => void;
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
  onOpenSearch,
  onToggleTheme,
  onToggleMobileHeaderMenu,
  onCloseMobileHeaderMenu,
  notificationCount,
  onNotificationCountChange,
}: AppHeaderBarProps) {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between px-4 bg-background/80 backdrop-blur-md border-b border-border/50">
      <div className="flex min-w-0 items-center gap-4">
        <button
          onClick={onOpenMobileNav}
          className="inline-flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg transition lg:hidden bg-muted text-muted-foreground border border-border hover:text-primary hover:border-primary/30"
          aria-label="Open navigation"
        >
          <Menu className="w-5 h-5" />
        </button>
        
        <div className="flex flex-col">
          <Breadcrumbs view={currentView} />
          <h1 className="truncate text-base font-bold text-foreground flex items-center gap-2 mt-0.5">
            {currentView === "agents" && (
              <span className="relative inline-flex items-center" style={{ width: 30, height: 22 }}>
                <img
                  src="/sprites/8-D-1.png"
                  alt=""
                  className="absolute left-0 top-0 w-5 h-5 rounded-full object-cover border border-border"
                  style={{ imageRendering: "pixelated", opacity: 0.85 }}
                />
                <img
                  src="/sprites/3-D-1.png"
                  alt=""
                  className="absolute left-2.5 top-0.5 w-5 h-5 rounded-full object-cover border border-primary/50"
                  style={{ imageRendering: "pixelated", zIndex: 1 }}
                />
              </span>
            )}
            <span className="truncate">{viewTitle}</span>
          </h1>
        </div>

        {officePackControl && (
          <div className="hidden xl:flex items-center gap-2 rounded-lg px-2 py-1 bg-muted border border-border">
            <span className="text-[9px] uppercase font-bold tracking-widest text-muted-foreground">
              {officePackControl.label}
            </span>
            <select
              value={officePackControl.value}
              onChange={(e) => officePackControl.onChange(e.target.value as WorkflowPackKey)}
              className="min-w-[140px] bg-transparent text-[11px] font-semibold text-foreground focus:outline-none cursor-pointer hover:text-primary transition-colors"
            >
              {officePackControl.options.map((option) => (
                <option key={option.key} value={option.key} className="bg-background">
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
            onClick={onOpenSearch}
            id="cmd-k-trigger"
            className="hidden md:flex items-center gap-2 px-3 h-8 rounded-lg border border-border bg-muted/50 text-xs text-muted-foreground hover:bg-muted transition-colors"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Search</span>
            <kbd className="ml-1 px-1.5 py-0.5 text-[10px] font-mono bg-background border border-border rounded">⌘K</kbd>
          </button>

          <button
            onClick={onOpenTasks}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary hover:bg-primary/90 text-primary-foreground transition-all shadow-lg shadow-primary/20 active:scale-95"
          >
            <ClipboardList className="w-4 h-4" /> {tasksPrimaryLabel}
          </button>
          
          <button
            onClick={onOpenDecisionInbox}
            disabled={decisionInboxLoading}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border ${
              decisionInboxCount > 0 
                ? "bg-amber-500/10 border-amber-500/50 text-amber-500 animate-pulse shadow-[0_0_15px_rgba(245,158,11,0.1)]" 
                : "bg-muted border-border text-muted-foreground hover:bg-muted/80 hover:text-foreground"
            } disabled:opacity-50 active:scale-95`}
          >
            <span>{decisionInboxLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Compass className="w-4 h-4" />}</span>
            <span className="hidden md:inline">{decisionLabel}</span>
            {decisionInboxCount > 0 && (
              <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 text-[10px] font-bold text-black px-1">
                {decisionInboxCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button 
            onClick={onOpenProjectManager} 
            className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors mobile-hidden"
            title="Projects"
          >
            <Folder className="w-[18px] h-[18px]" />
          </button>
          <button 
            onClick={onOpenRoomManager} 
            className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors mobile-hidden"
            title={roomManagerLabel}
          >
            <DoorOpen className="w-[18px] h-[18px]" />
          </button>
          <NotificationBell unreadCount={notificationCount} onCountChange={onNotificationCountChange} />
          <button
            onClick={onToggleTheme}
            className="p-2 text-muted-foreground hover:text-primary hover:bg-muted rounded-lg transition-all active:rotate-45"
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            {theme === "dark" ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
          </button>
        </div>

        <div className="flex items-center gap-2 px-2 py-1 rounded-full bg-primary/5 border border-primary/10 ml-2">
          <div className={`w-1.5 h-1.5 rounded-full ${connected ? "bg-primary shadow-[0_0_5px_rgba(var(--primary),0.5)] animate-pulse" : "bg-destructive"}`} />
          <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-tighter hidden sm:inline">
            {connected ? "Sync" : "Link-Loss"}
          </span>
        </div>

        <div className="relative sm:hidden ml-1">
          <button
            onClick={onToggleMobileHeaderMenu}
            className="p-2 text-muted-foreground hover:text-primary transition-colors"
            aria-label="More menu"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="5" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="12" cy="19" r="1" />
            </svg>
          </button>
          {mobileHeaderMenuOpen && (
            <>
              <button className="fixed inset-0 z-40" onClick={onCloseMobileHeaderMenu} aria-label="Close menu" />
              <div className="absolute right-0 top-full z-50 mt-2 min-w-[200px] rounded-xl bg-background border border-border p-2 shadow-2xl">
                {officePackControl && (
                  <div className="p-2 border-b border-border mb-2">
                    <label htmlFor="mobile-office-pack-selector" className="text-[9px] uppercase font-bold text-muted-foreground tracking-widest mb-1 block">
                      {officePackControl.label}
                    </label>
                    <select
                      id="mobile-office-pack-selector"
                      value={officePackControl.value}
                      onChange={(e) => {
                        officePackControl.onChange(e.target.value as WorkflowPackKey);
                        onCloseMobileHeaderMenu();
                      }}
                      className="w-full bg-muted border border-border rounded-md p-1.5 text-xs text-foreground"
                    >
                      {officePackControl.options.map((option) => (
                        <option key={option.key} value={option.key} className="bg-background">{option.slug} · {option.label}</option>
                      ))}
                    </select>
                  </div>
                )}
                <button onClick={() => { onOpenAgentStatus(); onCloseMobileHeaderMenu(); }} className="flex w-full items-center gap-2 p-2 rounded-lg text-sm text-foreground hover:bg-muted hover:text-primary transition-all">
                  <Settings className="w-4 h-4" /> {agentStatusLabel}
                </button>
                <button onClick={() => { onOpenReportHistory(); onCloseMobileHeaderMenu(); }} className="flex w-full items-center gap-2 p-2 rounded-lg text-sm text-foreground hover:bg-muted hover:text-primary transition-all">
                  <ClipboardList className="w-4 h-4" /> {reportLabel}
                </button>
                <button onClick={() => { onOpenRoomManager(); onCloseMobileHeaderMenu(); }} className="flex w-full items-center gap-2 p-2 rounded-lg text-sm text-foreground hover:bg-muted hover:text-primary transition-all">
                  <DoorOpen className="w-4 h-4" /> {roomManagerLabel}
                </button>
                <button onClick={() => { onOpenProjectManager(); onCloseMobileHeaderMenu(); }} className="flex w-full items-center gap-2 p-2 rounded-lg text-sm text-foreground hover:bg-muted hover:text-primary transition-all">
                  <Folder className="w-4 h-4" /> Projects
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
