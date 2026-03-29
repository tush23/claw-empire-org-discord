import type { GitHubBranch, GitHubRepo } from "../../api";
import { useI18n } from "../../i18n";
import type { WizardStep } from "./model";

interface GitHubImportWizardProps {
  step: WizardStep;
  selectedRepo: GitHubRepo | null;
  selectedBranch: string | null;
  repoSearch: string;
  repos: GitHubRepo[];
  reposLoading: boolean;
  directInput: string;
  directInputError: string | null;
  branchError: string | null;
  patToken: string;
  patLoading: boolean;
  branches: GitHubBranch[];
  branchesLoading: boolean;
  targetPath: string;
  projectName: string;
  coreGoal: string;
  cloneProgress: number;
  cloneStatus: string;
  cloneError: string | null;
  creating: boolean;
  onCancel: () => void;
  onResetToRepo: () => void;
  onGoToBranch: () => void;
  onGoToClone: () => void;
  onRepoSearchChange: (value: string) => void;
  onDirectInputChange: (value: string) => void;
  onDirectInputSubmit: () => void;
  onRepoSelect: (repo: GitHubRepo) => void;
  onPatTokenChange: (value: string) => void;
  onPatRetry: () => void;
  onBranchSelect: (branchName: string) => void;
  onProjectNameChange: (value: string) => void;
  onTargetPathChange: (value: string) => void;
  onCoreGoalChange: (value: string) => void;
  onImport: () => void;
  onBackToBranch: () => void;
}

export default function GitHubImportWizard({
  step,
  selectedRepo,
  selectedBranch,
  repoSearch,
  repos,
  reposLoading,
  directInput,
  directInputError,
  branchError,
  patToken,
  patLoading,
  branches,
  branchesLoading,
  targetPath,
  projectName,
  coreGoal,
  cloneProgress,
  cloneStatus,
  cloneError,
  creating,
  onCancel,
  onResetToRepo,
  onGoToBranch,
  onGoToClone,
  onRepoSearchChange,
  onDirectInputChange,
  onDirectInputSubmit,
  onRepoSelect,
  onPatTokenChange,
  onPatRetry,
  onBranchSelect,
  onProjectNameChange,
  onTargetPathChange,
  onCoreGoalChange,
  onImport,
  onBackToBranch,
}: GitHubImportWizardProps) {
  const { t } = useI18n();

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-border px-5 py-3">
        <button
          type="button"
          onClick={onResetToRepo}
          className={`rounded-full px-3 py-1 text-xs font-medium ${step === "repo" ? "bg-primary text-foreground" : "bg-muted text-muted-foreground hover:bg-muted"}`}
        >
          1. {t({ ko: "리포 선택", en: "Select Repo", ja: "リポ選択", zh: "选择仓库" })}
        </button>
        <span className="text-muted-foreground">/</span>
        <button
          type="button"
          disabled={!selectedRepo}
          onClick={onGoToBranch}
          className={`rounded-full px-3 py-1 text-xs font-medium ${step === "branch" ? "bg-primary text-foreground" : "bg-muted text-muted-foreground hover:bg-muted"} disabled:opacity-40`}
        >
          2. {t({ ko: "브랜치", en: "Branch", ja: "ブランチ", zh: "分支" })}
        </button>
        <span className="text-muted-foreground">/</span>
        <button
          type="button"
          disabled={!selectedBranch}
          onClick={onGoToClone}
          className={`rounded-full px-3 py-1 text-xs font-medium ${step === "clone" ? "bg-primary text-foreground" : "bg-muted text-muted-foreground hover:bg-muted"} disabled:opacity-40`}
        >
          3. {t({ ko: "가져오기", en: "Import", ja: "インポート", zh: "导入" })}
        </button>
        <div className="flex-1" />
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-border px-3 py-1 text-xs text-muted-foreground hover:text-foreground"
        >
          {t({ ko: "취소", en: "Cancel", ja: "キャンセル", zh: "取消" })}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-5">
        {step === "repo" && (
          <div className="space-y-3">
            <div className="space-y-2 rounded-xl border border-border bg-card p-3">
              <p className="text-xs font-medium text-muted-foreground">
                {t({
                  ko: "직접 입력 (Private 리포 포함)",
                  en: "Direct Input (incl. private repos)",
                  ja: "直接入力（プライベートリポ含む）",
                  zh: "直接输入（含私有仓库）",
                })}
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder={t({
                    ko: "owner/repo 또는 GitHub URL",
                    en: "owner/repo or GitHub URL",
                    ja: "owner/repo または GitHub URL",
                    zh: "owner/repo 或 GitHub URL",
                  })}
                  value={directInput}
                  onChange={(event) => onDirectInputChange(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") onDirectInputSubmit();
                  }}
                  className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary/30"
                />
                <button
                  type="button"
                  onClick={onDirectInputSubmit}
                  disabled={!directInput.trim()}
                  className="shrink-0 rounded-lg bg-primary px-4 py-2 text-xs font-medium text-foreground hover:bg-primary disabled:opacity-40"
                >
                  {t({ ko: "이동", en: "Go", ja: "移動", zh: "前往" })}
                </button>
              </div>
              {directInputError && <p className="text-[11px] text-destructive">{directInputError}</p>}
            </div>

            <div className="flex items-center gap-3">
              <div className="flex-1 border-t border-border" />
              <span className="text-[11px] text-muted-foreground">
                {t({
                  ko: "또는 목록에서 선택",
                  en: "or select from list",
                  ja: "またはリストから選択",
                  zh: "或从列表选择",
                })}
              </span>
              <div className="flex-1 border-t border-border" />
            </div>

            <input
              type="text"
              placeholder={t({
                ko: "리포지토리 검색...",
                en: "Search repositories...",
                ja: "リポジトリを検索...",
                zh: "搜索仓库...",
              })}
              value={repoSearch}
              onChange={(event) => onRepoSearchChange(event.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary/30"
            />
            {reposLoading ? (
              <p className="text-xs text-muted-foreground">
                {t({ ko: "불러오는 중...", en: "Loading...", ja: "読み込み中...", zh: "加载中..." })}
              </p>
            ) : repos.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {t({ ko: "검색 결과 없음", en: "No results", ja: "結果なし", zh: "无结果" })}
              </p>
            ) : (
              <div className="space-y-1">
                {repos.map((repo) => (
                  <button
                    key={repo.id}
                    type="button"
                    onClick={() => onRepoSelect(repo)}
                    className="w-full rounded-lg border border-border bg-card px-4 py-3 text-left transition hover:border-primary/30 hover:bg-card"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-foreground">{repo.full_name}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${repo.private ? "bg-amber-600/20 text-amber-300" : "bg-primary text-primary"}`}
                      >
                        {repo.private ? "Private" : "Public"}
                      </span>
                    </div>
                    {repo.description && <p className="mt-1 truncate text-xs text-muted-foreground">{repo.description}</p>}
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {t({ ko: "기본 브랜치", en: "Default", ja: "デフォルト", zh: "默认分支" })}: {repo.default_branch}{" "}
                      · {new Date(repo.updated_at).toLocaleDateString()}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {step === "branch" && selectedRepo && (
          <div className="space-y-3">
            <div className="rounded-lg border border-border bg-card px-4 py-2">
              <p className="text-sm font-medium text-foreground">{selectedRepo.full_name}</p>
              {selectedRepo.description && <p className="text-xs text-muted-foreground">{selectedRepo.description}</p>}
            </div>
            <h4 className="text-xs font-semibold text-muted-foreground">
              {t({ ko: "브랜치 선택", en: "Select Branch", ja: "ブランチを選択", zh: "选择分支" })}
            </h4>
            {branchError && (
              <div className="space-y-3">
                <div className="rounded-lg border border-destructive/30 bg-destructive px-3 py-2 text-xs text-destructive">
                  {branchError}
                </div>
                <div className="space-y-2 rounded-xl border border-amber-500/30 bg-amber-900/10 p-3">
                  <p className="text-xs font-medium text-amber-300">
                    {t({
                      ko: "Personal Access Token (PAT)으로 인증",
                      en: "Authenticate with Personal Access Token (PAT)",
                      ja: "Personal Access Token (PAT) で認証",
                      zh: "使用 Personal Access Token (PAT) 认证",
                    })}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {t({
                      ko: "GitHub Settings → Developer settings → Personal access tokens → Fine-grained tokens에서 해당 리포 접근 권한이 있는 토큰을 생성하세요.",
                      en: "Go to GitHub Settings → Developer settings → Personal access tokens → Fine-grained tokens and create a token with access to this repo.",
                      ja: "GitHub Settings → Developer settings → Personal access tokens → Fine-grained tokens で、このリポにアクセスできるトークンを作成してください。",
                      zh: "前往 GitHub Settings → Developer settings → Personal access tokens → Fine-grained tokens，创建具有此仓库访问权限的令牌。",
                    })}
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      placeholder="ghp_xxxx... or github_pat_xxxx..."
                      value={patToken}
                      onChange={(event) => onPatTokenChange(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" && patToken.trim()) onPatRetry();
                      }}
                      className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={onPatRetry}
                      disabled={!patToken.trim() || patLoading}
                      className="shrink-0 rounded-lg bg-amber-600 px-4 py-2 text-xs font-medium text-foreground hover:bg-amber-500 disabled:opacity-40"
                    >
                      {patLoading
                        ? t({ ko: "확인 중...", en: "Verifying...", ja: "確認中...", zh: "验证中..." })
                        : t({ ko: "인증", en: "Authenticate", ja: "認証", zh: "认证" })}
                    </button>
                  </div>
                </div>
              </div>
            )}
            {branchesLoading ? (
              <p className="text-xs text-muted-foreground">
                {t({ ko: "불러오는 중...", en: "Loading...", ja: "読み込み中...", zh: "加载中..." })}
              </p>
            ) : branches.length === 0 && !branchError ? (
              <p className="text-xs text-muted-foreground">
                {t({ ko: "브랜치 없음", en: "No branches", ja: "ブランチなし", zh: "无分支" })}
              </p>
            ) : (
              <div className="space-y-1">
                {branches.map((branch) => (
                  <button
                    key={branch.name}
                    type="button"
                    onClick={() => onBranchSelect(branch.name)}
                    className={`w-full rounded-lg border px-4 py-2.5 text-left transition ${
                      branch.is_default
                        ? "border-primary/30 bg-primary hover:bg-primary"
                        : "border-border bg-card hover:border-primary/30 hover:bg-card"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-foreground">{branch.name}</span>
                      {branch.is_default && (
                        <span className="rounded bg-primary px-1.5 py-0.5 text-[10px] font-medium text-primary">
                          default
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{branch.sha?.slice(0, 8)}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {step === "clone" && selectedRepo && selectedBranch && (
          <div className="space-y-4">
            <div className="rounded-lg border border-border bg-card px-4 py-2">
              <p className="text-sm text-foreground">
                {selectedRepo.full_name} <span className="text-primary">({selectedBranch})</span>
              </p>
            </div>

            <label className="block text-xs text-muted-foreground">
              {t({ ko: "프로젝트 이름", en: "Project Name", ja: "プロジェクト名", zh: "项目名称" })}
              <input
                type="text"
                value={projectName}
                onChange={(event) => onProjectNameChange(event.target.value)}
                disabled={creating}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary/30 disabled:opacity-50"
              />
            </label>

            <label className="block text-xs text-muted-foreground">
              {t({ ko: "대상 경로", en: "Target Path", ja: "対象パス", zh: "目标路径" })}
              <input
                type="text"
                value={targetPath}
                onChange={(event) => onTargetPathChange(event.target.value)}
                disabled={creating}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary/30 disabled:opacity-50"
              />
            </label>

            <label className="block text-xs text-muted-foreground">
              {t({
                ko: "핵심 목표 (선택)",
                en: "Core Goal (optional)",
                ja: "コア目標（任意）",
                zh: "核心目标（可选）",
              })}
              <textarea
                rows={3}
                value={coreGoal}
                onChange={(event) => onCoreGoalChange(event.target.value)}
                disabled={creating}
                className="mt-1 w-full resize-none rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary/30 disabled:opacity-50"
              />
            </label>

            {(cloneStatus === "cloning" || cloneStatus === "done") && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">
                    {cloneStatus === "done"
                      ? t({ ko: "완료", en: "Complete", ja: "完了", zh: "完成" })
                      : t({ ko: "클론 중...", en: "Cloning...", ja: "クローン中...", zh: "正在克隆..." })}
                  </span>
                  <span className="text-muted-foreground">{cloneProgress}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-300"
                    style={{ width: `${cloneProgress}%` }}
                  />
                </div>
              </div>
            )}

            {cloneError && (
              <div className="rounded-lg border border-destructive/30 bg-destructive px-3 py-2 text-xs text-destructive">
                {cloneError}
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onImport}
                disabled={creating || !projectName.trim() || !targetPath.trim()}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-foreground hover:bg-primary disabled:opacity-40"
              >
                {creating
                  ? t({ ko: "가져오는 중...", en: "Importing...", ja: "インポート中...", zh: "正在导入..." })
                  : t({
                      ko: "GitHub에서 가져오기",
                      en: "Import from GitHub",
                      ja: "GitHub からインポート",
                      zh: "从 GitHub 导入",
                    })}
              </button>
              <button
                type="button"
                onClick={onBackToBranch}
                disabled={creating}
                className="rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground disabled:opacity-40"
              >
                {t({ ko: "이전", en: "Back", ja: "戻る", zh: "返回" })}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
