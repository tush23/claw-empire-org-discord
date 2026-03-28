import { useEffect, useMemo, useState } from "react";
import type { UiLanguage } from "../i18n";
import { pickLang } from "../i18n";
import type { Agent } from "../types";
import AgentAvatar, { buildSpriteMap } from "./AgentAvatar";
import MessageContent from "./MessageContent";
import type { DecisionInboxItem } from "./chat/decision-inbox";
import { formatDecisionInboxTime as formatTime, type DecisionInboxModalProps } from "./chat/decision-inbox-modal.meta";

export default function DecisionInboxModal({
  open,
  loading,
  items,
  agents,
  busyKey,
  uiLanguage,
  onClose,
  onRefresh,
  onReplyOption,
  onOpenChat,
}: DecisionInboxModalProps) {
  const t = (text: { ko: string; en: string; ja?: string; zh?: string }) => pickLang(uiLanguage, text);
  const isKorean = uiLanguage.startsWith("ko");
  const spriteMap = useMemo(() => buildSpriteMap(agents), [agents]);
  const agentById = useMemo(() => {
    const map = new Map<string, Agent>();
    for (const agent of agents) map.set(agent.id, agent);
    return map;
  }, [agents]);
  const [followupTarget, setFollowupTarget] = useState<{
    itemId: string;
    optionNumber: number;
  } | null>(null);
  const [followupDraft, setFollowupDraft] = useState("");
  const [reviewPickSelections, setReviewPickSelections] = useState<Record<string, number[]>>({});
  const [reviewPickDrafts, setReviewPickDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) {
      setFollowupTarget(null);
      setFollowupDraft("");
      setReviewPickSelections({});
      setReviewPickDrafts({});
      return;
    }
    if (!followupTarget) return;
    const stillExists = items.some((entry) => entry.id === followupTarget.itemId);
    if (!stillExists) {
      setFollowupTarget(null);
      setFollowupDraft("");
    }
  }, [open, followupTarget, items]);

  useEffect(() => {
    setReviewPickSelections((prev) => {
      const keep = new Set(items.map((item) => item.id));
      const next: Record<string, number[]> = {};
      let changed = false;
      for (const [itemId, nums] of Object.entries(prev)) {
        if (!keep.has(itemId)) {
          changed = true;
          continue;
        }
        next[itemId] = nums;
      }
      return changed ? next : prev;
    });
    setReviewPickDrafts((prev) => {
      const keep = new Set(items.map((item) => item.id));
      const next: Record<string, string> = {};
      let changed = false;
      for (const [itemId, draft] of Object.entries(prev)) {
        if (!keep.has(itemId)) {
          changed = true;
          continue;
        }
        next[itemId] = draft;
      }
      return changed ? next : prev;
    });
  }, [items]);

  const followupItem = useMemo(
    () => (followupTarget ? (items.find((entry) => entry.id === followupTarget.itemId) ?? null) : null),
    [followupTarget, items],
  );
  const followupBusyKey = followupTarget ? `${followupTarget.itemId}:${followupTarget.optionNumber}` : null;
  const isFollowupSubmitting = followupBusyKey ? busyKey === followupBusyKey : false;
  const canSubmitFollowup = !!(followupItem && followupDraft.trim() && !isFollowupSubmitting);

  function handleOptionClick(item: DecisionInboxItem, optionNumber: number, action?: string) {
    if (action === "add_followup_request") {
      setFollowupTarget({ itemId: item.id, optionNumber });
      setFollowupDraft("");
      return;
    }
    onReplyOption(item, optionNumber);
  }

  function handleSubmitFollowup() {
    if (!followupItem || !followupTarget) return;
    const note = followupDraft.trim();
    if (!note) return;
    onReplyOption(followupItem, followupTarget.optionNumber, { note });
    setFollowupTarget(null);
    setFollowupDraft("");
  }

  function handleCancelFollowup() {
    setFollowupTarget(null);
    setFollowupDraft("");
  }

  function getReviewPickOptions(item: DecisionInboxItem) {
    return item.options.filter((option) => option.action === "apply_review_pick");
  }

  function getReviewSkipOption(item: DecisionInboxItem) {
    return item.options.find((option) => option.action === "skip_to_next_round");
  }

  function toggleReviewPick(itemId: string, optionNumber: number) {
    setReviewPickSelections((prev) => {
      const current = prev[itemId] ?? [];
      const exists = current.includes(optionNumber);
      const nextList = exists
        ? current.filter((num) => num !== optionNumber)
        : [...current, optionNumber].sort((a, b) => a - b);
      return {
        ...prev,
        [itemId]: nextList,
      };
    });
  }

  function setReviewDraft(itemId: string, value: string) {
    setReviewPickDrafts((prev) => ({
      ...prev,
      [itemId]: value,
    }));
  }

  function clearReviewInput(itemId: string) {
    setReviewPickSelections((prev) => {
      if (!(itemId in prev)) return prev;
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
    setReviewPickDrafts((prev) => {
      if (!(itemId in prev)) return prev;
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
  }

  function handleSubmitReviewPick(item: DecisionInboxItem) {
    const pickOptions = getReviewPickOptions(item);
    const selected = reviewPickSelections[item.id] ?? [];
    const extraNote = (reviewPickDrafts[item.id] ?? "").trim();
    const optionNumber = selected[0] ?? pickOptions[0]?.number;
    if (!optionNumber) return;
    if (selected.length <= 0 && !extraNote) {
      window.alert(
        t({
          ko: "최소 1개 선택하거나 추가 의견을 입력해 주세요.",
          en: "Pick at least one option or enter an extra note.",
          ja: "少なくとも1件を選択するか、追加意見を入力してください。",
          zh: "请至少选择一项或输入补充意见。",
        }),
      );
      return;
    }
    onReplyOption(item, optionNumber, {
      selected_option_numbers: selected,
      ...(extraNote ? { note: extraNote } : {}),
    });
    clearReviewInput(item.id);
  }

  function handleSkipReviewRound(item: DecisionInboxItem) {
    const skipOption = getReviewSkipOption(item);
    if (!skipOption) return;
    clearReviewInput(item.id);
    onReplyOption(item, skipOption.number);
  }

  const getKindLabel = (kind: DecisionInboxItem["kind"]) => {
    if (kind === "project_review_ready") {
      return t({ ko: "프로젝트 의사결정", en: "Project Decision", ja: "プロジェクト判断", zh: "项目决策" });
    }
    if (kind === "task_timeout_resume") {
      return t({ ko: "중단 작업 재개", en: "Timeout Resume", ja: "中断タスク再開", zh: "超时任务续跑" });
    }
    if (kind === "review_round_pick") {
      return t({
        ko: "리뷰 라운드 의사결정",
        en: "Review Round Decision",
        ja: "レビューラウンド判断",
        zh: "评审轮次决策",
      });
    }
    return t({ ko: "에이전트 요청", en: "Agent Request", ja: "エージェント要請", zh: "代理请求" });
  };
  const getKindAvatarFallback = (kind: DecisionInboxItem["kind"]) => {
    if (kind === "project_review_ready") return "🧑‍💼";
    if (kind === "task_timeout_resume") return "⏱️";
    if (kind === "review_round_pick") return "🧾";
    return "🤖";
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/60 backdrop-blur-sm" onClick={onClose}>
      <div
        className="relative mx-4 w-full max-w-3xl rounded-2xl border border-primary/20 bg-background shadow-2xl shadow-primary/5 overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border/50 px-6 py-4 bg-muted/30 shrink-0">
          <div className="flex items-center gap-3">
            <span className="text-2xl">🧭</span>
            <h2 className="text-lg font-bold text-foreground">
              {t({ ko: "미결 의사결정", en: "Pending Decisions", ja: "未決の意思決定", zh: "待处理决策" })}
            </h2>
            <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-bold text-primary tracking-tight">
              {items.length}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onRefresh}
              className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              {t({ ko: "새로고침", en: "Refresh", ja: "更新", zh: "刷新" })}
            </button>
            <button
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {loading ? (
            <div className="py-16 text-center text-sm text-muted-foreground animate-pulse">
              {t({
                ko: "미결 목록 불러오는 중...",
                en: "Loading pending decisions...",
                ja: "未決一覧を読み込み中...",
                zh: "正在加载待处理决策...",
              })}
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center text-sm text-muted-foreground flex flex-col items-center gap-2 opacity-60">
              <span className="text-4xl">🏝️</span>
              {t({
                ko: "현재 미결 의사결정이 없습니다.",
                en: "No pending decisions right now.",
                ja: "現在、未決の意思決定はありません。",
                zh: "当前没有待处理决策。",
              })}
            </div>
          ) : (
            <div className="space-y-4">
              {items.map((item) => (
                <div key={item.id} className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
                  <div className="bg-muted/20 px-4 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-border/50">
                    {(() => {
                      const agent = item.agentId ? agentById.get(item.agentId) : undefined;
                      return (
                        <div className="flex min-w-0 items-center gap-3">
                          {agent ? (
                            <AgentAvatar
                              agent={agent}
                              spriteMap={spriteMap}
                              size={36}
                              className="border border-border bg-background"
                            />
                          ) : (
                            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-background text-lg">
                              {item.agentAvatar || getKindAvatarFallback(item.kind)}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-foreground">
                              {isKorean ? item.agentNameKo : item.agentName}
                            </p>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-bold text-primary/80 uppercase tracking-tighter bg-primary/5 px-1.5 py-0.5 rounded border border-primary/10">
                                {getKindLabel(item.kind)}
                              </span>
                              <span className="text-[10px] text-muted-foreground font-medium">{formatTime(item.createdAt, uiLanguage)}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                    {item.agentId ? (
                      <button
                        onClick={() => onOpenChat(item.agentId!)}
                        className="rounded-lg border border-border px-3 py-1.5 text-[11px] font-semibold text-muted-foreground transition hover:border-primary/50 hover:bg-primary/5 hover:text-primary active:scale-95"
                      >
                        {t({ ko: "채팅 열기", en: "Open Chat", ja: "チャットを開く", zh: "打开聊天" })}
                      </button>
                    ) : null}
                  </div>

                  <div className="p-4 bg-background space-y-4">
                    <div className="rounded-xl border border-border/50 bg-muted/10 px-4 py-3 text-sm leading-relaxed text-foreground/90 italic">
                      <MessageContent content={item.requestContent} />
                    </div>

                    <div className="space-y-2">
                      {item.kind === "review_round_pick" ? (
                        (() => {
                          if (item.options.length === 0) {
                            return (
                              <p className="rounded-lg border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground text-center">
                                {t({
                                  ko: "기획팀장 의견 취합중...",
                                  en: "Planning lead is consolidating opinions...",
                                  ja: "企画リードが意見を集約中...",
                                  zh: "规划负责人正在汇总意见...",
                                })}
                              </p>
                            );
                          }
                          const pickOptions = getReviewPickOptions(item);
                          const skipOption = getReviewSkipOption(item);
                          const selected = reviewPickSelections[item.id] ?? [];
                          const selectedCount = selected.length;
                          const draft = reviewPickDrafts[item.id] ?? "";
                          const isItemBusy = Boolean(busyKey?.startsWith(`${item.id}:`));
                          return (
                            <div className="space-y-3">
                              <div className="grid gap-2">
                                {pickOptions.map((option) => {
                                  const selectedFlag = selected.includes(option.number);
                                  return (
                                    <button
                                      key={`${item.id}:${option.number}`}
                                      type="button"
                                      onClick={() => toggleReviewPick(item.id, option.number)}
                                      disabled={isItemBusy}
                                      className={`group relative w-full rounded-xl border p-3 text-left transition-all duration-200 disabled:opacity-60 ${
                                        selectedFlag 
                                          ? "border-primary bg-primary/5 shadow-sm ring-1 ring-primary/20" 
                                          : "border-border bg-muted/5 hover:border-primary/30 hover:bg-muted/10"
                                      }`}
                                    >
                                      <div className="flex items-center gap-3">
                                        <div className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold ${
                                          selectedFlag ? "bg-primary border-primary text-primary-foreground" : "border-border bg-background text-muted-foreground"
                                        }`}>
                                          {option.number}
                                        </div>
                                        <span className={`text-xs font-semibold ${selectedFlag ? "text-primary" : "text-foreground/80"}`}>
                                          {option.label}
                                        </span>
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                              
                              <div className="space-y-2 pt-2">
                                <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground px-1">
                                  {t({
                                    ko: `추가 의견 (${selectedCount}개 선택됨)`,
                                    en: `Additional Notes (${selectedCount} selected)`,
                                    ja: `追加意見 (${selectedCount}件選択中)`,
                                    zh: `补充意见 (已选 ${selectedCount} 项)`,
                                  })}
                                </label>
                                <textarea
                                  value={draft}
                                  onChange={(event) => setReviewDraft(item.id, event.target.value)}
                                  rows={2}
                                  placeholder={t({
                                    ko: "선택한 항목들에 대한 추가 의견을 입력해 주세요.",
                                    en: "Enter extra notes for selected items...",
                                    ja: "選択した項目への追加意見を入力してください。",
                                    zh: "请输入对所选项的补充意见。",
                                  })}
                                  className="w-full resize-none rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all"
                                />
                              </div>

                              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                                {skipOption ? (
                                  <button
                                    type="button"
                                    onClick={() => handleSkipReviewRound(item)}
                                    disabled={isItemBusy}
                                    className="rounded-xl border border-border px-4 py-2 text-xs font-bold text-muted-foreground transition hover:bg-muted hover:text-foreground active:scale-95 disabled:opacity-50"
                                  >
                                    {isItemBusy
                                      ? t({ ko: "전송 중...", en: "Sending...", ja: "送信中...", zh: "发送中..." })
                                      : `${skipOption.label}`}
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => handleSubmitReviewPick(item)}
                                  disabled={isItemBusy}
                                  className="rounded-xl bg-primary px-5 py-2 text-xs font-bold text-primary-foreground shadow-lg shadow-primary/20 transition-all hover:bg-primary/90 hover:shadow-primary/30 active:scale-95 disabled:opacity-50"
                                >
                                  {isItemBusy
                                    ? t({ ko: "전송 중...", en: "Sending...", ja: "送信中...", zh: "发送中..." })
                                    : t({
                                        ko: "선택 항목 진행",
                                        en: "Apply Selections",
                                        ja: "選択内容を適用",
                                        zh: "应用所选项",
                                      })}
                                </button>
                              </div>
                            </div>
                          );
                        })()
                      ) : item.options.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {item.options.map((option) => {
                            const key = `${item.id}:${option.number}`;
                            const isBusy = busyKey === key;
                            return (
                              <button
                                key={key}
                                type="button"
                                onClick={() => handleOptionClick(item, option.number, option.action)}
                                disabled={isBusy}
                                className="group flex items-center gap-3 rounded-xl border border-border bg-muted/5 p-3 text-left text-xs font-semibold text-foreground/80 transition-all hover:border-primary/40 hover:bg-primary/5 hover:text-primary active:scale-95 disabled:opacity-50"
                              >
                                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-border bg-background text-[10px] font-bold group-hover:border-primary/30">
                                  {option.number}
                                </span>
                                <span className="truncate">{isBusy ? t({ ko: "전송 중...", en: "Sending...", ja: "送信中...", zh: "发送中..." }) : option.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="rounded-lg border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground text-center">
                          {item.kind === "project_review_ready"
                            ? t({
                                ko: "기획팀장 의견 취합중...",
                                en: "Planning lead is consolidating opinions...",
                                ja: "企画リードが意見を集約中...",
                                zh: "规划负责人正在汇总意见...",
                              })
                            : t({
                                ko: "선택지 준비 중...",
                                en: "Options are being prepared...",
                                ja: "選択肢を準備中...",
                                zh: "正在准备选项...",
                              })}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Followup Footer Overlay */}
        {followupItem ? (
          <div className="border-t border-border bg-muted/30 px-6 py-4 shrink-0">
            <div className="mb-3">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                {t({
                  ko: "추가 요청 사항",
                  en: "Follow-up Request",
                  ja: "追加要請事項",
                  zh: "追加请求事项",
                })}
              </p>
              <p className="text-[10px] text-muted-foreground font-medium mt-0.5">
                {t({
                  ko: "에이전트에게 전달할 구체적인 수정/보완 지시를 입력하세요.",
                  en: "Enter specific instructions for the agent to follow.",
                  ja: "エージェントへの具体的な修正/補完指示を入力してください。",
                  zh: "请输入要传达给代理的具体修改/补充指令。",
                })}
              </p>
            </div>
            <textarea
              value={followupDraft}
              onChange={(event) => setFollowupDraft(event.target.value)}
              placeholder={t({
                ko: "예: '데이터 검증 로직을 더 강화해줘', 'UI 레이아웃을 8px 그리드에 맞춰줘' 등",
                en: "e.g., 'Enhance data validation', 'Align UI to 8px grid'...",
                ja: "例：'데이터 검증 로직을 강화해줘', 'UI 레이아웃을 8px 그리드에 맞춰줘' 등",
                zh: "例如：'强化数据验证逻辑'、'将 UI 布局对齐到 8px 网格'等",
              })}
              rows={3}
              className="w-full resize-none rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all"
            />
            <div className="mt-4 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={handleCancelFollowup}
                disabled={isFollowupSubmitting}
                className="rounded-xl border border-border px-5 py-2.5 text-xs font-bold text-muted-foreground transition hover:bg-muted hover:text-foreground active:scale-95 disabled:opacity-50"
              >
                {t({ ko: "취소", en: "Cancel", ja: "キャンセル", zh: "取消" })}
              </button>
              <button
                type="button"
                onClick={handleSubmitFollowup}
                disabled={!canSubmitFollowup}
                className="rounded-xl bg-primary px-6 py-2.5 text-xs font-bold text-primary-foreground shadow-lg shadow-primary/20 transition-all hover:bg-primary/90 hover:shadow-primary/30 active:scale-95 disabled:opacity-50"
              >
                {isFollowupSubmitting
                  ? t({ ko: "전송 중...", en: "Sending...", ja: "送信中...", zh: "发送中..." })
                  : t({ ko: "지시 전달", en: "Send Instructions", ja: "指示を送信", zh: "发送指令" })}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
