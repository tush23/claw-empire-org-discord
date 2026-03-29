import { useState } from "react";
import { API_TYPE_PRESETS } from "./constants";
import ApiAssignModal from "./ApiAssignModal";
import type { ApiStateBundle, TFunction } from "./types";
import { DEFAULT_API_FORM } from "./useApiProvidersState";

interface ApiSettingsTabProps {
  t: TFunction;
  localeTag: string;
  apiState: ApiStateBundle;
}

export default function ApiSettingsTab({ t, localeTag, apiState }: ApiSettingsTabProps) {
  const {
    apiProviders,
    apiProvidersLoading,
    apiAddMode,
    apiEditingId,
    apiForm,
    apiSaving,
    apiTesting,
    apiTestResult,
    apiModelsExpanded,
    setApiAddMode,
    setApiEditingId,
    setApiForm,
    setApiModelsExpanded,
    loadApiProviders,
    handleApiProviderSave,
    handleApiProviderDelete,
    handleApiProviderTest,
    handleApiProviderToggle,
    handleApiEditStart,
    handleApiModelAssign,
  } = apiState;

  const [modelSearchQueries, setModelSearchQueries] = useState<Record<string, string>>({});

  return (
    <>
      <section className="space-y-4 rounded-xl border border-border/50 bg-card/60 p-4 sm:p-5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">
            {t({ ko: "API 프로바이더", en: "API Providers", ja: "API プロバイダー", zh: "API 提供商" })}
          </h3>
          <div className="flex items-center gap-2">
            <button
              onClick={() => void loadApiProviders()}
              disabled={apiProvidersLoading}
              className="text-xs text-primary hover:text-primary/80 transition-colors disabled:opacity-50"
            >
              🔄 {t({ ko: "새로고침", en: "Refresh", ja: "更新", zh: "刷新" })}
            </button>
            {!apiAddMode && (
              <button
                onClick={() => {
                  setApiAddMode(true);
                  setApiEditingId(null);
                  setApiForm(DEFAULT_API_FORM);
                }}
                className="text-xs px-3 py-1 rounded-lg bg-primary hover:bg-primary/80 text-foreground font-medium transition-colors"
              >
                + {t({ ko: "추가", en: "Add", ja: "追加", zh: "添加" })}
              </button>
            )}
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          {t({
            ko: "로컬 모델(Ollama 등), 프론티어 모델(OpenAI, Anthropic 등), 기타 서비스의 API를 등록하여 언어모델에 접근합니다.",
            en: "Register APIs for local models (Ollama, etc.), frontier models (OpenAI, Anthropic, etc.), and other services.",
            ja: "ローカルモデル（Ollama等）、フロンティアモデル（OpenAI, Anthropic等）、その他サービスのAPIを登録します。",
            zh: "注册本地模型（Ollama等）、前沿模型（OpenAI、Anthropic等）及其他服务的API。",
          })}
        </p>

        {apiAddMode && (
          <div className="space-y-3 border border-primary/30 rounded-lg p-4 bg-background/50">
            <h4 className="text-xs font-semibold text-primary uppercase">
              {apiEditingId
                ? t({ ko: "프로바이더 수정", en: "Edit Provider", ja: "プロバイダー編集", zh: "编辑提供商" })
                : t({
                    ko: "새 프로바이더 추가",
                    en: "Add New Provider",
                    ja: "新規プロバイダー追加",
                    zh: "添加新提供商",
                  })}
            </h4>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">
                {t({ ko: "유형", en: "Type", ja: "タイプ", zh: "类型" })}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {(
                  Object.entries(API_TYPE_PRESETS) as [
                    keyof typeof API_TYPE_PRESETS,
                    { label: string; base_url: string },
                  ][]
                )?.map(([key, preset]) => (
                  <button
                    key={key}
                    onClick={() => {
                      setApiForm((prev) => ({
                        ...prev,
                        type: key,
                        base_url: preset.base_url || prev.base_url,
                        name: prev.name || preset.label,
                      }));
                    }}
                    className={`px-2.5 py-1 text-[11px] rounded-md border transition-colors ${
                      apiForm.type === key
                        ? "bg-primary border-primary/30 text-primary"
                        : "bg-muted border-border text-muted-foreground hover:text-foreground hover:border-border"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">
                {t({ ko: "이름", en: "Name", ja: "名前", zh: "名称" })}
              </label>
              <input
                type="text"
                value={apiForm.name}
                onChange={(e) => setApiForm((prev) => ({ ...prev, name: e.target.value }))}
                placeholder={t({ ko: "예: My OpenAI", en: "e.g. My OpenAI", ja: "例: My OpenAI", zh: "如: My OpenAI" })}
                className="w-full px-3 py-2 bg-muted border border-border rounded-lg text-foreground text-sm focus:outline-none focus:border-primary/30"
              />
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">Base URL</label>
              <input
                type="text"
                value={apiForm.base_url}
                onChange={(e) => setApiForm((prev) => ({ ...prev, base_url: e.target.value }))}
                placeholder="https://api.openai.com/v1"
                className="w-full px-3 py-2 bg-muted border border-border rounded-lg text-foreground text-sm font-mono focus:outline-none focus:border-primary/30"
              />
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">
                API Key{" "}
                {apiForm.type === "ollama" && (
                  <span className="text-muted-foreground">
                    (
                    {t({
                      ko: "로컬은 보통 불필요",
                      en: "usually not needed for local",
                      ja: "ローカルは通常不要",
                      zh: "本地通常不需要",
                    })}
                    )
                  </span>
                )}
              </label>
              <input
                type="password"
                value={apiForm.api_key}
                onChange={(e) => setApiForm((prev) => ({ ...prev, api_key: e.target.value }))}
                placeholder={
                  apiEditingId
                    ? t({
                        ko: "변경하려면 입력 (빈칸=유지)",
                        en: "Enter to change (blank=keep)",
                        ja: "変更する場合は入力",
                        zh: "输入以更改（空白=保持）",
                      })
                    : "sk-..."
                }
                className="w-full px-3 py-2 bg-muted border border-border rounded-lg text-foreground text-sm font-mono focus:outline-none focus:border-primary/30"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => void handleApiProviderSave()}
                disabled={apiSaving || !apiForm.name.trim() || !apiForm.base_url.trim()}
                className="px-4 py-2 bg-primary hover:bg-primary text-foreground text-xs font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {apiSaving
                  ? t({ ko: "저장 중...", en: "Saving...", ja: "保存中...", zh: "保存中..." })
                  : apiEditingId
                    ? t({ ko: "수정", en: "Update", ja: "更新", zh: "更新" })
                    : t({ ko: "추가", en: "Add", ja: "追加", zh: "添加" })}
              </button>
              <button
                onClick={() => {
                  setApiAddMode(false);
                  setApiEditingId(null);
                  setApiForm(DEFAULT_API_FORM);
                }}
                className="px-4 py-2 bg-muted hover:bg-muted text-muted-foreground text-xs font-medium rounded-lg transition-colors"
              >
                {t({ ko: "취소", en: "Cancel", ja: "キャンセル", zh: "取消" })}
              </button>
            </div>
          </div>
        )}

        {apiProvidersLoading ? (
          <div className="text-xs text-muted-foreground animate-pulse py-4 text-center">
            {t({ ko: "로딩 중...", en: "Loading...", ja: "読み込み中...", zh: "加载中..." })}
          </div>
        ) : apiProviders.length === 0 && !apiAddMode ? (
          <div className="text-xs text-muted-foreground py-6 text-center">
            {t({
              ko: "등록된 API 프로바이더가 없습니다. 위의 + 추가 버튼으로 시작하세요.",
              en: "No API providers registered. Click + Add above to get started.",
              ja: "APIプロバイダーが登録されていません。上の+追加ボタンから始めてください。",
              zh: "没有已注册的API提供商。点击上方的+添加按钮开始。",
            })}
          </div>
        ) : (
          <div className="space-y-3">
            {apiProviders.map((provider) => {
              const testResult = apiTestResult[provider.id];
              const isExpanded = apiModelsExpanded[provider.id];
              const searchQuery = (modelSearchQueries[provider.id] || "").trim().toLowerCase();
              const filteredModels = isExpanded
                ? provider.models_cache.filter((m) => (searchQuery ? m.toLowerCase().includes(searchQuery) : true))
                : [];

              return (
                <div
                  key={provider.id}
                  className={`rounded-lg border p-3 transition-colors ${
                    provider.enabled
                      ? "border-border bg-card"
                      : "border-border bg-background opacity-60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`inline-block w-2 h-2 rounded-full flex-shrink-0 ${
                          provider.enabled ? "bg-primary" : "bg-muted"
                        }`}
                      />
                      <span className="text-sm font-medium text-foreground truncate">{provider.name}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground uppercase flex-shrink-0">
                        {provider.type}
                      </span>
                      {provider.has_api_key && <span className="text-[10px] text-primary flex-shrink-0">🔑</span>}
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <button
                        onClick={() => void handleApiProviderTest(provider.id)}
                        disabled={apiTesting === provider.id}
                        className="text-[10px] px-2 py-1 rounded bg-cyan-600/20 text-cyan-400 border border-cyan-500/30 hover:bg-cyan-600/30 transition-colors disabled:opacity-50"
                        title={t({ ko: "연결 테스트", en: "Test Connection", ja: "接続テスト", zh: "测试连接" })}
                      >
                        {apiTesting === provider.id ? "..." : t({ ko: "테스트", en: "Test", ja: "テスト", zh: "测试" })}
                      </button>
                      <button
                        onClick={() => handleApiEditStart(provider)}
                        className="text-[10px] px-2 py-1 rounded bg-muted text-muted-foreground border border-border hover:bg-muted hover:text-foreground transition-colors"
                      >
                        {t({ ko: "수정", en: "Edit", ja: "編集", zh: "编辑" })}
                      </button>
                      <button
                        onClick={() => void handleApiProviderToggle(provider.id, provider.enabled)}
                        className={`text-[10px] px-2 py-1 rounded border transition-colors ${
                          provider.enabled
                            ? "bg-amber-600/20 text-amber-400 border-amber-500/30 hover:bg-amber-600/30"
                            : "bg-primary/10 text-primary border-primary/30 hover:bg-primary"
                        }`}
                      >
                        {provider.enabled
                          ? t({ ko: "비활성화", en: "Disable", ja: "無効化", zh: "禁用" })
                          : t({ ko: "활성화", en: "Enable", ja: "有効化", zh: "启用" })}
                      </button>
                      <button
                        onClick={() => void handleApiProviderDelete(provider.id)}
                        className="text-[10px] px-2 py-1 rounded bg-destructive/10 text-destructive border border-destructive/30 hover:bg-destructive transition-colors"
                      >
                        {t({ ko: "삭제", en: "Delete", ja: "削除", zh: "删除" })}
                      </button>
                    </div>
                  </div>

                  <div className="mt-1.5 text-[11px] font-mono text-muted-foreground truncate">{provider.base_url}</div>

                  {testResult && (
                    <div
                      className={`mt-2 text-[11px] px-2.5 py-1.5 rounded ${
                        testResult.ok
                          ? "bg-primary/10 text-primary border border-primary/30"
                          : "bg-destructive/10 text-destructive border border-destructive/30"
                      }`}
                    >
                      {testResult.ok ? "✓ " : "✗ "}
                      {testResult.msg}
                    </div>
                  )}

                  {provider.models_cache && provider.models_cache.length > 0 && (
                    <div className="mt-2">
                      <button
                        onClick={() => setApiModelsExpanded((prev) => ({ ...prev, [provider.id]: !prev[provider.id] }))}
                        className="text-[11px] text-muted-foreground hover:text-foreground transition-colors"
                      >
                        {isExpanded ? "▼" : "▶"}{" "}
                        {t({ ko: "모델 목록", en: "Models", ja: "モデル一覧", zh: "模型列表" })} (
                        {provider.models_cache.length})
                        {provider.models_cached_at && (
                          <span className="text-muted-foreground ml-1">
                            ·{" "}
                            {new Date(provider.models_cached_at).toLocaleString(localeTag, {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        )}
                      </button>
                      {isExpanded && (
                        <div className="mt-2 space-y-2">
                          <input
                            type="text"
                            placeholder={t({
                              ko: "모델 검색...",
                              en: "Search models...",
                              ja: "モデル検索...",
                              zh: "搜索模型...",
                            })}
                            aria-label={t({
                              ko: "모델 검색",
                              en: "Search models",
                              ja: "モデルを検索",
                              zh: "搜索模型",
                            })}
                            value={modelSearchQueries[provider.id] || ""}
                            onChange={(e) =>
                              setModelSearchQueries((prev) => ({ ...prev, [provider.id]: e.target.value }))
                            }
                            className="w-full rounded border border-border bg-card px-2 py-1 text-[11px] text-foreground focus:border-primary/30 focus:outline-none"
                          />
                          <div className="max-h-48 overflow-y-auto rounded border border-border bg-background p-2">
                            {filteredModels.map((model) => (
                              <div
                                key={model}
                                className="flex items-center justify-between text-[11px] font-mono text-muted-foreground py-0.5 group/model hover:bg-muted rounded px-1 -mx-1"
                              >
                                <span className="truncate">{model}</span>
                                <button
                                  onClick={() => void handleApiModelAssign(provider.id, model)}
                                  className="text-[9px] px-1.5 py-0.5 bg-primary hover:bg-primary text-primary rounded opacity-0 group-hover/model:opacity-100 transition-opacity whitespace-nowrap ml-2"
                                  title={t({
                                    ko: "에이전트에 배정",
                                    en: "Assign to agent",
                                    ja: "エージェントに割り当て",
                                    zh: "分配给代理",
                                  })}
                                >
                                  {t({ ko: "배정", en: "Assign", ja: "割当", zh: "分配" })}
                                </button>
                              </div>
                            ))}
                            {filteredModels.length === 0 && (
                              <div className="text-[11px] text-muted-foreground text-center py-2">
                                {t({ ko: "검색 결과 없음", en: "No results", ja: "結果なし", zh: "无结果" })}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <ApiAssignModal t={t} localeTag={localeTag} apiState={apiState} />
    </>
  );
}
