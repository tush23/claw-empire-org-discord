import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as api from "../../../api";
import AgentSelect from "../../AgentSelect";
import type { Agent, MessengerChannelsConfig, WorkflowPackKey, MessengerSessionConfig } from "../../../types";
import type { ChannelSettingsTabProps } from "../types";
import { isWorkflowPackKey } from "./constants";
import { createSessionId, resolveChannelsConfig } from "./state";

type WorkflowPackOption = {
    key: WorkflowPackKey;
    name: string;
    enabled: boolean;
};

type DiscordServerSetupModalProps = {
    t: ChannelSettingsTabProps["t"];
    open: boolean;
    onClose: () => void;
    form: ChannelSettingsTabProps["form"];
    persistChannelsForm: (nextChannels: ReturnType<typeof resolveChannelsConfig>, successMsg?: string) => boolean;
    agents: Agent[];
    agentsLoading: boolean;
    workflowPackOptions: WorkflowPackOption[];
    workflowPacksLoading: boolean;
};

type ChannelSelection = {
    selected: boolean;
    agentId: string;
    workflowPackKey: WorkflowPackKey;
};

export default function DiscordServerSetupModal({
    t,
    open,
    onClose,
    form,
    persistChannelsForm,
    agents,
    agentsLoading,
    workflowPackOptions,
    workflowPacksLoading,
}: DiscordServerSetupModalProps) {
    const [token, setToken] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [channels, setChannels] = useState<api.DiscordDiscoverableChannel[]>([]);

    // Mapping of channel.id -> selection state
    const [selections, setSelections] = useState<Record<string, ChannelSelection>>({});

    // Default values for newly selected channels
    const [defaultAgentId, setDefaultAgentId] = useState("");
    const [defaultPackKey, setDefaultPackKey] = useState<WorkflowPackKey>("development");

    // Keep track of existing sessions to avoid duplicates
    const existingChannelIds = useMemo(() => {
        const discordConfig = form.messengerChannels?.["discord"];
        if (!discordConfig?.sessions) return new Set<string>();
        return new Set(discordConfig.sessions.map((s) => s.targetId.trim()));
    }, [form.messengerChannels]);

    // Group channels by Category
    const groupedChannels = useMemo(() => {
        const groups: Record<string, api.DiscordDiscoverableChannel[]> = {};
        for (const ch of channels) {
            // Use parentName as the category name, or 'Uncategorized' if none
            const category = ch.parentName || t({ ko: "카테고리 없음", en: "Uncategorized", ja: "カテゴリなし", zh: "未分类" });
            if (!groups[category]) groups[category] = [];
            groups[category].push(ch);
        }
        return groups;
    }, [channels, t]);

    const loadChannels = useCallback(async (tokenToUse: string) => {
        const tkn = tokenToUse.trim();
        if (!tkn) {
            setError(t({ ko: "토큰을 입력해주세요.", en: "Please enter a token.", ja: "トークンを入力してください。", zh: "请输入令牌。" }));
            return;
        }
        setLoading(true);
        setError(null);
        try {
            const result = await api.listDiscordChannelsByToken(tkn);
            setChannels(result);

            // Initialize selections for new channels
            const newSelections: Record<string, ChannelSelection> = {};
            for (const ch of result) {
                if (!existingChannelIds.has(ch.id)) {
                    newSelections[ch.id] = {
                        selected: false,
                        agentId: defaultAgentId,
                        workflowPackKey: defaultPackKey,
                    };
                }
            }
            setSelections(prev => ({ ...prev, ...newSelections }));

        } catch (err) {
            setError(String(err));
            setChannels([]);
        } finally {
            setLoading(false);
        }
    }, [existingChannelIds, defaultAgentId, defaultPackKey, t]);

    // Handle token submit on enter
    const handleTokenKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === "Enter") {
            void loadChannels(token);
        }
    };

    const handleSelectAllCategory = (category: string, select: boolean) => {
        const categoryChannels = groupedChannels[category] || [];
        setSelections(prev => {
            const next = { ...prev };
            for (const ch of categoryChannels) {
                if (!existingChannelIds.has(ch.id)) {
                    next[ch.id] = {
                        ...next[ch.id],
                        selected: select,
                    };
                }
            }
            return next;
        });
    };

    const handleApplyDefaults = () => {
        setSelections(prev => {
            const next = { ...prev };
            for (const id in next) {
                if (next[id].selected) {
                    next[id] = {
                        ...next[id],
                        agentId: defaultAgentId,
                        workflowPackKey: defaultPackKey,
                    };
                }
            }
            return next;
        });
    };

    const handleSave = () => {
        const selectedIds = Object.keys(selections).filter(id => selections[id].selected);
        if (selectedIds.length === 0) {
            setError(t({
                ko: "선택된 채널이 없습니다.",
                en: "No channels selected.",
                ja: "選択されたチャネルがありません。",
                zh: "未选择频道。"
            }));
            return;
        }

        const nextConfig = resolveChannelsConfig(form.messengerChannels);
        const existingSessions = nextConfig.discord.sessions;

        // We want to make sure receive is enabled if they do this setup
        nextConfig.discord.receiveEnabled = true;

        // Optionally save the token at the channel level if it's empty
        if (!nextConfig.discord.token) {
            nextConfig.discord.token = token.trim();
        }

        const newSessions: MessengerSessionConfig[] = [];

        for (const id of selectedIds) {
            const sel = selections[id];
            const ch = channels.find(c => c.id === id);
            if (!ch) continue;

            const sessionName = `${ch.guildName} #${ch.name}`;

            newSessions.push({
                id: createSessionId("discord"),
                name: sessionName,
                targetId: ch.id,
                enabled: true,
                // We set token per-session as well just to be safe/explicit, though top-level is fine too.
                token: token.trim(),
                agentId: sel.agentId || undefined,
                workflowPackKey: sel.workflowPackKey,
            });
        }

        nextConfig.discord.sessions = [...existingSessions, ...newSessions];

        const saved = persistChannelsForm(nextConfig, t({
            ko: `${newSessions.length}개의 Discord 채널 등록 완료`,
            en: `Successfully registered ${newSessions.length} Discord channels`,
            ja: `${newSessions.length}個のDiscordチャネルを登録しました`,
            zh: `成功注册 ${newSessions.length} 个 Discord 频道`
        }));

        if (saved) {
            onClose();
        }
    };

    if (!open) return null;

    return (
        <div className="fixed inset-0 z-[2300] flex items-center justify-center p-4 sm:p-6 min-h-screen">
            <button className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={onClose} aria-label="close modal" />
            <div className="relative flex flex-col w-full max-w-4xl max-h-[90vh] rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden">

                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700 bg-slate-800/50">
                    <div>
                        <h3 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                            <svg className="w-5 h-5 text-blue-400" fill="currentColor" viewBox="0 0 24 24"><path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z" /></svg>
                            {t({ ko: "Discord 서버 일괄 설정", en: "Discord Server Setup", ja: "Discord サーバー一括設定", zh: "Discord 服务器批量设置" })}
                        </h3>
                        <p className="text-xs text-slate-400 mt-1">
                            {t({ ko: "Bot 토큰으로 서버 채널들을 한 번에 등록하세요.", en: "Register server channels at once using a bot token.", ja: "Botトークンを使ってサーバーチャンネルを一度に登録できます。", zh: "使用 Bot 令牌一次性注册服务器频道。" })}
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 text-slate-400 hover:text-slate-200 hover:bg-slate-700 rounded-lg transition-colors"
                    >
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                </div>

                {/* Content */}
                <div className="flex flex-col flex-1 overflow-hidden">

                    {/* Top Control Bar */}
                    <div className="p-4 sm:p-6 border-b border-slate-700 bg-transparent space-y-4">

                        {/* Step 1: Token */}
                        <div>
                            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                                1. {t({ ko: "Bot 토큰 연결", en: "Connect Bot Token", ja: "Botトークン接続", zh: "连接 Bot 令牌" })}
                            </label>
                            <div className="flex gap-2">
                                <input
                                    type="password"
                                    value={token}
                                    onChange={(e) => setToken(e.target.value)}
                                    onKeyDown={handleTokenKeyDown}
                                    placeholder={t({ ko: "Discord Bot Token", en: "Discord Bot Token", ja: "Discord Bot Token", zh: "Discord Bot Token" })}
                                    className="flex-1 px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg text-white text-sm focus:outline-none focus:border-blue-500 font-mono"
                                />
                                <button
                                    onClick={() => void loadChannels(token)}
                                    disabled={loading || !token.trim()}
                                    className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors flex items-center gap-2"
                                >
                                    {loading ? (
                                        <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                        </svg>
                                    ) : t({ ko: "채널 조회", en: "Discover", ja: "チャネル取得", zh: "获取频道" })}
                                </button>
                            </div>
                            {error && <div className="mt-2 text-xs text-red-400">{error}</div>}
                            {channels.length > 0 && !error && (
                                <div className="mt-2 text-xs text-emerald-400 flex items-center gap-1.5">
                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                                    {t({ ko: `총 ${channels.length}개 채널 조회 완료`, en: `Found ${channels.length} channels`, ja: `計 ${channels.length} 件のチャネルを取得しました`, zh: `共找到 ${channels.length} 个频道` })}
                                </div>
                            )}
                        </div>

                        {/* Step 2: Defaults (Only show if channels discovered) */}
                        {channels.length > 0 && (
                            <div className="pt-4 border-t border-slate-700">
                                <div className="flex items-center justify-between mb-2">
                                    <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
                                        2. {t({ ko: "일괄 적용 설정 (선택)", en: "Bulk Defaults (Optional)", ja: "一括適用設定 (任意)", zh: "批量默认设置（可选）" })}
                                    </label>
                                    <button
                                        onClick={handleApplyDefaults}
                                        className="text-xs text-blue-400 hover:text-blue-300 px-2 py-1 rounded bg-blue-500/10 border border-blue-500/20"
                                    >
                                        {t({ ko: "선택된 채널에 적용", en: "Apply to Selected", ja: "選択チャネルに適用", zh: "应用到所选" })}
                                    </button>
                                </div>

                                <div className="flex flex-col sm:flex-row gap-3">
                                    <div className="flex-1">
                                        <label className="block text-[11px] text-slate-400 mb-1">{t({ ko: "기본 담당 Agent", en: "Default Agent", ja: "デフォルトAgent", zh: "默认 Agent" })}</label>
                                        <AgentSelect
                                            agents={agents}
                                            value={defaultAgentId}
                                            onChange={(id) => setDefaultAgentId(id || "")}
                                            placeholder={t({ ko: "Agent 선택 안함", en: "No default agent", ja: "Agent指定なし", zh: "不设置默认 Agent" })}
                                            className={`!py-1.5 !text-sm ${agentsLoading ? "opacity-50" : ""}`}
                                        />
                                    </div>
                                    <div className="flex-1">
                                        <label className="block text-[11px] text-slate-400 mb-1">{t({ ko: "기본 워크플로우 팩", en: "Default Pack", ja: "デフォルトパック", zh: "默认工作流包" })}</label>
                                        <select
                                            value={defaultPackKey}
                                            onChange={(e) => setDefaultPackKey(e.target.value as WorkflowPackKey)}
                                            className="w-full px-3 py-1.5 bg-slate-800 border border-slate-600 rounded-lg text-white text-sm focus:outline-none focus:border-blue-500"
                                        >
                                            {workflowPackOptions.map((pack) => (
                                                <option key={pack.key} value={pack.key} disabled={!pack.enabled}>
                                                    {pack.name} {!pack.enabled ? "(disabled)" : ""}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Channels List */}
                    <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-transparent">
                        {channels.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-full text-slate-500 space-y-4">
                                <svg className="w-16 h-16 opacity-20" fill="currentColor" viewBox="0 0 24 24"><path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z" /></svg>
                                <p>{t({ ko: "위에서 토큰을 입력하고 채널을 조회하세요.", en: "Enter token above and discover channels.", ja: "上でトークンを入力してチャネルを取得してください。", zh: "在上方输入令牌并获取频道。" })}</p>
                            </div>
                        ) : (
                            <div className="space-y-6">
                                {Object.entries(groupedChannels).map(([category, categoryChannels]) => {
                                    // Check if all selectable channels in this category are selected
                                    const selectableChannels = categoryChannels.filter(c => !existingChannelIds.has(c.id));
                                    const allSelected = selectableChannels.length > 0 && selectableChannels.every(c => selections[c.id]?.selected);

                                    return (
                                        <div key={category} className="space-y-3">
                                            <div className="flex items-center justify-between border-b border-slate-700 pb-2">
                                                <h4 className="text-sm font-bold text-slate-200 flex items-center gap-2">
                                                    <svg className="w-4 h-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 002-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>
                                                    {category}
                                                    <span className="text-[10px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded-full">{categoryChannels.length}</span>
                                                </h4>
                                                {selectableChannels.length > 0 && (
                                                    <button
                                                        onClick={() => handleSelectAllCategory(category, !allSelected)}
                                                        className="text-[11px] text-blue-400 hover:text-blue-300"
                                                    >
                                                        {allSelected
                                                            ? t({ ko: "전체 해제", en: "Deselect All", ja: "全解除", zh: "全不选" })
                                                            : t({ ko: "전체 선택", en: "Select All", ja: "全選択", zh: "全选" })}
                                                    </button>
                                                )}
                                            </div>

                                            <div className="grid grid-cols-1 space-y-2">
                                                {categoryChannels.map(ch => {
                                                    const exists = existingChannelIds.has(ch.id);
                                                    const sel = selections[ch.id];
                                                    if (!sel && !exists) return null; // safety

                                                    return (
                                                        <div
                                                            key={ch.id}
                                                            className={`flex items-center gap-3 p-3 rounded-xl border ${exists
                                                                ? "border-emerald-500/20 bg-emerald-500/5 opacity-70"
                                                                : sel?.selected
                                                                    ? "border-blue-500/50 bg-blue-500/10"
                                                                    : "border-slate-700 bg-slate-800/40 hover:border-slate-600"
                                                                } transition-colors`}
                                                        >
                                                            <div className="flex-shrink-0 cursor-pointer pt-1" onClick={() => {
                                                                if (exists) return;
                                                                setSelections(prev => ({ ...prev, [ch.id]: { ...prev[ch.id], selected: !prev[ch.id].selected } }));
                                                            }}>
                                                                {exists ? (
                                                                    <svg className="w-5 h-5 text-emerald-500" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" /></svg>
                                                                ) : (
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={sel?.selected || false}
                                                                        onChange={(e) => setSelections(prev => ({ ...prev, [ch.id]: { ...prev[ch.id], selected: e.target.checked } }))}
                                                                        className="w-5 h-5 rounded border-slate-600 bg-slate-800 accent-blue-500 cursor-pointer"
                                                                    />
                                                                )}
                                                            </div>

                                                            <div className="flex-1 min-w-0" onClick={() => {
                                                                if (exists) return;
                                                                setSelections(prev => ({ ...prev, [ch.id]: { ...prev[ch.id], selected: !prev[ch.id].selected } }));
                                                            }}>
                                                                <div className="font-semibold text-sm text-slate-200 truncate">
                                                                    <span className="text-slate-500 mr-1">#</span>{ch.name}
                                                                </div>
                                                                <div className="text-[10px] text-slate-500 mt-0.5 truncate">
                                                                    {ch.guildName} • {ch.id}
                                                                </div>
                                                            </div>

                                                            {!exists && (
                                                                <div className="flex items-center gap-2 shrink-0">
                                                                    <div className="w-48">
                                                                        <AgentSelect
                                                                            agents={agents}
                                                                            value={sel?.agentId || ""}
                                                                            onChange={(id) => setSelections(prev => ({ ...prev, [ch.id]: { ...prev[ch.id], agentId: id || "" } }))}
                                                                            placeholder={t({ ko: "Agent", en: "Agent", ja: "Agent", zh: "Agent" })}
                                                                            className="!py-1.5 !text-[11px]"
                                                                        />
                                                                    </div>
                                                                    <div className="w-32 hidden sm:block">
                                                                        <select
                                                                            value={sel?.workflowPackKey || "development"}
                                                                            onChange={(e) => setSelections(prev => ({ ...prev, [ch.id]: { ...prev[ch.id], workflowPackKey: e.target.value as WorkflowPackKey } }))}
                                                                            className="w-full px-2 py-1.5 bg-slate-800 border border-slate-600 rounded-md text-white text-[11px] focus:outline-none focus:border-blue-500"
                                                                        >
                                                                            {workflowPackOptions.map((pack) => (
                                                                                <option key={pack.key} value={pack.key} disabled={!pack.enabled}>
                                                                                    {pack.name}
                                                                                </option>
                                                                            ))}
                                                                        </select>
                                                                    </div>
                                                                </div>
                                                            )}

                                                            {exists && (
                                                                <span className="text-[11px] text-emerald-400 font-medium px-2 py-1 bg-emerald-400/10 rounded border border-emerald-400/20">
                                                                    {t({ ko: "이미 등록됨", en: "Already setup", ja: "登録済み", zh: "已注册" })}
                                                                </span>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Footer */}
                    <div className="px-6 py-4 border-t border-slate-700 bg-slate-800/50 flex items-center justify-between">
                        <div className="text-xs text-slate-400">
                            {Object.values(selections).filter(s => s.selected).length} {t({ ko: "개 선택됨", en: "selected", ja: "件選択中", zh: "个已选" })}
                        </div>
                        <div className="flex gap-3">
                            <button
                                onClick={onClose}
                                className="px-4 py-2 text-sm text-slate-300 hover:text-white transition-colors"
                            >
                                {t({ ko: "취소", en: "Cancel", ja: "キャンセル", zh: "取消" })}
                            </button>
                            <button
                                onClick={handleSave}
                                disabled={Object.values(selections).filter(s => s.selected).length === 0}
                                className="px-5 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-semibold rounded-lg shadow-lg shadow-blue-500/20 transition-all"
                            >
                                {t({ ko: "설정 완료", en: "Finish Setup", ja: "設定完了", zh: "完成设置" })}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
