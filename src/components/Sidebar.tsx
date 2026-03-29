import { useState } from "react";
import type { Department, Agent, CompanySettings } from "../types";
import { useI18n } from "../i18n";
import { 
  LayoutGrid, 
  BarChart3, 
  CheckSquare, 
  Users, 
  BookOpen, 
  Megaphone, 
  Plug, 
  Map, 
  FileText, 
  Terminal, 
  Settings2,
  LucideIcon
} from "lucide-react";
import { Separator } from "./ui/Separator";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./ui/Tooltip";

type View = "office" | "agents" | "dashboard" | "tasks" | "skills" | "settings" | "system-console" | "connectors" | "org-guide" | "docs" | "marketing";

interface SidebarProps {
  currentView: View;
  onChangeView: (v: View) => void;
  departments: Department[];
  agents: Agent[];
  settings: CompanySettings;
  stats: any | null;
  connected: boolean;
}

const NAV_ITEMS: { view: View; icon: LucideIcon; sprite?: string }[] = [
  { view: "office", icon: LayoutGrid },
  { view: "agents", icon: Users, sprite: "/sprites/3-D-1.png" },
  { view: "skills", icon: BookOpen },
  { view: "dashboard", icon: BarChart3 },
  { view: "tasks", icon: CheckSquare },
  { view: "marketing", icon: Megaphone },
  { view: "connectors", icon: Plug },
  { view: "org-guide", icon: Map },
  { view: "docs", icon: FileText },
  { view: "system-console", icon: Terminal },
  { view: "settings", icon: Settings2 },
];

const NAV_SECTIONS: Array<{ label: string; views: View[] }> = [
  { label: "Workspace", views: ["office", "dashboard", "tasks"] },
  { label: "Personnel", views: ["agents", "skills"] },
  { label: "Operations", views: ["marketing", "connectors", "org-guide", "docs"] },
  { label: "System", views: ["system-console", "settings"] },
];

export default function Sidebar({ currentView, onChangeView, departments, agents, settings, stats, connected }: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const { t, locale } = useI18n();
  const workingCount = agents.filter((a) => a.status === "working").length;
  const totalAgents = agents.length;
  const pendingDrafts = stats?.connectors?.pending_drafts ?? 0;

  const tr = (ko: string, en: string, ja = en, zh = en) => t({ ko, en, ja, zh });

  const navLabels: Record<View, string> = {
    office: tr("오피스", "Office", "オフィス", "办公室"),
    agents: tr("직원관리", "Agents", "社員管理", "员工管理"),
    skills: tr("문서고", "Library", "ライブラリ", "文档库"),
    dashboard: tr("대시보드", "Dashboard", "ダッシュボード", "仪表盘"),
    tasks: tr("업무 관리", "Tasks", "タスク管理", "任务管理"),
    marketing: tr("마케팅 허브", "Marketing Hub", "マーケティング", "营销中心"),
    connectors: tr("커넥터", "Connectors", "コネクタ", "连接器"),
    "org-guide": tr("조직 가이드", "Org Guide", "組織ガイド", "组织指南"),
    docs: tr("문서", "Docs", "ドキュメント", "文档"),
    "system-console": tr("시스템 콘솔", "System Console", "システムコンソール", "시스템终端"),

    settings: tr("설정", "Settings", "設定", "设置"),
  };

  return (
    <aside
      className={`flex h-full flex-col bg-sidebar border-r border-border transition-all duration-300 ${collapsed ? "w-16" : "w-56"}`}
    >
      {/* Logo */}
      <div className="flex items-center gap-2 px-4 py-6 border-b border-border/50">
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="flex items-center gap-3 hover:opacity-80 transition-opacity overflow-hidden"
        >
          <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 border border-primary/20 shadow-[0_0_15px_rgba(var(--primary),0.1)]">
            <img
              src="/aion-logo.svg"
              alt="AION"
              className="w-6 h-6 object-contain"
            />
          </div>
          {!collapsed && (
            <div className="text-left">
              <div className="text-sm font-bold text-foreground tracking-tight">AION</div>
              <div className="text-[10px] text-primary font-medium uppercase tracking-widest">Command</div>
            </div>
          )}
        </button>
      </div>

      {/* Navigation */}
      <TooltipProvider>
        <nav className="flex-1 py-4 space-y-4 px-3 overflow-y-auto overflow-x-hidden">
          {NAV_SECTIONS.map((section, idx) => (
            <div key={section.label} className="space-y-1">
              {idx > 0 && collapsed && <Separator className="my-4 opacity-50" />}
              {!collapsed && (
                <div className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground/40 select-none px-3 pt-3 pb-1">
                  {section.label}
                </div>
              )}
              {section.views.map((viewName) => {
                const item = NAV_ITEMS.find((i) => i.view === viewName);
                if (!item) return null;
                const isActive = currentView === viewName;

                return (
                  <Tooltip key={viewName} delayDuration={0}>
                    <TooltipTrigger asChild>
                      <button
                        onClick={() => onChangeView(viewName)}
                        className={`flex items-center gap-3 w-full px-3 py-2 text-sm transition-all group relative ${
                          isActive
                            ? collapsed
                              ? "bg-primary/10 text-primary border border-primary/20 rounded-lg shadow-[0_0_10px_rgba(var(--primary),0.05)]"
                              : "bg-primary/10 text-primary border-l-2 border-primary rounded-r-lg"
                            : "text-muted-foreground hover:text-foreground hover:bg-muted/50 border-l-2 border-transparent"
                        }`}
                      >
                        {item.sprite ? (
                          <span className={`shrink-0 transition-transform group-hover:scale-110 ${isActive ? "scale-110" : ""}`}>
                            <img
                              src={item.sprite}
                              alt=""
                              className="w-5 h-5 object-cover rounded-full"
                              style={{ imageRendering: "pixelated" }}
                            />
                          </span>
                        ) : (
                          <item.icon className={`w-4 h-4 shrink-0 transition-transform group-hover:scale-110 ${isActive ? "scale-110" : ""}`} />
                        )}
                        {!collapsed && <span className="font-medium truncate">{navLabels[viewName]}</span>}
                        {viewName === "connectors" && pendingDrafts > 0 && (
                          <span className={`ml-auto flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground shadow-lg ${collapsed ? 'absolute top-1.5 right-1.5' : ''}`}>
                            {pendingDrafts}
                          </span>
                        )}
                      </button>
                    </TooltipTrigger>
                    {collapsed && (
                      <TooltipContent side="right">
                        {navLabels[viewName]}
                      </TooltipContent>
                    )}
                  </Tooltip>
                );
              })}
            </div>
          ))}
        </nav>
      </TooltipProvider>

      {/* User Context */}
      {!collapsed && (
        <div className="px-4 py-4 border-t border-border/50">
          <div className="flex items-center gap-3 p-2 rounded-xl bg-muted/30 border border-border/30">
            <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-xs font-bold text-primary border border-primary/20">
              {settings.ceoName?.charAt(0) || "D"}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[11px] font-semibold text-foreground truncate">{settings.ceoName || "Director"}</div>
              <div className="text-[9px] text-muted-foreground uppercase tracking-tighter">System Administrator</div>
            </div>
          </div>
        </div>
      )}

      {/* Status bar */}
      <div className="px-4 py-3 border-t border-border/50 bg-sidebar/50">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className={`w-2 h-2 rounded-full ${connected ? "bg-primary shadow-[0_0_8px_rgba(var(--primary),0.5)] animate-pulse" : "bg-destructive shadow-[0_0_8px_rgba(var(--destructive),0.5)]"}`} />
          </div>
          {!collapsed && (
            <div className="text-[10px] font-medium text-muted-foreground flex flex-col">
              <span className={connected ? "text-primary/80" : "text-destructive/80"}>
                {connected ? tr("온라인", "Network Online") : tr("오프라인", "Network Offline")}
              </span>
              <span className="opacity-60">{workingCount}/{totalAgents} Active Nodes</span>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
