import { useState, useRef, useCallback } from "react";
import { useI18n } from "../../i18n";
import type { Agent, Department } from "../../types";
import {
    bulkImportTasksDryRun,
    bulkImportTasksExecute,
    type BulkImportPreviewItem,
} from "../../api/organization-projects";

interface BulkImportModalProps {
    projectId: string;
    agents: Agent[];
    departments: Department[];
    onClose: () => void;
    onComplete: (createdCount: number) => void;
}

type Step = "input" | "preview" | "done";

const EXAMPLE_CSV = `title,description,department,priority,task_type,assignee
Fix login bug,Users cannot login with OAuth,dev,5,development,
Add dark mode,Implement dark theme toggle,design,3,design,
Write unit tests,Add coverage for auth module,qa,4,development,`;

export default function BulkImportModal({
    projectId,
    agents,
    departments,
    onClose,
    onComplete,
}: BulkImportModalProps) {
    const { t } = useI18n();
    const [step, setStep] = useState<Step>("input");
    const [csvContent, setCsvContent] = useState("");
    const [preview, setPreview] = useState<BulkImportPreviewItem[]>([]);
    const [parseErrors, setParseErrors] = useState<Array<{ row: number; message: string }>>([]);
    const [headerWarnings, setHeaderWarnings] = useState<string[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [result, setResult] = useState<{ created: number; errors: number } | null>(null);
    const fileRef = useRef<HTMLInputElement>(null);

    const handleFileLoad = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => setCsvContent(String(ev.target?.result ?? ""));
        reader.readAsText(file);
    }, []);

    const handlePreview = useCallback(async () => {
        if (!csvContent.trim()) {
            setError(t({ ko: "CSV 내용을 입력하세요", en: "Enter CSV content", ja: "CSV内容を入力", zh: "请输入CSV内容" }));
            return;
        }
        setLoading(true);
        setError(null);
        try {
            const res = await bulkImportTasksDryRun(projectId, csvContent);
            setPreview(res.preview);
            setParseErrors(res.parse_errors);
            setHeaderWarnings(res.header_warnings);
            setStep("preview");
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setLoading(false);
        }
    }, [csvContent, projectId, t]);

    const handleImport = useCallback(async () => {
        const toImport = preview.filter((item) => !item._skip);
        if (toImport.length === 0) {
            setError(t({ ko: "가져올 항목이 없습니다", en: "No items to import", ja: "インポートする項目がありません", zh: "没有可导入的项目" }));
            return;
        }
        setLoading(true);
        setError(null);
        try {
            const res = await bulkImportTasksExecute(projectId, toImport);
            setResult({ created: res.created_count, errors: res.error_count });
            setStep("done");
            onComplete(res.created_count);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setLoading(false);
        }
    }, [preview, projectId, t, onComplete]);

    const updatePreviewItem = useCallback(
        (rowIndex: number, patch: Partial<BulkImportPreviewItem & { _skip?: boolean }>) => {
            setPreview((prev) =>
                prev.map((item, i) => (i === rowIndex ? { ...item, ...patch } : item)),
            );
        },
        [],
    );

    const confidenceColor = (c: number) => {
        if (c >= 0.75) return "text-primary";
        if (c >= 0.4) return "text-yellow-400";
        return "text-destructive";
    };

    const VALID_TASK_TYPES = ["general", "development", "design", "analysis", "presentation", "documentation"] as const;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
            <div className="w-full max-w-4xl mx-4 rounded-2xl border border-border bg-background shadow-2xl flex flex-col max-h-[90vh]">
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-border flex-shrink-0">
                    <div>
                        <h2 className="text-lg font-bold text-foreground">
                            📊 {t({ ko: "CSV 일괄 가져오기", en: "CSV Bulk Import", ja: "CSVバルクインポート", zh: "CSV批量导入" })}
                        </h2>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            {step === "input" && t({ ko: "CSV 내용을 붙여넣거나 파일을 업로드하세요", en: "Paste CSV or upload a file", ja: "CSVを貼り付けるかファイルをアップロード", zh: "粘贴CSV或上传文件" })}
                            {step === "preview" && t({ ko: `${preview.length}개 업무 미리보기 — 담당자와 부서를 수정할 수 있습니다`, en: `Preview ${preview.length} tasks — edit assignments before importing`, ja: `${preview.length}件のタスクをプレビュー`, zh: `预览 ${preview.length} 个任务` })}
                            {step === "done" && t({ ko: "가져오기 완료", en: "Import complete", ja: "インポート完了", zh: "导入完成" })}
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        className="text-muted-foreground hover:text-foreground transition text-xl leading-none"
                    >
                        ✕
                    </button>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto p-6">
                    {/* STEP 1: Input */}
                    {step === "input" && (
                        <div className="flex flex-col gap-4">
                            <div className="flex items-center gap-3">
                                <input
                                    ref={fileRef}
                                    type="file"
                                    accept=".csv,text/csv"
                                    className="hidden"
                                    onChange={handleFileLoad}
                                />
                                <button
                                    type="button"
                                    onClick={() => fileRef.current?.click()}
                                    className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground hover:bg-card transition"
                                >
                                    📁 {t({ ko: "파일 선택", en: "Choose file", ja: "ファイル選択", zh: "选择文件" })}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setCsvContent(EXAMPLE_CSV)}
                                    className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground hover:bg-card transition"
                                >
                                    {t({ ko: "예시 사용", en: "Use example", ja: "サンプルを使用", zh: "使用示例" })}
                                </button>
                                {csvContent && (
                                    <button
                                        type="button"
                                        onClick={() => setCsvContent("")}
                                        className="text-xs text-muted-foreground hover:text-destructive transition"
                                    >
                                        {t({ ko: "지우기", en: "Clear", ja: "クリア", zh: "清除" })}
                                    </button>
                                )}
                            </div>

                            <textarea
                                value={csvContent}
                                onChange={(e) => setCsvContent(e.target.value)}
                                placeholder={`title,description,department,priority\n"Fix login bug","OAuth broken",dev,5\n"Add dark mode","Dark theme",design,3`}
                                className="w-full h-52 rounded-lg border border-border bg-card px-3 py-2 font-mono text-xs text-foreground placeholder-slate-500 focus:border-primary/30 focus:outline-none resize-none"
                                spellCheck={false}
                            />

                            <div className="rounded-lg bg-card border border-border p-3 text-xs text-muted-foreground">
                                <p className="font-semibold text-muted-foreground mb-1">
                                    {t({ ko: "지원 컬럼", en: "Supported columns", ja: "対応カラム", zh: "支持的列" })}
                                </p>
                                <p>
                                    <span className="text-primary">title*</span>,{" "}
                                    description, department, priority (1–5), task_type, labels, assignee, due_date, status, estimated_hours, story_points, parent_task
                                </p>
                                <p className="mt-1 text-muted-foreground">
                                    {t({ ko: "department·assignee 미입력 시 자동 배정됩니다", en: "dept/assignee auto-assigned if blank", ja: "未入力の場合は自動割り当て", zh: "留空则自动分配" })}
                                </p>
                            </div>
                        </div>
                    )}

                    {/* STEP 2: Preview */}
                    {step === "preview" && (
                        <div className="flex flex-col gap-3">
                            {headerWarnings.length > 0 && (
                                <div className="rounded-lg bg-yellow-900/30 border border-yellow-700 p-2 text-xs text-yellow-300">
                                    {headerWarnings.map((w, i) => <div key={i}>⚠ {w}</div>)}
                                </div>
                            )}
                            {parseErrors.length > 0 && (
                                <div className="rounded-lg bg-destructive/10 border border-destructive/30 p-2 text-xs text-destructive">
                                    {parseErrors.map((e, i) => <div key={i}>✗ Row {e.row}: {e.message}</div>)}
                                </div>
                            )}

                            <div className="overflow-x-auto">
                                <table className="w-full text-xs border-collapse">
                                    <thead>
                                        <tr className="border-b border-border text-left text-muted-foreground">
                                            <th className="py-2 pr-2 w-6">
                                                <input
                                                    type="checkbox"
                                                    checked={preview.every((p) => !(p as any)._skip)}
                                                    onChange={(e) =>
                                                        setPreview((prev) =>
                                                            prev.map((item) => ({ ...item, _skip: !e.target.checked })),
                                                        )
                                                    }
                                                    className="accent-blue-500"
                                                />
                                            </th>
                                            <th className="py-2 pr-3 font-semibold">Title</th>
                                            <th className="py-2 pr-3 font-semibold">Department</th>
                                            <th className="py-2 pr-3 font-semibold">Agent</th>
                                            <th className="py-2 pr-3 font-semibold">Type</th>
                                            <th className="py-2 pr-3 font-semibold">Pri</th>
                                            <th className="py-2 pr-3 font-semibold">Confidence</th>
                                            <th className="py-2 pr-3 font-semibold">Labels</th>
                                            <th className="py-2 pr-3 font-semibold">Due Date</th>
                                            <th className="py-2 pr-3 font-semibold">Est. Hours</th>
                                            <th className="py-2 pr-3 font-semibold">Story Points</th>
                                            <th className="py-2 pr-3 font-semibold">Parent Task</th>
                                            </tr>
                                    </thead>
                                    <tbody>
                                        {preview.map((item, idx) => {
                                            const isSkipped = (item as any)._skip;
                                            const isDup = !!item.duplicate_of_task_id;
                                            return (
                                                <tr
                                                    key={idx}
                                                    className={`border-b border-border ${isSkipped ? "opacity-40" : ""} ${isDup ? "bg-yellow-900/10" : ""}`}
                                                >
                                                    <td className="py-1.5 pr-2">
                                                        <input
                                                            type="checkbox"
                                                            checked={!isSkipped}
                                                            onChange={(e) => updatePreviewItem(idx, { _skip: !e.target.checked } as any)}
                                                            className="accent-blue-500"
                                                        />
                                                    </td>
                                                    <td className="py-1.5 pr-3">
                                                        <div className="font-medium text-foreground max-w-[160px] truncate" title={item.title}>
                                                            {item.title}
                                                        </div>
                                                        {isDup && (
                                                            <div className="text-[10px] text-yellow-400">⚠ duplicate</div>
                                                        )}
                                                        {item.description && (
                                                            <div className="text-[10px] text-muted-foreground max-w-[160px] truncate">{item.description}</div>
                                                        )}
                                                    </td>
                                                    <td className="py-1.5 pr-3">
                                                        <select
                                                            value={item.department_id ?? ""}
                                                            onChange={(e) => updatePreviewItem(idx, { department_id: e.target.value || null })}
                                                            className="rounded bg-muted border border-border px-1.5 py-0.5 text-xs text-foreground max-w-[110px]"
                                                        >
                                                            <option value="">{t({ ko: "미지정", en: "None", ja: "未指定", zh: "未指定" })}</option>
                                                            {departments.map((d) => (
                                                                <option key={d.id} value={d.id}>
                                                                    {d.icon} {d.name}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </td>
                                                    <td className="py-1.5 pr-3">
                                                        <select
                                                            value={item.assigned_agent_id ?? ""}
                                                            onChange={(e) => updatePreviewItem(idx, { assigned_agent_id: e.target.value || null })}
                                                            className="rounded bg-muted border border-border px-1.5 py-0.5 text-xs text-foreground max-w-[110px]"
                                                        >
                                                            <option value="">{t({ ko: "자동", en: "Auto", ja: "自動", zh: "自动" })}</option>
                                                            {agents
                                                                .filter((a) => !item.department_id || a.department_id === item.department_id)
                                                                .map((a) => (
                                                                    <option key={a.id} value={a.id}>
                                                                        {a.avatar_emoji} {a.name}
                                                                    </option>
                                                                ))}
                                                        </select>
                                                    </td>
                                                    <td className="py-1.5 pr-3">
                                                        <select
                                                            value={item.task_type}
                                                            onChange={(e) => updatePreviewItem(idx, { task_type: e.target.value as any })}
                                                            className="rounded bg-muted border border-border px-1.5 py-0.5 text-xs text-foreground"
                                                        >
                                                            {VALID_TASK_TYPES.map((tt) => (
                                                                <option key={tt} value={tt}>{tt}</option>
                                                            ))}
                                                        </select>
                                                    </td>
                                                    <td className="py-1.5 pr-3">
                                                        <input
                                                            type="number"
                                                            min={0}
                                                            max={5}
                                                            value={item.priority}
                                                            onChange={(e) => updatePreviewItem(idx, { priority: Number(e.target.value) })}
                                                            className="w-10 rounded bg-muted border border-border px-1 py-0.5 text-xs text-foreground text-center"
                                                        />
                                                    </td>
                                                    <td className="py-1.5">
                                                        <span className={`font-mono ${confidenceColor(item.confidence)}`}>
                                                            {Math.round(item.confidence * 100)}%
                                                        </span>
                                                        <div className="text-[10px] text-muted-foreground max-w-[100px] truncate" title={item.match_reason}>
                                                            {item.match_reason}
                                                        </div>
                                                    </td>
                                                    <td className="py-1.5 pr-3">
                                                        {item.labels && JSON.parse(item.labels).join(", ")}
                                                    </td>
                                                    <td className="py-1.5 pr-3">
                                                        {item.deadline && new Date(item.deadline).toLocaleDateString()}
                                                    </td>
                                                    <td className="py-1.5 pr-3">
                                                        {item.estimated_hours}
                                                    </td>
                                                    <td className="py-1.5 pr-3">
                                                        {item.story_points}
                                                    </td>
                                                    <td className="py-1.5 pr-3">
                                                        {item.parent_task_id}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* STEP 3: Done */}
                    {step === "done" && result && (
                        <div className="flex flex-col items-center justify-center gap-4 py-8">
                            <div className="text-5xl">✅</div>
                            <div className="text-center">
                                <p className="text-xl font-bold text-foreground">
                                    {t({ ko: `${result.created}개 업무 생성 완료`, en: `${result.created} tasks created`, ja: `${result.created}件のタスクを作成`, zh: `已创建 ${result.created} 个任务` })}
                                </p>
                                {result.errors > 0 && (
                                    <p className="text-sm text-destructive mt-1">
                                        {result.errors} {t({ ko: "개 오류", en: "errors", ja: "エラー", zh: "个错误" })}
                                    </p>
                                )}
                            </div>
                        </div>
                    )}

                    {error && (
                        <div className="mt-3 rounded-lg bg-destructive/10 border border-destructive/30 p-2 text-xs text-destructive">
                            {error}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="flex items-center justify-between px-6 py-4 border-t border-border flex-shrink-0">
                    <div className="text-xs text-muted-foreground">
                        {step === "preview" && (
                            <span>
                                {preview.filter((p) => !(p as any)._skip).length} /{" "}
                                {preview.length}{" "}
                                {t({ ko: "개 선택됨", en: "selected", ja: "件選択", zh: "已选择" })}
                            </span>
                        )}
                    </div>
                    <div className="flex gap-2">
                        {step === "preview" && (
                            <button
                                onClick={() => setStep("input")}
                                className="rounded-lg border border-border px-4 py-1.5 text-xs text-muted-foreground hover:bg-card transition"
                            >
                                ← {t({ ko: "돌아가기", en: "Back", ja: "戻る", zh: "返回" })}
                            </button>
                        )}
                        <button
                            onClick={onClose}
                            className="rounded-lg border border-border px-4 py-1.5 text-xs text-muted-foreground hover:bg-card transition"
                        >
                            {step === "done"
                                ? t({ ko: "닫기", en: "Close", ja: "閉じる", zh: "关闭" })
                                : t({ ko: "취소", en: "Cancel", ja: "キャンセル", zh: "取消" })}
                        </button>
                        {step === "input" && (
                            <button
                                onClick={handlePreview}
                                disabled={loading || !csvContent.trim()}
                                className="rounded-lg bg-primary px-4 py-1.5 text-xs font-semibold text-foreground hover:bg-primary transition disabled:opacity-50"
                            >
                                {loading
                                    ? t({ ko: "분석 중...", en: "Analysing...", ja: "分析中...", zh: "分析中..." })
                                    : t({ ko: "미리보기 →", en: "Preview →", ja: "プレビュー →", zh: "预览 →" })}
                            </button>
                        )}
                        {step === "preview" && (
                            <button
                                onClick={handleImport}
                                disabled={loading || preview.filter((p) => !(p as any)._skip).length === 0}
                                className="rounded-lg bg-primary px-4 py-1.5 text-xs font-semibold text-foreground hover:bg-primary transition disabled:opacity-50"
                            >
                                {loading
                                    ? t({ ko: "가져오는 중...", en: "Importing...", ja: "インポート中...", zh: "导入中..." })
                                    : t({
                                          ko: `${preview.filter((p) => !(p as any)._skip).length}개 가져오기`,
                                          en: `Import ${preview.filter((p) => !(p as any)._skip).length}`,
                                          ja: `${preview.filter((p) => !(p as any)._skip).length}件インポート`,
                                          zh: `导入 ${preview.filter((p) => !(p as any)._skip).length}`,
                                      })}
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
