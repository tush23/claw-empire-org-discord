import { useCallback, useEffect, useMemo, useState } from "react";
import type { OAuthStatus } from "../api";
import * as api from "../api";
import { localeName, useI18n } from "../i18n";
import type {
  Agent,
  CliModelInfo,
  Department,
  ReasoningLevelOption,
  SubAgent,
  SubTask,
  Task,
  WorkflowPackKey,
} from "../types";
import AgentAvatar from "./AgentAvatar";
import AgentDetailTabContent from "./agent-detail/AgentDetailTabContent";
import { CLI_LABELS, oauthAccountLabel, roleLabel, STATUS_CONFIG, statusLabel } from "./agent-detail/constants";

interface AgentDetailProps {
  agent: Agent;
  agents: Agent[];
  department: Department | undefined;
  departments: Department[];
  tasks: Task[];
  subAgents: SubAgent[];
  subtasks: SubTask[];
  activeOfficeWorkflowPack: WorkflowPackKey;
  onClose: () => void;
  onChat: (agent: Agent) => void;
  onAssignTask: (agentId: string) => void;
  onOpenTerminal?: (taskId: string) => void;
  onAgentUpdated?: () => void;
}

const CLI_MODEL_OVERRIDE_PROVIDERS: Agent["cli_provider"][] = ["claude", "codex", "gemini", "opencode"];
const CODEX_REASONING_FALLBACK_OPTIONS: ReasoningLevelOption[] = [
  { effort: "low", description: "Faster, lower depth" },
  { effort: "medium", description: "Balanced default" },
  { effort: "high", description: "Higher reasoning depth" },
  { effort: "xhigh", description: "Maximum reasoning depth" },
];

export default function AgentDetail({
  agent,
  agents,
  department,
  departments,
  tasks,
  subAgents,
  subtasks,
  activeOfficeWorkflowPack,
  onClose,
  onChat,
  onAssignTask,
  onOpenTerminal,
  onAgentUpdated,
}: AgentDetailProps) {
  const { t, language } = useI18n();
  const [tab, setTab] = useState<"info" | "tasks" | "alba">("info");
  const [editingCli, setEditingCli] = useState(false);
  const [selectedCli, setSelectedCli] = useState(agent.cli_provider);
  const [selectedOAuthAccountId, setSelectedOAuthAccountId] = useState(agent.oauth_account_id ?? "");
  const [selectedApiProviderId, setSelectedApiProviderId] = useState(agent.api_provider_id ?? "");
  const [selectedApiModel, setSelectedApiModel] = useState(agent.api_model ?? "");
  const [selectedCliModel, setSelectedCliModel] = useState(agent.cli_model ?? "");
  const [selectedCliReasoningLevel, setSelectedCliReasoningLevel] = useState(agent.cli_reasoning_level ?? "");
  const [savingCli, setSavingCli] = useState(false);
  const [oauthStatus, setOauthStatus] = useState<OAuthStatus | null>(null);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [cliModels, setCliModels] = useState<Record<string, CliModelInfo[]>>({});
  const [cliModelsLoading, setCliModelsLoading] = useState(false);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [savingPlanningLead, setSavingPlanningLead] = useState(false);
  const [actsAsPlanningLead, setActsAsPlanningLead] = useState(Number(agent.acts_as_planning_leader ?? 0) === 1);

  const agentTasks = tasks.filter((task) => task.assigned_agent_id === agent.id);
  const subtasksByTask = useMemo(() => {
    const grouped: Record<string, SubTask[]> = {};
    for (const subtask of subtasks) {
      if (!grouped[subtask.task_id]) grouped[subtask.task_id] = [];
      grouped[subtask.task_id].push(subtask);
    }
    return grouped;
  }, [subtasks]);
  const agentSubAgents = subAgents.filter((subAgent) => subAgent.parentAgentId === agent.id);
  const statusCfg = STATUS_CONFIG[agent.status] ?? STATUS_CONFIG.idle;
  const oauthProviderKey =
    selectedCli === "copilot" ? "github-copilot" : selectedCli === "antigravity" ? "antigravity" : null;
  const activeOAuthAccounts = useMemo(() => {
    if (!oauthProviderKey || !oauthStatus) return [];
    return (oauthStatus.providers[oauthProviderKey]?.accounts ?? []).filter(
      (account) => account.active && account.status === "active",
    );
  }, [oauthProviderKey, oauthStatus]);
  const requiresOAuthAccount = selectedCli === "copilot" || selectedCli === "antigravity";
  const requiresApiProvider = selectedCli === "api";
  const supportsCliModelOverride = CLI_MODEL_OVERRIDE_PROVIDERS.includes(selectedCli);
  const selectedCliModelOptions = useMemo(() => cliModels[selectedCli] ?? [], [cliModels, selectedCli]);
  const selectedCliModelMeta = useMemo(
    () => selectedCliModelOptions.find((model) => model.slug === selectedCliModel),
    [selectedCliModelOptions, selectedCliModel],
  );
  const codexReasoningOptions = useMemo(() => {
    if (selectedCli !== "codex") return [];
    if (selectedCliModelMeta?.reasoningLevels && selectedCliModelMeta.reasoningLevels.length > 0) {
      return selectedCliModelMeta.reasoningLevels;
    }
    return CODEX_REASONING_FALLBACK_OPTIONS;
  }, [selectedCli, selectedCliModelMeta]);
  const canSaveCli = requiresApiProvider ? false : !requiresOAuthAccount || Boolean(selectedOAuthAccountId);
  const getReasoningDescription = useCallback(
    (effort: string, fallback?: string) => {
      switch (effort) {
        case "low":
          return t({ ko: "빠름, 낮은 깊이", en: "Faster, lower depth", ja: "高速・浅い推論", zh: "更快，较浅推理" });
        case "medium":
          return t({ ko: "균형 기본값", en: "Balanced default", ja: "バランス既定", zh: "均衡默认" });
        case "high":
          return t({ ko: "높은 추론 깊이", en: "Higher reasoning depth", ja: "高い推論深度", zh: "更高推理深度" });
        case "xhigh":
          return t({
            ko: "최대 추론 깊이",
            en: "Maximum reasoning depth",
            ja: "最大推論深度",
            zh: "最高推理深度",
          });
        default:
          return fallback || "";
      }
    },
    [t],
  );

  const xpLevel = Math.floor(agent.stats_xp / 100) + 1;
  const xpProgress = agent.stats_xp % 100;

  useEffect(() => {
    setSelectedCli(agent.cli_provider);
    setSelectedOAuthAccountId(agent.oauth_account_id ?? "");
    setSelectedApiProviderId(agent.api_provider_id ?? "");
    setSelectedApiModel(agent.api_model ?? "");
    setSelectedCliModel(agent.cli_model ?? "");
    setSelectedCliReasoningLevel(agent.cli_reasoning_level ?? "");
    setActsAsPlanningLead(Number(agent.acts_as_planning_leader ?? 0) === 1);
  }, [
    agent.id,
    agent.cli_provider,
    agent.oauth_account_id,
    agent.api_provider_id,
    agent.api_model,
    agent.cli_model,
    agent.cli_reasoning_level,
    agent.acts_as_planning_leader,
  ]);

  useEffect(() => {
    if (!editingCli || !requiresOAuthAccount) return;
    setOauthLoading(true);
    api
      .getOAuthStatus()
      .then(setOauthStatus)
      .catch((err) => console.error("Failed to load OAuth status:", err))
      .finally(() => setOauthLoading(false));
  }, [editingCli, requiresOAuthAccount]);

  useEffect(() => {
    if (!editingCli || !supportsCliModelOverride || Object.keys(cliModels).length > 0) return;
    let cancelled = false;
    setCliModelsLoading(true);
    api
      .getCliModels()
      .then((models) => {
        if (cancelled) return;
        setCliModels(models);
      })
      .catch((err) => console.error("Failed to load CLI models:", err))
      .finally(() => {
        if (!cancelled) setCliModelsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [editingCli, supportsCliModelOverride, cliModels]);

  useEffect(() => {
    if (!requiresOAuthAccount) {
      if (selectedOAuthAccountId) setSelectedOAuthAccountId("");
      return;
    }
    if (activeOAuthAccounts.length === 0) return;
    if (!selectedOAuthAccountId || !activeOAuthAccounts.some((account) => account.id === selectedOAuthAccountId)) {
      setSelectedOAuthAccountId(activeOAuthAccounts[0].id);
    }
  }, [requiresOAuthAccount, activeOAuthAccounts, selectedOAuthAccountId]);

  useEffect(() => {
    if (!supportsCliModelOverride && selectedCliModel) {
      setSelectedCliModel("");
    }
  }, [supportsCliModelOverride, selectedCliModel]);

  useEffect(() => {
    if (selectedCli !== "codex" && selectedCliReasoningLevel) {
      setSelectedCliReasoningLevel("");
      return;
    }
    if (selectedCli === "codex" && selectedCliReasoningLevel) {
      const isValid = codexReasoningOptions.some((level) => level.effort === selectedCliReasoningLevel);
      if (!isValid) setSelectedCliReasoningLevel("");
    }
  }, [selectedCli, selectedCliReasoningLevel, codexReasoningOptions]);

  const handleSaveCli = useCallback(async () => {
    setSavingCli(true);
    try {
      await api.updateAgent(agent.id, {
        cli_provider: selectedCli,
        oauth_account_id: requiresOAuthAccount ? selectedOAuthAccountId || null : null,
        api_provider_id: requiresApiProvider ? selectedApiProviderId || null : null,
        api_model: requiresApiProvider ? selectedApiModel || null : null,
        cli_model: supportsCliModelOverride ? selectedCliModel || null : null,
        cli_reasoning_level: selectedCli === "codex" ? selectedCliReasoningLevel || null : null,
      });
      onAgentUpdated?.();
      setEditingCli(false);
    } catch (error) {
      console.error("Failed to update CLI:", error);
    } finally {
      setSavingCli(false);
    }
  }, [
    agent.id,
    selectedCli,
    requiresOAuthAccount,
    selectedOAuthAccountId,
    requiresApiProvider,
    selectedApiProviderId,
    selectedApiModel,
    supportsCliModelOverride,
    selectedCliModel,
    selectedCliReasoningLevel,
    onAgentUpdated,
  ]);

  const handleCancelCliEdit = useCallback(() => {
    setEditingCli(false);
    setSelectedCli(agent.cli_provider);
    setSelectedOAuthAccountId(agent.oauth_account_id ?? "");
    setSelectedApiProviderId(agent.api_provider_id ?? "");
    setSelectedApiModel(agent.api_model ?? "");
    setSelectedCliModel(agent.cli_model ?? "");
    setSelectedCliReasoningLevel(agent.cli_reasoning_level ?? "");
  }, [
    agent.cli_provider,
    agent.oauth_account_id,
    agent.api_provider_id,
    agent.api_model,
    agent.cli_model,
    agent.cli_reasoning_level,
  ]);

  const resolvePackLabel = useCallback(
    (packKey: WorkflowPackKey) => {
      switch (packKey) {
        case "development":
          return t({ ko: "개발", en: "Development", ja: "開発", zh: "开发" });
        case "novel":
          return t({ ko: "소설", en: "Novel", ja: "小説", zh: "小说" });
        case "report":
          return t({ ko: "리포트", en: "Report", ja: "レポート", zh: "报告" });
        case "video_preprod":
          return t({ ko: "영상 프리프로덕션", en: "Video Pre-production", ja: "動画プリプロ", zh: "视频前期" });
        case "web_research_report":
          return t({ ko: "웹 리서치 리포트", en: "Web Research Report", ja: "Webリサーチ", zh: "网页调研报告" });
        case "roleplay":
          return t({ ko: "역할놀이", en: "Roleplay", ja: "ロールプレイ", zh: "角色扮演" });
        default:
          return packKey;
      }
    },
    [t],
  );

  const handlePlanningLeadToggle = useCallback(
    async (nextChecked: boolean) => {
      if (agent.role !== "team_leader" || savingPlanningLead) return;
      const previous = actsAsPlanningLead;
      setActsAsPlanningLead(nextChecked);
      setSavingPlanningLead(true);

      try {
        await api.updateAgent(agent.id, {
          acts_as_planning_leader: nextChecked ? 1 : 0,
          workflow_pack_key: activeOfficeWorkflowPack,
        });
        onAgentUpdated?.();
      } catch (error) {
        if (
          nextChecked &&
          api.isApiRequestError(error) &&
          error.status === 409 &&
          error.code === "planning_leader_exists"
        ) {
          const details = (error.details ?? {}) as {
            existing_leader?: { name?: string | null; name_ko?: string | null };
            pack_key?: WorkflowPackKey | null;
          };
          const existingLeaderName = String(
            details.existing_leader?.name_ko ||
            details.existing_leader?.name ||
            t({ ko: "기존 리더", en: "current leader" }),
          ).trim();
          const packKey = details.pack_key ?? activeOfficeWorkflowPack;
          const packLabel = resolvePackLabel(packKey);
          const confirmed = window.confirm(
            t({
              ko: `이미 ${existingLeaderName}가 ${packLabel} 오피스팩의 리더입니다. 변경하시겠습니까?`,
              en: `${existingLeaderName} is already the leader for the ${packLabel} office pack. Change leader?`,
              ja: `${existingLeaderName}さんが既に${packLabel}オフィスパックのリーダーです。変更しますか？`,
              zh: `${existingLeaderName} 已是 ${packLabel} 办公包负责人。要变更吗？`,
            }),
          );
          if (confirmed) {
            try {
              await api.updateAgent(agent.id, {
                acts_as_planning_leader: 1,
                workflow_pack_key: activeOfficeWorkflowPack,
                force_planning_leader_override: true,
              });
              onAgentUpdated?.();
              return;
            } catch (overrideError) {
              console.error("Failed to override planning lead:", overrideError);
            }
          }
        } else {
          console.error("Failed to update planning lead:", error);
        }
        setActsAsPlanningLead(previous);
      } finally {
        setSavingPlanningLead(false);
      }
    },
    [
      activeOfficeWorkflowPack,
      agent.id,
      agent.role,
      actsAsPlanningLead,
      onAgentUpdated,
      resolvePackLabel,
      savingPlanningLead,
      t,
    ],
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/60 backdrop-blur-sm">
      <div className="w-[calc(100vw-1.5rem)] max-w-[480px] max-h-[85vh] overflow-hidden rounded-2xl border border-border bg-background shadow-2xl flex flex-col">
        <div
          className="relative px-6 py-5 border-b border-border shrink-0"
          style={{
            background: department ? `linear-gradient(135deg, ${department.color}15, transparent)` : undefined,
          }}
        >
          <button
            onClick={onClose}
            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-muted/50 hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
          >
            ✕
          </button>

          <div className="flex items-center gap-4">
            <div className="relative">
              <AgentAvatar
                agent={agent}
                agents={agents}
                size={64}
                rounded="2xl"
                className={agent.status === "working" ? "animate-agent-work" : ""}
              />
              <div
                className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-background ${agent.status === "working"
                    ? "bg-primary"
                    : agent.status === "idle"
                      ? "bg-emerald-500"
                      : agent.status === "break"
                        ? "bg-amber-500"
                        : "bg-muted-foreground"
                  }`}
              />
            </div>

            <div className="flex-1">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-foreground">{localeName(language, agent)}</h2>
                <span className={`text-[10px] font-bold uppercase tracking-tight px-1.5 py-0.5 rounded border border-primary/20 bg-primary/5 text-primary`}>
                  {statusLabel(statusCfg.label, t)}
                </span>
              </div>
              <div className="text-xs text-muted-foreground mt-0.5 font-medium">
                {department?.icon} {department ? localeName(language, department) : ""} · {roleLabel(agent.role, t)}
              </div>
              {agent.role === "team_leader" && (
                <label className="mt-1 inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-primary/80 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={actsAsPlanningLead}
                    disabled={savingPlanningLead}
                    onChange={(event) => {
                      void handlePlanningLeadToggle(event.target.checked);
                    }}
                    className="h-3.5 w-3.5 rounded border-border bg-muted text-primary focus:ring-primary/50 disabled:opacity-60"
                  />
                  <span>
                    {t({
                      ko: "Planning Lead (기획 리더)",
                      en: "Planning Lead",
                      ja: "企画リード",
                      zh: "企划负责人",
                    })}
                  </span>
                  {savingPlanningLead && (
                    <span className="text-[9px] text-muted-foreground animate-pulse">
                      {t({ ko: "저장중...", en: "Saving...", ja: "保存中...", zh: "保存中..." })}
                    </span>
                  )}
                </label>
              )}
              <div className="text-xs text-muted-foreground mt-1">
                {editingCli ? (
                  <div className="space-y-2 p-2 rounded-lg bg-muted/30 border border-border/50 mt-1">
                    <div className="flex w-full min-w-0 items-center gap-1.5 pb-0.5">
                      <span className="shrink-0 opacity-60">🔧</span>
                      <select
                        value={selectedCli}
                        onChange={(event) => {
                          setSelectedCli(event.target.value as Agent["cli_provider"]);
                          setSelectedCliModel("");
                          setSelectedCliReasoningLevel("");
                        }}
                        className="w-[94px] shrink-0 bg-background text-foreground text-[11px] font-medium rounded px-1.5 py-1 border border-border focus:outline-none focus:border-primary"
                      >
                        {Object.entries(CLI_LABELS).map(([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ))}
                      </select>
                      {cliModelsLoading ? (
                        <span className="text-[10px] text-muted-foreground animate-pulse">
                          {t({
                            ko: "모델 로딩...",
                            en: "Loading models...",
                            ja: "モデル読み込み中...",
                            zh: "正在加载模型...",
                          })}
                        </span>
                      ) : selectedCliModelOptions.length > 0 ? (
                        <select
                          value={selectedCliModel}
                          onChange={(event) => {
                            const nextModel = event.target.value;
                            setSelectedCliModel(nextModel);
                            const nextMeta = selectedCliModelOptions.find((model) => model.slug === nextModel);
                            setSelectedCliReasoningLevel(nextMeta?.defaultReasoningLevel || "");
                          }}
                          className="w-0 min-w-0 flex-1 bg-background text-foreground text-[11px] font-medium rounded px-1.5 py-1 border border-border focus:outline-none focus:border-primary"
                        >
                          <option value="">
                            {t({
                              ko: "기본값(설정창)",
                              en: "Default",
                              ja: "デフォルト",
                              zh: "默认",
                            })}
                          </option>
                          {selectedCliModelOptions.map((model) => (
                            <option key={model.slug} value={model.slug}>
                              {model.displayName || model.slug}
                            </option>
                          ))}
                        </select>
                      ) : null}
                    </div>
                    
                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border/30">
                      <button
                        disabled={savingCli || !canSaveCli}
                        onClick={() => {
                          void handleSaveCli();
                        }}
                        className="text-[10px] font-bold px-2.5 py-1 bg-primary text-primary-foreground rounded-md shadow-sm transition-all hover:bg-primary/90 disabled:opacity-50"
                      >
                        {savingCli ? "..." : t({ ko: "저장", en: "Save", ja: "保存", zh: "保存" })}
                      </button>
                      <button
                        onClick={handleCancelCliEdit}
                        className="text-[10px] font-bold px-2.5 py-1 bg-muted text-muted-foreground rounded-md transition-all hover:bg-muted/80"
                      >
                        {t({ ko: "취소", en: "Cancel", ja: "キャンセル", zh: "取消" })}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => setEditingCli(true)}
                    className="flex items-center gap-1.5 hover:text-primary transition-colors py-0.5 group"
                    title={t({
                      ko: "클릭하여 CLI 변경",
                      en: "Click to change CLI",
                      ja: "クリックして CLI を変更",
                      zh: "点击更改 CLI",
                    })}
                  >
                    <span className="opacity-60">🔧</span>
                    <span className="font-medium">
                      {agent.cli_provider === "api" && agent.api_model
                        ? `API: ${agent.api_model}`
                        : agent.cli_model &&
                          CLI_MODEL_OVERRIDE_PROVIDERS.includes(agent.cli_provider) &&
                          agent.cli_provider !== "api"
                          ? `${CLI_LABELS[agent.cli_provider] ?? agent.cli_provider} · ${agent.cli_model}${agent.cli_provider === "codex" && agent.cli_reasoning_level ? ` (${agent.cli_reasoning_level})` : ""}`
                          : agent.cli_provider === "codex" && agent.cli_reasoning_level
                            ? `${CLI_LABELS[agent.cli_provider] ?? agent.cli_provider} · (${agent.cli_reasoning_level})`
                            : (CLI_LABELS[agent.cli_provider] ?? agent.cli_provider)}
                    </span>
                    <span className="text-[9px] opacity-0 group-hover:opacity-100 ml-0.5 transition-opacity italic">✏️ edit</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2">
            <span className="text-[10px] text-primary font-black tracking-tighter">LV.{xpLevel}</span>
            <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden border border-border/30">
              <div
                className="h-full bg-primary rounded-full transition-all duration-1000 shadow-[0_0_8px_rgba(var(--primary),0.4)]"
                style={{ width: `${xpProgress}%` }}
              />
            </div>
            <span className="text-[10px] text-muted-foreground font-mono font-bold">{agent.stats_xp} XP</span>
          </div>
        </div>

        <div className="flex bg-muted/20 shrink-0">
          {[
            { key: "info", label: t({ ko: "정보", en: "Info", ja: "情報", zh: "信息" }) },
            {
              key: "tasks",
              label: `${t({ ko: "업무", en: "Tasks", ja: "タスク", zh: "任务" })} (${agentTasks.length})`,
            },
            {
              key: "alba",
              label: `${t({ ko: "알바생", en: "Sub-agents", ja: "サブエージェント", zh: "子代理" })} (${agentSubAgents.length})`,
            },
          ].map((tabItem) => (
            <button
              key={tabItem.key}
              onClick={() => setTab(tabItem.key as typeof tab)}
              className={`flex-1 py-3 text-xs font-bold uppercase tracking-wider transition-all border-b-2 ${tab === tabItem.key ? "text-primary border-primary bg-primary/5" : "text-muted-foreground border-transparent hover:text-foreground hover:bg-muted/30"
                }`}
            >
              {tabItem.label}
            </button>
          ))}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto">
          <div className="p-4">
            <AgentDetailTabContent
              tab={tab}
              t={t}
              language={language}
              agent={agent}
              departments={departments}
              agentTasks={agentTasks}
              agentSubAgents={agentSubAgents}
              subtasksByTask={subtasksByTask}
              expandedTaskId={expandedTaskId}
              setExpandedTaskId={setExpandedTaskId}
              onChat={onChat}
              onAssignTask={onAssignTask}
              onOpenTerminal={onOpenTerminal}
            />
          </div>
        </div>

        <div className="p-5 border-t border-border bg-muted/30 backdrop-blur-md shrink-0">
          <div className="flex gap-3">
            <button
              onClick={() => onChat(agent)}
              className="flex-1 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold uppercase tracking-widest transition-all hover:bg-primary/90 hover:scale-[1.02] active:scale-[0.98] shadow-lg shadow-primary/20"
            >
              💬 {t({ ko: "대화하기", en: "Chat", ja: "チャット", zh: "对话" })}
            </button>
            <button
              onClick={() => onAssignTask(agent.id)}
              className="flex-1 py-2.5 rounded-xl bg-background border border-primary/30 text-primary text-xs font-bold uppercase tracking-widest transition-all hover:bg-primary/5 hover:scale-[1.02] active:scale-[0.98] shadow-md shadow-primary/5"
            >
              📋 {t({ ko: "업무 배정", en: "Assign Task", ja: "タスク割り当て", zh: "分配任务" })}
            </button>
          </div>
          {agent.status === "working" && agent.current_task_id && onOpenTerminal && (
            <button
              onClick={() => onOpenTerminal(agent.current_task_id!)}
              className="w-full mt-3 py-2 rounded-lg bg-muted border border-border text-foreground text-[11px] font-bold uppercase tracking-wider transition-all hover:bg-muted/80 flex items-center justify-center gap-2"
            >
              &#128421; {t({ ko: "터미널 보기", en: "View Terminal", ja: "ターミナル表示", zh: "查看终端" })}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
