import { useEffect, useRef } from "react";
import type { Department } from "../../types";
import { localeName, useI18n } from "../../i18n";
import { CLI_PROVIDERS, ROLE_BADGE, ROLE_LABEL, ROLES } from "./constants";
import EmojiPicker from "./EmojiPicker";
import type { FormData } from "./types";

export default function AgentFormModal({
  isKo,
  locale,
  tr,
  form,
  setForm,
  departments,
  isEdit,
  saving,
  onSave,
  onClose,
  skillConflictMsg = null,
}: {
  isKo: boolean;
  locale: string;
  tr: (ko: string, en: string) => string;
  form: FormData;
  setForm: (f: FormData) => void;
  departments: Department[];
  isEdit: boolean;
  saving: boolean;
  onSave: () => void;
  onClose: () => void;
  skillConflictMsg?: string | null;
}) {
  const { t } = useI18n();
  const overlayRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ESC to close
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  const inputCls =
    "w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/30 transition-colors";
  const inputStyle = {
    background: "var(--th-input-bg)",
    borderColor: "var(--th-input-border)",
    color: "var(--th-text-primary)",
  };

  // ── Skill / personality helpers ──────────────────────────────────────────────

  const skillContent = form.personality ?? "";
  const hasFrontmatter = skillContent.trimStart().startsWith("---");

  function handleFileLoad(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === "string" ? reader.result : "";
      // Derive skill_id from filename (strip .md suffix, slugify)
      const skillId = file.name
        .replace(/\.md$/i, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-");
      // Parse name from frontmatter if present
      const nameMatch = content.match(/^name:\s*(.+)$/m);
      const skillLabel = nameMatch ? nameMatch[1].trim() : skillId;
      setForm({
        ...form,
        personality: content,
        // skill_repo is empty for UI-uploaded files (no server-side path)
        skills: [{ skill_id: skillId, skill_label: skillLabel, skill_repo: "" }],
      });
    };
    reader.readAsText(file);
    // Reset so the same file can be re-loaded if needed
    e.target.value = "";
  }

  function handleClearSkill() {
    setForm({ ...form, personality: "", skills: [] });
  }

  // ── Current skill badge (from form.skills metadata) ──────────────────────────
  const currentSkillMeta = form.skills?.[0];

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "var(--th-modal-overlay)" }}
      onClick={(e) => {
        if (e.target === overlayRef.current) onClose();
      }}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto overscroll-contain rounded-2xl p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-200"
        style={{
          background: "var(--th-card-bg)",
          border: "1px solid var(--th-card-border)",
          backdropFilter: "blur(20px)",
        }}
      >
        {/* Modal header */}
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-base font-bold" style={{ color: "var(--th-text-heading)" }}>
            {isEdit ? tr("직원 정보 수정", "Edit Agent") : tr("신규 직원 채용", "Hire New Agent")}
          </h3>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-[var(--th-bg-surface-hover)] transition-colors"
            style={{ color: "var(--th-text-muted)" }}
          >
            ✕
          </button>
        </div>

        {/* 2-column layout */}
        <div className="grid grid-cols-2 gap-5">
          {/* ── Left column: Basic Info ── */}
          <div className="space-y-4">
            <div
              className="text-[10px] font-semibold uppercase tracking-widest"
              style={{ color: "var(--th-text-muted)" }}
            >
              {tr("기본 정보", "Basic Info")}
            </div>
            <div className="flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <div className="mt-2">
                  <label className="block text-xs mb-1.5 font-medium" style={{ color: "var(--th-text-secondary)" }}>
                    {tr("영문 이름", "Name")} <span className="text-destructive">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="DORO"
                    className={inputCls}
                    style={inputStyle}
                  />
                </div>
              </div>
            </div>
            {/* Locale-specific name fields */}
            {locale.startsWith("ko") && (
              <div>
                <label className="block text-xs mb-1.5 font-medium" style={{ color: "var(--th-text-secondary)" }}>
                  {tr("한글 이름", "Korean Name")}
                </label>
                <input
                  type="text"
                  value={form.name_ko}
                  onChange={(e) => setForm({ ...form, name_ko: e.target.value })}
                  placeholder="도로롱"
                  className={inputCls}
                  style={inputStyle}
                />
              </div>
            )}
            {locale.startsWith("ja") && (
              <div>
                <label className="block text-xs mb-1.5 font-medium" style={{ color: "var(--th-text-secondary)" }}>
                  {t({ ko: "일본어 이름", en: "Japanese Name", ja: "日本語名", zh: "日语名" })}
                </label>
                <input
                  type="text"
                  value={form.name_ja}
                  onChange={(e) => setForm({ ...form, name_ja: e.target.value })}
                  placeholder="ドロロン"
                  className={inputCls}
                  style={inputStyle}
                />
              </div>
            )}
            {locale.startsWith("zh") && (
              <div>
                <label className="block text-xs mb-1.5 font-medium" style={{ color: "var(--th-text-secondary)" }}>
                  {t({ ko: "중국어 이름", en: "Chinese Name", ja: "中国語名", zh: "中文名" })}
                </label>
                <input
                  type="text"
                  value={form.name_zh}
                  onChange={(e) => setForm({ ...form, name_zh: e.target.value })}
                  placeholder="多罗隆"
                  className={inputCls}
                  style={inputStyle}
                />
              </div>
            )}
            <div className="grid grid-cols-[72px_1fr] gap-2">
              <div>
                <label className="block text-xs mb-1.5 font-medium" style={{ color: "var(--th-text-secondary)" }}>
                  {tr("이모지", "Emoji")}
                </label>
                <EmojiPicker
                  value={form.avatar_emoji}
                  onChange={(emoji) => setForm({ ...form, avatar_emoji: emoji })}
                />
              </div>
              <div>
                <label className="block text-xs mb-1.5 font-medium" style={{ color: "var(--th-text-secondary)" }}>
                  {tr("소속 부서", "Department")}
                </label>
                <select
                  value={form.department_id}
                  onChange={(e) => setForm({ ...form, department_id: e.target.value })}
                  className={`${inputCls} cursor-pointer`}
                  style={inputStyle}
                >
                  <option value="">{tr("— 미배정 —", "— Unassigned —")}</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.icon} {localeName(locale, d)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* ── Right column: Role Config ── */}
          <div className="space-y-4">
            <div
              className="text-[10px] font-semibold uppercase tracking-widest"
              style={{ color: "var(--th-text-muted)" }}
            >
              {tr("역할 설정", "Role Config")}
            </div>

            {/* Role */}
            <div>
              <label className="block text-xs mb-1.5 font-medium" style={{ color: "var(--th-text-secondary)" }}>
                {tr("직급", "Role")}
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {ROLES.map((r) => {
                  const active = form.role === r;
                  return (
                    <button
                      key={r}
                      onClick={() => setForm({ ...form, role: r })}
                      className={`py-2 rounded-lg text-xs font-medium border transition-all ${active ? ROLE_BADGE[r] : ""}`}
                      style={
                        !active ? { borderColor: "var(--th-input-border)", color: "var(--th-text-muted)" } : undefined
                      }
                    >
                      {isKo ? ROLE_LABEL[r].ko : ROLE_LABEL[r].en}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* CLI Provider */}
            <div>
              <label className="block text-xs mb-1.5 font-medium" style={{ color: "var(--th-text-secondary)" }}>
                {tr("CLI 도구", "CLI Provider")}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {CLI_PROVIDERS.map((p) => {
                  const active = form.cli_provider === p;
                  return (
                    <button
                      key={p}
                      onClick={() => setForm({ ...form, cli_provider: p })}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono border transition-all ${
                        active ? "bg-primary/10 text-primary border-primary/30" : ""
                      }`}
                      style={
                        !active ? { borderColor: "var(--th-input-border)", color: "var(--th-text-muted)" } : undefined
                      }
                    >
                      {p}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* ── Full-width: Skill / System Prompt ── */}
        <div className="mt-5 space-y-2">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-medium" style={{ color: "var(--th-text-secondary)" }}>
              {tr("스킬 / 시스템 프롬프트 (.md)", "Skill / System Prompt (.md)")}
            </label>
            {/* Current skill metadata badge */}
            {currentSkillMeta?.skill_id && (
              <span
                className="text-[10px] px-2 py-0.5 rounded-full font-mono"
                style={{
                  background: "var(--th-bg-surface-hover)",
                  color: "var(--th-text-muted)",
                  border: "1px solid var(--th-card-border)",
                }}
              >
                ⚡ {currentSkillMeta.skill_id}
                {currentSkillMeta.skill_repo ? ` · ${currentSkillMeta.skill_repo}` : ""}
              </span>
            )}
          </div>

          <textarea
            value={skillContent}
            onChange={(e) => setForm({ ...form, personality: e.target.value })}
            rows={12}
            spellCheck={false}
            placeholder={tr(
              "---\nname: 에이전트 이름\ndescription: 역할 설명...\n---\n\n# 시스템 프롬프트\n\n여기에 .md 내용을 붙여넣거나 입력하세요...",
              "---\nname: Agent Name\ndescription: Role description...\n---\n\n# System Prompt\n\nPaste or type your .md content here...",
            )}
            className={`${inputCls} resize-y font-mono text-xs`}
            style={{ ...inputStyle, lineHeight: "1.6" }}
          />

          {/* Controls row */}
          <div className="flex items-center justify-between">
            {/* Status indicators */}
            <div className="flex items-center gap-3">
              {hasFrontmatter && (
                <span className="text-[10px] flex items-center gap-1" style={{ color: "var(--th-text-muted)" }}>
                  <span className="text-primary">✓</span>
                  {tr("프론트매터 감지됨", "Frontmatter detected")}
                </span>
              )}
              {skillContent.length > 0 && (
                <span className="text-[10px]" style={{ color: "var(--th-text-muted)" }}>
                  {skillContent.length.toLocaleString()} {tr("자", "chars")}
                </span>
              )}
            </div>

            {/* Action buttons */}
            <div className="flex items-center gap-2">
              {/* Hidden real file input */}
              <input
                ref={fileInputRef}
                type="file"
                accept=".md,text/markdown,text/plain"
                className="hidden"
                onChange={handleFileLoad}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs border transition-colors hover:bg-[var(--th-bg-surface-hover)]"
                style={{ borderColor: "var(--th-input-border)", color: "var(--th-text-secondary)" }}
              >
                📎 {tr(".md 파일 불러오기", "Load from .md file")}
              </button>
              {skillContent.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearSkill}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs border transition-colors hover:bg-destructive hover:border-destructive/30 hover:text-destructive"
                  style={{ borderColor: "var(--th-input-border)", color: "var(--th-text-muted)" }}
                >
                  🗑 {tr("초기화", "Clear")}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Skill conflict error banner */}
        {skillConflictMsg && (
          <div
            className="mt-4 px-3 py-2.5 rounded-lg text-xs flex items-start gap-2"
            style={{
              background: "rgba(239,68,68,0.08)",
              border: "1px solid rgba(239,68,68,0.25)",
              color: "#f87171",
            }}
          >
            <span className="shrink-0 mt-px">⚠</span>
            <span>{skillConflictMsg}</span>
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-2 mt-5 pt-4" style={{ borderTop: "1px solid var(--th-card-border)" }}>
          <button
            onClick={onSave}
            disabled={saving || !form.name.trim()}
            className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium transition-all bg-primary hover:bg-primary active:bg-primary text-foreground disabled:opacity-40 shadow-sm shadow-blue-600/20"
          >
            {saving
              ? tr("처리 중...", "Saving...")
              : isEdit
                ? tr("변경사항 저장", "Save Changes")
                : tr("채용 확정", "Confirm Hire")}
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2.5 rounded-lg text-sm font-medium transition-all hover:bg-[var(--th-bg-surface-hover)]"
            style={{ border: "1px solid var(--th-input-border)", color: "var(--th-text-secondary)" }}
          >
            {tr("취소", "Cancel")}
          </button>
        </div>
      </div>
    </div>
  );
}
