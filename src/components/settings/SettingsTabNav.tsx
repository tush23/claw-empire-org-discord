import type { SettingsTab, TFunction } from "./types";
import { SlidersHorizontal, Terminal, KeyRound, Cpu, Globe, Package } from "lucide-react";
import { TabsList, TabsTrigger } from "../ui/Tabs";

interface SettingsTabNavProps {
  tab: SettingsTab;
  setTab: (tab: SettingsTab) => void;
  t: TFunction;
}

const TAB_ITEMS: Array<{ key: SettingsTab; icon: any; label: (t: TFunction) => string }> = [
  { key: "general", icon: SlidersHorizontal, label: (t) => t({ ko: "일반 설정", en: "General", ja: "一般設定", zh: "常规设置" }) },
  { key: "cli", icon: Terminal, label: (t) => t({ ko: "CLI 도구", en: "CLI Tools", ja: "CLI ツール", zh: "CLI 工具" }) },
  { key: "oauth", icon: KeyRound, label: (t) => t({ ko: "OAuth 인증", en: "OAuth", ja: "OAuth 認証", zh: "OAuth 认证" }) },
  { key: "api", icon: Cpu, label: (t) => t({ ko: "API 연동", en: "API", ja: "API 集成", zh: "API 集成" }) },
  { key: "gateway", icon: Globe, label: (t) => t({ ko: "채널 메시지", en: "Channel", ja: "チャネル", zh: "频道" }) },
  { key: "workflow_packs", icon: Package, label: (t) => t({ ko: "워크플로우 팩", en: "Workflow Packs", ja: "ワークフローパック", zh: "工作流包" }) },
];

export default function SettingsTabNav({ tab, setTab, t }: SettingsTabNavProps) {
  return (
    <TabsList className="flex flex-wrap gap-1 border-b border-border pb-1 bg-transparent w-full justify-start rounded-none h-auto">
      {TAB_ITEMS.map((item) => (
        <TabsTrigger
          key={item.key}
          value={item.key}
          className={`flex items-center gap-1.5 rounded-t-lg px-3 py-2 text-xs font-medium transition-colors sm:px-4 sm:py-2.5 sm:text-sm bg-transparent data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:border-b-2 data-[state=active]:border-primary/30 text-muted-foreground hover:text-foreground border-b-2 border-transparent rounded-none shadow-none`}
        >
          <item.icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          <span>{item.label(t)}</span>
        </TabsTrigger>
      ))}
    </TabsList>
  );
}
