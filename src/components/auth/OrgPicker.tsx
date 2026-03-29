import { useState } from "react";
import * as api from "../../api/auth";
import { useI18n } from "../../i18n";
import type { Org, User } from "../../types";

interface OrgPickerProps {
  user: User;
  orgs: Org[];
  onOrgSelected: (orgId: string) => void;
  onLogout: () => void;
}

export default function OrgPicker({ user, orgs, onOrgSelected, onLogout }: OrgPickerProps) {
  const { t } = useI18n();
  const [showCreate, setShowCreate] = useState(orgs.length === 0);
  const [name, setName] = useState("");
  const [tagline, setTagline] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await api.createOrg({ name, tagline });
      onOrgSelected(res.org.id);
    } catch (err: any) {
      setError(err.message || "Failed to create organization");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-2xl space-y-8 rounded-xl border border-border bg-card p-8 shadow-2xl">
        <div className="flex justify-between items-start">
          <div>
            <h2 className="text-3xl font-bold tracking-tight text-foreground">
              {t({ en: "Welcome back,", ko: "환영합니다," })} {user.name}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {orgs.length > 0 
                ? t({ en: "Select a workspace to continue or create a new one.", ko: "계속할 워크스페이스를 선택하거나 새로 만드세요." })
                : t({ en: "Create your first workspace to get started.", ko: "시작하려면 첫 번째 워크스페이스를 만드세요." })}
            </p>
          </div>
          <button 
            onClick={onLogout}
            className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            {t({ en: "Sign Out", ko: "로그아웃" })}
          </button>
        </div>

        {error && (
          <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive border border-destructive/20">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {orgs.map((org) => (
            <button
              key={org.id}
              onClick={() => onOrgSelected(org.id)}
              className="flex flex-col items-start p-6 text-left rounded-xl border border-border bg-background hover:border-primary/50 hover:bg-primary/5 transition-all group"
            >
              <span className="text-lg font-semibold text-foreground group-hover:text-primary transition-colors">{org.name}</span>
              <span className="text-sm text-muted-foreground mt-1 line-clamp-1">{org.tagline || t({ en: "AION Workspace", ko: "AION 워크스페이스" })}</span>
              <span className="mt-4 text-xs font-medium uppercase tracking-wider text-primary opacity-0 group-hover:opacity-100 transition-opacity">
                {t({ en: "Open Workspace →", ko: "워크스페이스 열기 →" })}
              </span>
            </button>
          ))}

          {!showCreate && (
            <button
              onClick={() => setShowCreate(true)}
              className="flex flex-col items-center justify-center p-6 rounded-xl border border-dashed border-border bg-transparent hover:border-primary/50 hover:bg-primary/5 transition-all group"
            >
              <span className="text-2xl mb-2 text-muted-foreground group-hover:text-primary transition-colors">+</span>
              <span className="text-sm font-medium text-muted-foreground group-hover:text-primary transition-colors">
                {t({ en: "Create New Workspace", ko: "새 워크스페이스 생성" })}
              </span>
            </button>
          )}
        </div>

        {showCreate && (
          <div className="mt-8 pt-8 border-t border-border">
            <h3 className="text-xl font-bold text-foreground mb-6">
              {t({ en: "Create Workspace", ko: "워크스페이스 생성" })}
            </h3>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1">
                    {t({ en: "Workspace Name", ko: "워크스페이스 이름" })}
                  </label>
                  <input
                    type="text"
                    required
                    className="block w-full rounded-md border border-input bg-background px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary sm:text-sm"
                    placeholder="e.g. Acme Corp"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1">
                    {t({ en: "Tagline (Optional)", ko: "태그라인 (선택 사항)" })}
                  </label>
                  <input
                    type="text"
                    className="block w-full rounded-md border border-input bg-background px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary sm:text-sm"
                    placeholder="e.g. Building the future"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-4">
                {orgs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowCreate(false)}
                    className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {t({ en: "Cancel", ko: "취소" })}
                  </button>
                )}
                <button
                  type="submit"
                  disabled={loading}
                  className="px-6 py-2 rounded-md bg-primary text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-all disabled:opacity-50"
                >
                  {loading ? t({ en: "Creating...", ko: "생성 중..." }) : t({ en: "Create & Open", ko: "생성 및 열기" })}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
