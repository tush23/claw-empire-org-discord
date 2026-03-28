import { useEffect, useState, useCallback } from "react";
import type { Agent } from "../types";
import type { ActiveAgentInfo, CliProcessInfo } from "../api";
import type { UiLanguage } from "../i18n";
import { pickLang, localeName } from "../i18n";
import { getActiveAgents, getCliProcesses, killCliProcess, stopTask } from "../api";
import AgentAvatar from "./AgentAvatar";

interface AgentStatusPanelProps {
  agents: Agent[];
  uiLanguage: UiLanguage;
  onClose: () => void;
}

function fmtElapsed(seconds: number | null): string {
  if (seconds === null || seconds < 0) return "-";
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${h}h ${m}m`;
}

function fmtTime(ts: number | null | undefined): string {
  if (!ts) return "-";
  const d = new Date(ts);
  if (isNaN(d.getTime())) return "-";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function displayCliProvider(provider: CliProcessInfo["provider"]): string {
  if (provider === "claude") return "Claude";
  if (provider === "codex") return "Codex";
  if (provider === "gemini") return "Gemini";
  if (provider === "node") return "Node";
  if (provider === "python") return "Python";
  return "OpenCode";
}

export default function AgentStatusPanel({ agents, uiLanguage, onClose }: AgentStatusPanelProps) {
  const t = (text: { ko: string; en: string; ja?: string; zh?: string }) => pickLang(uiLanguage, text);
  const [activeAgents, setActiveAgents] = useState<ActiveAgentInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [killing, setKilling] = useState<Set<string>>(new Set());
  const [inspectorMode, setInspectorMode] = useState<"idle_cli" | "script" | null>(null);
  const [cliProcesses, setCliProcesses] = useState<CliProcessInfo[]>([]);
  const [cliLoading, setCliLoading] = useState(false);
  const [killingCliPids, setKillingCliPids] = useState<Set<number>>(new Set());

  const refresh = useCallback(() => {
    getActiveAgents()
      .then(setActiveAgents)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const refreshCli = useCallback(() => {
    setCliLoading(true);
    getCliProcesses()
      .then(setCliProcesses)
      .catch(console.error)
      .finally(() => setCliLoading(false));
  }, []);

  useEffect(() => {
    refresh();
    let interval: ReturnType<typeof setInterval>;
    function start() {
      interval = setInterval(refresh, 5000);
    }
    function onVis() {
      clearInterval(interval);
      if (!document.hidden) {
        refresh();
        start();
      }
    }
    start();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [refresh]);

  useEffect(() => {
    if (!inspectorMode) return;
    refreshCli();
    let interval: ReturnType<typeof setInterval>;
    function start() {
      interval = setInterval(refreshCli, 5000);
    }
    function onVis() {
      clearInterval(interval);
      if (!document.hidden) {
        refreshCli();
        start();
      }
    }
    start();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [inspectorMode, refreshCli]);

  const handleKill = async (taskId: string) => {
    if (!taskId || killing.has(taskId)) return;
    setKilling((prev) => new Set(prev).add(taskId));
    try {
      await stopTask(taskId);
      // 잠시 후 새로고침
      setTimeout(refresh, 1000);
    } catch (e) {
      console.error("Failed to stop task:", e);
    } finally {
      setKilling((prev) => {
        const next = new Set(prev);
        next.delete(taskId);
        return next;
      });
    }
  };

  const handleKillCliProcess = async (pid: number) => {
    if (!Number.isFinite(pid) || pid <= 0 || killingCliPids.has(pid)) return;
    setKillingCliPids((prev) => new Set(prev).add(pid));
    try {
      await killCliProcess(pid);
      setTimeout(refreshCli, 600);
      setTimeout(refresh, 800);
    } catch (e) {
      console.error("Failed to kill CLI process:", e);
    } finally {
      setKillingCliPids((prev) => {
        const next = new Set(prev);
        next.delete(pid);
        return next;
      });
    }
  };

  const visibleCliProcesses =
    inspectorMode === "script"
      ? cliProcesses.filter((proc) => proc.provider === "node" || proc.provider === "python")
      : cliProcesses.filter((proc) => proc.provider !== "node" && proc.provider !== "python");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/60 backdrop-blur-sm" onClick={onClose}>
      <div
        className={`relative mx-4 w-full rounded-2xl border border-primary/30 bg-background shadow-2xl shadow-primary/10 transition-all duration-300 ${
          inspectorMode ? "max-w-3xl" : "max-w-lg"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4 bg-muted/20">
          <div className="flex items-center gap-3">
            <span className="text-2xl">&#x1F6E0;</span>
            <h2 className="text-lg font-bold text-foreground">
              {t({ ko: "활성 에이전트", en: "Active Agents", ja: "アクティブエージェント", zh: "活跃代理" })}
            </h2>
            <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-bold text-primary tracking-tight">
              {activeAgents.length}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={(e) => {
                e.stopPropagation();
                const nextMode = inspectorMode === "script" ? null : "script";
                setInspectorMode(nextMode);
                if (nextMode) refreshCli();
              }}
              className={`flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold uppercase tracking-tight transition active:scale-95 ${
                inspectorMode === "script"
                  ? "border-accent/40 bg-accent/20 text-accent-foreground shadow-sm"
                  : "border-border text-muted-foreground hover:border-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
              title={t({ ko: "Script 조회", en: "Script Inspector", ja: "Script確認", zh: "Script查看" })}
            >
              <span>{t({ ko: "Script조회", en: "Script", ja: "Script", zh: "Script" })}</span>
              <span aria-hidden className="ml-1 opacity-60">&#x2699;</span>
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                const nextMode = inspectorMode === "idle_cli" ? null : "idle_cli";
                setInspectorMode(nextMode);
                if (nextMode) refreshCli();
              }}
              className={`flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold uppercase tracking-tight transition active:scale-95 ${
                inspectorMode === "idle_cli"
                  ? "border-primary/40 bg-primary/20 text-primary shadow-sm"
                  : "border-border text-muted-foreground hover:border-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
              title={t({ ko: "유휴 CLI 조회", en: "Idle CLI Inspector", ja: "アイドルCLI確認", zh: "闲置CLI查看" })}
            >
              <span>{t({ ko: "유휴CLI조회", en: "Idle CLI", ja: "アイドルCLI", zh: "闲置CLI" })}</span>
              <span aria-hidden className="ml-1 opacity-60">&#x1F5A5;</span>
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                refresh();
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground active:scale-90"
              title={t({ ko: "새로고침", en: "Refresh", ja: "リフレッシュ", zh: "刷新" })}
            >
              &#x21BB;
            </button>
            <button
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground active:scale-90"
            >
              &#x2715;
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="max-h-[70vh] overflow-y-auto">
          {inspectorMode && (
            <div className="border-b border-border bg-muted/30 px-4 py-3">
              <div className="mb-2 flex items-center justify-between px-1">
                <span className="text-[10px] font-black uppercase tracking-[0.1em] text-muted-foreground">
                  {inspectorMode === "script"
                    ? t({
                        ko: "실행 중인 Script",
                        en: "Running Script Processes",
                        ja: "実行中Script",
                        zh: "运行中的Script",
                      })
                    : t({
                        ko: "실행 중인 유휴CLI",
                        en: "Running Idle CLI Processes",
                        ja: "実行中アイドルCLI",
                        zh: "运行中的闲置CLI",
                      })}
                </span>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">
                    {visibleCliProcesses.length}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      refreshCli();
                    }}
                    className="rounded-md border border-border px-2 py-0.5 text-[10px] font-bold text-muted-foreground uppercase tracking-tight transition hover:bg-muted hover:text-foreground"
                  >
                    {t({ ko: "새로고침", en: "Refresh", ja: "更新", zh: "刷新" })}
                  </button>
                </div>
              </div>
              {cliLoading && visibleCliProcesses.length === 0 ? (
                <div className="py-4 text-center text-xs text-muted-foreground animate-pulse italic">
                  {inspectorMode === "script"
                    ? t({
                        ko: "Script 목록 불러오는 중...",
                        en: "Loading script list...",
                        ja: "Script一覧を読み込み中...",
                        zh: "正在加载Script列表...",
                      })
                    : t({
                        ko: "유휴 CLI 목록 불러오는 중...",
                        en: "Loading idle CLI list...",
                        ja: "アイドルCLI一覧を読み込み中...",
                        zh: "正在加载闲置CLI列表...",
                      })}
                </div>
              ) : visibleCliProcesses.length === 0 ? (
                <div className="py-4 text-center text-xs text-muted-foreground italic opacity-60">
                  {inspectorMode === "script"
                    ? t({
                        ko: "실행 중인 Script가 없습니다",
                        en: "No running script process",
                        ja: "実行中Scriptなし",
                        zh: "没有运行中的Script进程",
                      })
                    : t({
                        ko: "실행 중인 유휴 CLI가 없습니다",
                        en: "No running idle CLI",
                        ja: "実行中アイドルCLIなし",
                        zh: "没有运行中的闲置CLI",
                      })}
                </div>
              ) : (
                <div className="max-h-56 divide-y divide-border/50 overflow-y-auto rounded-xl border border-border bg-card shadow-inner">
                  {visibleCliProcesses.map((proc) => {
                    const isKilling = killingCliPids.has(proc.pid);
                    const agentName =
                      uiLanguage === "ko" ? proc.agent_name_ko || proc.agent_name || "-" : proc.agent_name || "-";
                    const commandText = proc.command || proc.executable;
                    const displayTitle = proc.task_title && proc.task_title !== commandText ? proc.task_title : null;
                    return (
                      <div key={proc.pid} className="px-4 py-3 transition-colors hover:bg-muted/5">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 text-[10px] font-bold">
                              <span className="rounded bg-primary/10 px-1.5 py-0.5 text-primary">
                                {displayCliProvider(proc.provider)}
                              </span>
                              <span className="text-muted-foreground/70 font-mono">PID {proc.pid}</span>
                              {proc.is_idle ? (
                                <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-amber-500 uppercase">
                                  {t({ ko: "유휴", en: "Idle", ja: "アイドル", zh: "空闲" })}
                                </span>
                              ) : (
                                <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-emerald-500 uppercase">
                                  {t({ ko: "활성", en: "Active", ja: "稼働中", zh: "活跃" })}
                                </span>
                              )}
                            </div>
                            {displayTitle ? (
                              <p className="mt-1.5 text-xs font-bold text-foreground/90 break-all">{displayTitle}</p>
                            ) : null}
                            <p
                              className="mt-1 overflow-x-auto font-mono text-[10px] leading-relaxed text-muted-foreground/80 whitespace-pre-wrap break-all border-l-2 border-border pl-2"
                              title={commandText}
                            >
                              {commandText}
                            </p>
                            <div className="mt-2 flex flex-wrap items-center gap-3 text-[10px] font-medium text-muted-foreground/60 uppercase tracking-tight">
                              <span>
                                {t({ ko: "담당", en: "Agent", ja: "担当", zh: "代理" })}: <span className="text-foreground/70">{agentName}</span>
                              </span>
                              <span>
                                {t({ ko: "작업", en: "Task", ja: "タスク", zh: "任务" })}: <span className="text-foreground/70">{proc.task_status || "-"}</span>
                              </span>
                              <span>Idle: <span className="font-mono text-foreground/70">{fmtElapsed(proc.idle_seconds)}</span></span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleKillCliProcess(proc.pid)}
                            disabled={isKilling}
                            className={`flex-shrink-0 rounded-lg border px-3 py-1.5 text-[10px] font-black uppercase tracking-widest transition-all active:scale-95 ${
                              isKilling
                                ? "cursor-not-allowed border-border bg-muted text-muted-foreground opacity-50"
                                : "border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive hover:text-destructive-foreground hover:shadow-lg shadow-destructive/20"
                            }`}
                          >
                            {isKilling
                              ? t({ ko: "...", en: "...", ja: "...", zh: "..." })
                              : t({ ko: "Kill", en: "Kill", ja: "Kill", zh: "Kill" })}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-20 animate-pulse">
              <div className="text-sm font-medium text-muted-foreground italic">
                {t({ ko: "에이전트 정보를 불러오는 중...", en: "Synchronizing agent data...", ja: "情報を読み込み中...", zh: "正在同步数据..." })}
              </div>
            </div>
          ) : activeAgents.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center opacity-60">
              <span className="mb-3 text-5xl">🏝️</span>
              <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                {t({
                  ko: "현재 활성 노드 없음",
                  en: "No active nodes found",
                  ja: "アクティブなノードなし",
                  zh: "无活跃节点",
                })}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/20 bg-background">
              {activeAgents.map((ag) => {
                const fullAgent = agents.find((a) => a.id === ag.id);
                const agentName = localeName(uiLanguage, ag);
                const deptName = localeName(uiLanguage, { name: ag.dept_name, name_ko: ag.dept_name_ko });
                const isKilling = ag.task_id ? killing.has(ag.task_id) : false;
                const idleText = ag.idle_seconds !== null ? fmtElapsed(ag.idle_seconds) : "-";
                const isIdle = ag.idle_seconds !== null && ag.idle_seconds > 300; // 5분 이상 idle

                return (
                  <div key={ag.id} className="px-6 py-4 transition-colors hover:bg-muted/5 group">
                    <div className="flex items-center gap-4">
                      <AgentAvatar agent={fullAgent} agents={agents} size={44} rounded="xl" className="shadow-sm border border-border/50 group-hover:border-primary/30 transition-colors" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-foreground group-hover:text-primary transition-colors">{agentName}</span>
                          <span className="rounded-md bg-muted px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-muted-foreground border border-border/50">
                            {deptName}
                          </span>
                          <span className="rounded-md bg-primary/5 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-tight text-primary/70 border border-primary/10">
                            {ag.cli_provider}
                          </span>
                        </div>
                        {ag.task_title && <p className="mt-1 truncate text-xs font-medium text-foreground/70 leading-tight">{ag.task_title}</p>}
                        <div className="mt-2 flex flex-wrap items-center gap-4 text-[10px] font-bold text-muted-foreground/60 uppercase tracking-tighter">
                          {ag.has_active_process ? (
                            <span className="flex items-center gap-1.5 text-primary/80">
                              <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-primary shadow-[0_0_5px_rgba(var(--primary),0.5)]" />
                              {t({ ko: "프로세스 활성", en: "Active", ja: "アクティブ", zh: "激活" })}
                            </span>
                          ) : (
                            <span className="flex items-center gap-1.5 text-amber-500/80">
                              <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-500 opacity-60" />
                              {t({ ko: "프로세스 없음", en: "No Process", ja: "プロセスなし", zh: "无进程" })}
                            </span>
                          )}
                          <span>
                            {t({ ko: "마지막 응답", en: "Last Activity", ja: "最終応答", zh: "最近活动" })}:{" "}
                            <span className="font-mono text-foreground/60">{fmtTime(ag.last_activity_at)}</span>
                          </span>
                          <span className={isIdle ? "text-amber-500" : ""}>Idle: <span className="font-mono text-foreground/60">{idleText}</span></span>
                        </div>
                      </div>
                      {ag.task_id && (
                        <button
                          onClick={() => handleKill(ag.task_id!)}
                          disabled={isKilling}
                          className={`flex-shrink-0 rounded-xl px-4 py-2 text-[10px] font-black uppercase tracking-widest transition-all active:scale-95 ${
                            isKilling
                              ? "bg-muted text-muted-foreground cursor-not-allowed opacity-50"
                              : "bg-destructive/10 border border-destructive/20 text-destructive hover:bg-destructive hover:text-destructive-foreground hover:shadow-lg shadow-destructive/20"
                          }`}
                        >
                          {isKilling
                            ? t({ ko: "...", en: "...", ja: "...", zh: "..." })
                            : t({ ko: "강제 중지", en: "Kill", ja: "強制停止", zh: "强制停止" })}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-border bg-muted/20 px-6 py-4 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="h-1.5 w-1.5 rounded-full bg-primary/40 animate-pulse" />
              <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/60">
                {t({
                  ko: "5초마다 자동 갱신 중",
                  en: "Real-time sync active (5s)",
                  ja: "5秒おきに同期中",
                  zh: "实时同步中 (5秒)",
                })}
              </span>
            </div>
            <button
              onClick={onClose}
              className="rounded-xl bg-muted border border-border px-6 py-2 text-xs font-black uppercase tracking-[0.1em] text-muted-foreground transition-all hover:bg-muted/80 hover:text-foreground active:scale-95"
            >
              {t({ ko: "닫기", en: "Close", ja: "閉じる", zh: "关闭" })}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
