import { useState, useRef, useEffect, useMemo } from "react";
import type { Task } from "../types";
import { useI18n } from "../i18n";
import { priorityIcon, taskStatusLabel, type TFunction } from "./taskboard/constants";

interface TaskSelectProps {
  value: string;
  onChange: (taskId: string) => void;
  tasks: Task[];
  placeholder?: string;
  className?: string;
}

export default function TaskSelect({ value, onChange, tasks, placeholder, className = "" }: TaskSelectProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredTasks = useMemo(() => {
    const query = search.toLowerCase().trim();
    if (!query) return tasks.slice(0, 50);
    return tasks
      .filter((task) => task.title.toLowerCase().includes(query) || task.id.toLowerCase().includes(query))
      .slice(0, 50);
  }, [tasks, search]);

  const selectedTask = tasks.find((t) => t.id === value);

  const defaultPlaceholder = t({
    ko: "상위 업무 선택",
    en: "Select Parent Task",
    ja: "親タスクを選択",
    zh: "选择上级任务",
  });

  return (
    <div className={`relative ${className}`} ref={wrapperRef}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between rounded-lg border border-border bg-card px-3 py-2 text-left text-sm text-foreground outline-none transition focus:border-primary/30 focus:ring-1 focus:ring-primary"
      >
        <div className="flex-1 truncate">
          {selectedTask ? (
            <div className="flex items-center gap-2 truncate">
              <span>{priorityIcon(selectedTask.priority)}</span>
              <span className="truncate font-medium">{selectedTask.title}</span>
            </div>
          ) : (
            <span className="text-muted-foreground">{placeholder || defaultPlaceholder}</span>
          )}
        </div>
        <span className="ml-2 text-[10px] text-muted-foreground">▼</span>
      </button>

      {open && (
        <div className="absolute z-50 mt-1 max-h-80 w-full flex flex-col overflow-hidden rounded-lg border border-border bg-card shadow-2xl">
          <div className="p-2 border-b border-border">
            <input
              autoFocus
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t({ ko: "검색...", en: "Search...", ja: "検索...", zh: "搜索..." })}
              className="w-full rounded bg-background px-2 py-1.5 text-xs text-foreground outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
          <div className="flex-1 overflow-y-auto py-1">
            <button
              type="button"
              onClick={() => {
                onChange("");
                setOpen(false);
                setSearch("");
              }}
              className="w-full px-3 py-2 text-left text-xs text-muted-foreground transition hover:bg-muted"
            >
              {t({ ko: "-- 선택 안 함 --", en: "-- None --", ja: "-- 選択なし --", zh: "-- 无 --" })}
            </button>
            {filteredTasks.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                {t({ ko: "검색 결과가 없습니다", en: "No tasks found", ja: "タスクが見つかりません", zh: "未找到任务" })}
              </div>
            ) : (
              filteredTasks.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => {
                    onChange(task.id);
                    setOpen(false);
                    setSearch("");
                  }}
                  className={`flex w-full flex-col px-3 py-2 text-left transition hover:bg-muted ${
                    value === task.id ? "bg-muted" : ""
                  }`}
                >
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-xs">{priorityIcon(task.priority)}</span>
                    <span className="truncate text-xs font-medium text-foreground">{task.title}</span>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                    <span className="font-mono">{task.id.slice(0, 8)}</span>
                    <span>·</span>
                    <span>{taskStatusLabel(task.status, t as any)}</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
