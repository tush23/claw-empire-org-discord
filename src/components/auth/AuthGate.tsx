import { useState, useEffect } from "react";
import * as api from "../../api/auth";
import { useI18n } from "../../i18n";

interface AuthGateProps {
  onAuthenticated: (csrfToken: string) => void;
}

export default function AuthGate({ onAuthenticated }: AuthGateProps) {
  const { t } = useI18n();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [hasUsers, setHasUsers] = useState<boolean>(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form states
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  useEffect(() => {
    async function checkUsers() {
      try {
        const res = await api.hasUsers();
        setHasUsers(res.hasUsers);
        if (!res.hasUsers) {
          setMode("register");
        }
      } catch (err) {
        console.error("Failed to check users", err);
      }
    }
    void checkUsers();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      if (mode === "register") {
        const res = await api.register({ name, email, password });
        onAuthenticated(res.csrf_token);
      } else {
        const res = await api.login({ email, password });
        onAuthenticated(res.csrf_token);
      }
    } catch (err: any) {
      setError(err.message || "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-8 rounded-xl border border-border bg-card p-8 shadow-2xl">
        <div className="text-center">
          <div className="flex justify-center mb-4">
             <img src="/aion-logo.svg" alt="AION" className="h-12 w-12" />
          </div>
          <h2 className="text-3xl font-bold tracking-tight text-foreground">
            {mode === "register" ? t({ en: "Create Account", ko: "계정 생성" }) : t({ en: "Sign In", ko: "로그인" })}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {mode === "register" 
              ? t({ en: "Welcome to AION. Start your agentic journey.", ko: "AION에 오신 것을 환영합니다. 에이전트 여정을 시작하세요." })
              : t({ en: "Enter your credentials to access your office.", ko: "로그인하여 사무실에 접속하세요." })}
          </p>
        </div>

        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          {error && (
            <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive border border-destructive/20">
              {error}
            </div>
          )}
          
          <div className="space-y-4 rounded-md shadow-sm">
            {mode === "register" && (
              <div>
                <label className="block text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">
                  {t({ en: "Full Name", ko: "이름" })}
                </label>
                <input
                  type="text"
                  required
                  className="block w-full rounded-md border border-input bg-background px-3 py-2 text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all sm:text-sm"
                  placeholder="CEO Name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">
                {t({ en: "Email address", ko: "이메일 주소" })}
              </label>
              <input
                type="email"
                required
                className="block w-full rounded-md border border-input bg-background px-3 py-2 text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all sm:text-sm"
                placeholder="ceo@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">
                {t({ en: "Password", ko: "비밀번호" })}
              </label>
              <input
                type="password"
                required
                className="block w-full rounded-md border border-input bg-background px-3 py-2 text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all sm:text-sm"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </div>

          <div>
            <button
              type="submit"
              disabled={loading}
              className="group relative flex w-full justify-center rounded-md bg-primary py-2.5 px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
                  {t({ en: "Processing...", ko: "처리 중..." })}
                </span>
              ) : (
                mode === "register" ? t({ en: "Register", ko: "가입하기" }) : t({ en: "Sign In", ko: "로그인" })
              )}
            </button>
          </div>
        </form>

        {hasUsers && (
          <div className="text-center">
            <button
              type="button"
              onClick={() => setMode(mode === "login" ? "register" : "login")}
              className="text-sm font-medium text-primary hover:text-primary/80 transition-colors"
            >
              {mode === "login" 
                ? t({ en: "Don't have an account? Register", ko: "계정이 없으신가요? 가입하기" })
                : t({ en: "Already have an account? Sign In", ko: "이미 계정이 있으신가요? 로그인" })}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
