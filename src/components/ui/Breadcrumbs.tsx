import { useMemo } from "react";
import type { View } from "../../app/types";
import { useI18n } from "../../i18n";

interface BreadcrumbsProps {
  view: View;
}

export function Breadcrumbs({ view }: BreadcrumbsProps) {
  const { t } = useI18n();
  const tr = (ko: string, en: string, ja = en, zh = en) => t({ ko, en, ja, zh });

  const viewLabels: Record<View, string> = {
    office: tr("오피스", "Office", "オフィス", "办公室"),
    agents: tr("직원관리", "Agents", "社員管理", "员工管理"),
    skills: tr("문서고", "Library", "ライブラリ", "文档库"),
    dashboard: tr("대시보드", "Dashboard", "ダッシュボード", "仪表盘"),
    tasks: tr("업무 관리", "Tasks", "タスク管理", "任务管理"),
    marketing: tr("마케팅 허브", "Marketing Hub", "マーケ팅", "营销中心"),
    connectors: tr("커넥터", "Connectors", "コネクタ", "连接器"),
    "org-guide": tr("조직 가이드", "Org Guide", "組織ガイド", "组织指南"),
    docs: tr("문서", "Docs", "ドキュメント", "文档"),
    "system-console": tr("시스템 콘솔", "System Console", "システムコンソール", "系统终端"),
    settings: tr("설정", "Settings", "設定", "设置"),
  };

  const items = useMemo(() => {
    return [
      { label: "AION", active: false },
      { label: viewLabels[view] || view, active: true },
    ];
  }, [view, viewLabels]);

  return (
    <nav className="flex items-center space-x-2 text-xs font-medium text-muted-foreground">
      {items.map((item, i) => (
        <div key={item.label} className="flex items-center">
          {i > 0 && <span className="mx-2 text-muted-foreground">/</span>}
          <span className={item.active ? "text-primary" : "text-muted-foreground"}>
            {item.label}
          </span>
        </div>
      ))}
    </nav>
  );
}
