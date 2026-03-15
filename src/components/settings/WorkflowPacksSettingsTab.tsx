import { useCallback, useEffect, useState } from "react";
import * as api from "../../api";
import type { TFunction } from "./types";
import type { WorkflowPackConfig } from "../../api";

interface WorkflowPacksSettingsTabProps {
  t: TFunction;
}

export default function WorkflowPacksSettingsTab({ t }: WorkflowPacksSettingsTabProps) {
  const [packs, setPacks] = useState<WorkflowPackConfig[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingPack, setEditingPack] = useState<Partial<WorkflowPackConfig> | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPacks = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.getWorkflowPacks();
      setPacks(res.packs);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPacks();
  }, [loadPacks]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPack || !editingPack.key) return;

    try {
      setSaving(true);
      setError(null);
      const isNew = !packs.find(p => p.key === editingPack.key);
      const payload = {
        name: editingPack.name || editingPack.key,
        enabled: editingPack.enabled ?? true,
        input_schema: typeof editingPack.input_schema === 'string' ? JSON.parse(editingPack.input_schema) : editingPack.input_schema || {},
        prompt_preset: typeof editingPack.prompt_preset === 'string' ? JSON.parse(editingPack.prompt_preset) : editingPack.prompt_preset || {},
        qa_rules: typeof editingPack.qa_rules === 'string' ? JSON.parse(editingPack.qa_rules) : editingPack.qa_rules || {},
        output_template: typeof editingPack.output_template === 'string' ? JSON.parse(editingPack.output_template) : editingPack.output_template || {},
        routing_keywords: typeof editingPack.routing_keywords === 'string' ? JSON.parse(editingPack.routing_keywords) : editingPack.routing_keywords || [],
        cost_profile: typeof editingPack.cost_profile === 'string' ? JSON.parse(editingPack.cost_profile) : editingPack.cost_profile || {},
      };

      if (isNew) {
        await api.createWorkflowPack({ key: editingPack.key, ...payload });
      } else {
        await api.updateWorkflowPack(editingPack.key, payload);
      }
      
      setEditingPack(null);
      await loadPacks();
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (key: string) => {
    if (!window.confirm("Are you sure you want to delete this pack?")) return;
    try {
      setSaving(true);
      await api.deleteWorkflowPack(key);
      await loadPacks();
    } catch (err) {
      console.error(err);
      alert(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const stringifyForEdit = (obj: unknown) => {
    try {
      return JSON.stringify(obj, null, 2);
    } catch {
      return "{}";
    }
  };

  if (loading && packs.length === 0) {
    return <div className="p-4 text-center text-slate-400">Loading...</div>;
  }

  if (editingPack) {
    const isNew = !packs.find(p => p.key === editingPack.key);
    return (
      <form onSubmit={handleSave} className="space-y-4 rounded-xl border border-slate-700 bg-slate-800 p-4 sm:p-6">
        <h3 className="text-lg font-bold text-white">
          {isNew ? t({ ko: "새 워크플로우 팩", en: "New Workflow Pack", ja: "新規ワークフローパック", zh: "新工作流包" }) : t({ ko: "워크플로우 팩 편집", en: "Edit Workflow Pack", ja: "ワークフローパックの編集", zh: "编辑工作流包" })}
        </h3>
        {error && <div className="text-sm text-red-400">{error}</div>}
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Key (ID)</label>
            <input
              type="text"
              required
              disabled={!isNew}
              value={editingPack.key || ""}
              onChange={(e) => setEditingPack({ ...editingPack, key: e.target.value })}
              className="w-full rounded-md border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-white disabled:opacity-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Name</label>
            <input
              type="text"
              required
              value={editingPack.name || ""}
              onChange={(e) => setEditingPack({ ...editingPack, name: e.target.value })}
              className="w-full rounded-md border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-white"
            />
          </div>
          <div className="md:col-span-2">
            <label className="flex items-center gap-2 text-sm text-white">
              <input
                type="checkbox"
                checked={editingPack.enabled ?? true}
                onChange={(e) => setEditingPack({ ...editingPack, enabled: e.target.checked })}
              />
              Enabled
            </label>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-400 mb-1">Routing Keywords (JSON Array)</label>
            <textarea
              required
              rows={3}
              value={typeof editingPack.routing_keywords === 'string' ? editingPack.routing_keywords : stringifyForEdit(editingPack.routing_keywords || [])}
              onChange={(e) => setEditingPack({ ...editingPack, routing_keywords: e.target.value })}
              className="w-full rounded-md border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-white font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Input Schema (JSON)</label>
            <textarea
              required
              rows={5}
              value={typeof editingPack.input_schema === 'string' ? editingPack.input_schema : stringifyForEdit(editingPack.input_schema || {})}
              onChange={(e) => setEditingPack({ ...editingPack, input_schema: e.target.value })}
              className="w-full rounded-md border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-white font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Prompt Preset (JSON)</label>
            <textarea
              required
              rows={5}
              value={typeof editingPack.prompt_preset === 'string' ? editingPack.prompt_preset : stringifyForEdit(editingPack.prompt_preset || {})}
              onChange={(e) => setEditingPack({ ...editingPack, prompt_preset: e.target.value })}
              className="w-full rounded-md border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-white font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">QA Rules (JSON)</label>
            <textarea
              required
              rows={5}
              value={typeof editingPack.qa_rules === 'string' ? editingPack.qa_rules : stringifyForEdit(editingPack.qa_rules || {})}
              onChange={(e) => setEditingPack({ ...editingPack, qa_rules: e.target.value })}
              className="w-full rounded-md border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-white font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Output Template (JSON)</label>
            <textarea
              required
              rows={5}
              value={typeof editingPack.output_template === 'string' ? editingPack.output_template : stringifyForEdit(editingPack.output_template || {})}
              onChange={(e) => setEditingPack({ ...editingPack, output_template: e.target.value })}
              className="w-full rounded-md border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-white font-mono"
            />
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-slate-700">
          <button
            type="button"
            onClick={() => setEditingPack(null)}
            className="rounded-md border border-slate-600 px-4 py-2 text-sm text-slate-300 hover:bg-slate-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-400">
          {t({ ko: "동적 워크플로우 팩을 관리합니다.", en: "Manage dynamic workflow packs.", ja: "動的ワークフローパックを管理します。", zh: "管理动态工作流包。" })}
        </p>
        <button
          onClick={() => setEditingPack({ enabled: true })}
          className="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-blue-500"
        >
          + {t({ ko: "새 팩", en: "New Pack", ja: "新規パック", zh: "新包" })}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {packs.map((pack) => (
          <div key={pack.key} className="flex flex-col justify-between rounded-xl border border-slate-700/50 bg-slate-800/30 p-4 transition hover:border-slate-600">
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="font-bold text-white flex items-center gap-2">
                  {pack.name}
                  {!pack.enabled && <span className="text-[10px] bg-red-500/20 text-red-400 px-1.5 py-0.5 rounded">Disabled</span>}
                </h4>
                <span className="text-xs font-mono text-slate-500">{pack.key}</span>
              </div>
              <div className="text-xs text-slate-400 truncate mb-4">
                Keywords: {Array.isArray(pack.routing_keywords) ? pack.routing_keywords.join(", ") : "None"}
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-700/50 pt-3">
              <button
                onClick={() => setEditingPack(pack)}
                className="text-xs text-blue-400 hover:text-blue-300 transition"
              >
                Edit
              </button>
              <button
                onClick={() => handleDelete(pack.key)}
                className="text-xs text-red-400 hover:text-red-300 transition"
                disabled={saving}
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}