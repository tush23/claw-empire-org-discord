import * as React from "react";
import { Dialog, DialogContent, DialogTitle } from "./ui/Dialog";
import {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandSeparator,
} from "./ui/Command";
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
  PlusCircle,
} from "lucide-react";
import type { View } from "../app/types";
import { useI18n } from "../i18n";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigate: (view: View) => void;
  onCreateTask: (input: { title: string }) => void;
}

export function CommandPalette({ open, onOpenChange, onNavigate, onCreateTask }: CommandPaletteProps) {
  const { t } = useI18n();
  const tr = (ko: string, en: string, ja = en, zh = en) => t({ ko, en, ja, zh });

  const runCommand = React.useCallback(
    (command: () => void) => {
      onOpenChange(false);
      command();
    },
    [onOpenChange]
  );

  const handleCreateTask = React.useCallback(() => {
    const title = window.prompt(
      tr("새 업무 제목을 입력하세요:", "Enter new task title:", "新しいタスクのタイトルを入力してください:", "请输入新任务标题:")
    );
    if (title?.trim()) {
      onCreateTask({ title: title.trim() });
    }
  }, [onCreateTask, tr]);

  const NAV_COMMANDS: Array<{ view: View; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { view: "office",         label: tr("오피스", "Office", "オフィス", "办公室"), icon: LayoutGrid },
    { view: "dashboard",      label: tr("대시보드", "Dashboard", "ダッシュボード", "仪表盘"), icon: BarChart3 },
    { view: "tasks",          label: tr("업무 관리", "Tasks", "タスク管理", "任务管理"), icon: CheckSquare },
    { view: "agents",         label: tr("직원관리", "Agents", "社員管理", "员工管理"), icon: Users },
    { view: "skills",         label: tr("문서고", "Library", "ライブラリ", "文档库"), icon: BookOpen },
    { view: "marketing",      label: tr("마케팅 허브", "Marketing Hub", "マーケティング", "营销中心"), icon: Megaphone },
    { view: "connectors",     label: tr("커넥터", "Connectors", "コネクタ", "连接器"), icon: Plug },
    { view: "org-guide",      label: tr("조직 가이드", "Org Guide", "組織ガイド", "组织指南"), icon: Map },
    { view: "docs",           label: tr("문서", "Docs", "ドキュメント", "文档"), icon: FileText },
    { view: "system-console", label: tr("시스템 콘솔", "System Console", "システムコンソール", "系统终端"), icon: Terminal },
    { view: "settings",       label: tr("설정", "Settings", "設定", "设置"), icon: Settings2 },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showClose={false} className="p-0 max-w-xl overflow-hidden">
        <DialogTitle className="sr-only">Command Palette</DialogTitle>
        <Command>
          <CommandInput placeholder={tr("명령어 검색...", "Search commands...", "コマンドを検索...", "搜索命令...")} />
          <CommandList>
            <CommandEmpty>{tr("검색 결과가 없습니다.", "No results found.", "結果が見つかりません。", "未找到结果。")}</CommandEmpty>
            
            <CommandGroup heading={tr("명령어", "Actions", "アクション", "操作")}>
              <CommandItem onSelect={() => runCommand(handleCreateTask)}>
                <PlusCircle className="h-4 w-4 text-primary" />
                <span>{tr("새 업무 생성", "Create New Task", "新しいタスクを作成", "创建新任务")}</span>
              </CommandItem>
            </CommandGroup>

            <CommandSeparator />

            <CommandGroup heading={tr("이동", "Navigate", "移動", "导航")}>
              {NAV_COMMANDS.map((cmd) => (
                <CommandItem
                  key={cmd.view}
                  value={cmd.label}
                  onSelect={() => runCommand(() => onNavigate(cmd.view))}
                >
                  <cmd.icon className="h-4 w-4 text-muted-foreground" />
                  <span>{cmd.label}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
