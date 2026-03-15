import type { RuntimeContext } from "../../../types/runtime-context.ts";
import type { SQLInputValue } from "node:sqlite";
import { resolveSessionWorkflowPackFromDb } from "../../../messenger/session-agent-routing.ts";
import {
  DEFAULT_WORKFLOW_PACK_KEY,
  DEFAULT_WORKFLOW_PACK_SEEDS,
  isWorkflowPackKey,
  type WorkflowPackKey,
} from "../../workflow/packs/definitions.ts";

type WorkflowPackRow = {
  key: string;
  name: string;
  enabled: number;
  input_schema_json: string;
  prompt_preset_json: string;
  qa_rules_json: string;
  output_template_json: string;
  routing_keywords_json: string;
  cost_profile_json: string;
  created_at: number;
  updated_at: number;
};

type WorkflowRouteResult = {
  packKey: WorkflowPackKey;
  confidence: number;
  reason: string;
  candidates: Array<{ packKey: WorkflowPackKey; confidence: number; reason: string }>;
  requiresConfirmation: boolean;
};

function normalizeJsonStorageInput(value: unknown): { ok: true; json: string } | { ok: false; error: string } {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return { ok: false, error: "empty_json_text" };
    try {
      const parsed = JSON.parse(trimmed);
      return { ok: true, json: JSON.stringify(parsed) };
    } catch {
      return { ok: false, error: "invalid_json_text" };
    }
  }
  if (value === undefined) return { ok: false, error: "missing_json_value" };
  return { ok: true, json: JSON.stringify(value) };
}

function parseStoredJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function classifyWorkflowPack(db: Pick<RuntimeContext["db"], "prepare">, text: string): WorkflowRouteResult {
  const normalized = String(text || "").trim();
  const lower = normalized.toLowerCase();
  if (!lower) {
    return {
      packKey: DEFAULT_WORKFLOW_PACK_KEY,
      confidence: 0.35,
      reason: "empty_text",
      candidates: [{ packKey: DEFAULT_WORKFLOW_PACK_KEY, confidence: 0.35, reason: "empty_text" }],
      requiresConfirmation: true,
    };
  }

  const scoreByPack = new Map<WorkflowPackKey, number>();
  const addScore = (key: WorkflowPackKey, delta: number) => {
    scoreByPack.set(key, (scoreByPack.get(key) ?? 0) + delta);
  };

  const matcher = (re: RegExp): boolean => re.test(normalized) || re.test(lower);

  const packs = db.prepare("SELECT key, routing_keywords_json FROM workflow_packs WHERE enabled = 1").all() as Array<{ key: string; routing_keywords_json: string }>;
  
  for (const pack of packs) {
    let keywords: string[] = [];
    try {
      keywords = JSON.parse(pack.routing_keywords_json);
    } catch {
      continue;
    }
    
    if (Array.isArray(keywords) && keywords.length > 0) {
      // Escape keywords for regex and create a single pattern
      const escaped = keywords.map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      const pattern = new RegExp(`(${escaped.join('|')})`, 'i');
      if (matcher(pattern)) {
        addScore(pack.key, 0.75); // base score for keyword match
      }
    }
  }

  if (scoreByPack.size <= 0) {
    addScore("development", 0.5);
  }

  const sorted = Array.from(scoreByPack.entries())
    .map(([packKey, confidence]) => ({ packKey, confidence: Math.min(confidence, 0.98), reason: "keyword_match" }))
    .sort((a, b) => b.confidence - a.confidence);

  const top = sorted[0]!;
  const requiresConfirmation = top.confidence < 0.72;
  return {
    packKey: top.packKey,
    confidence: top.confidence,
    reason: top.reason,
    candidates: sorted.slice(0, 3),
    requiresConfirmation,
  };
}

export function registerWorkflowPackRoutes(
  ctx: Pick<RuntimeContext, "app" | "db" | "nowMs" | "normalizeTextField">,
): void {
  const { app, db, nowMs, normalizeTextField } = ctx;

  app.get("/api/workflow-packs", (_req, res) => {
    const rows = db
      .prepare(
        `
      SELECT *
      FROM workflow_packs
      ORDER BY
        CASE key
          WHEN 'development' THEN 1
          WHEN 'report' THEN 2
          WHEN 'web_research_report' THEN 3
          WHEN 'roleplay' THEN 4
          WHEN 'novel' THEN 5
          WHEN 'video_preprod' THEN 6
          ELSE 99
        END,
        key
    `,
      )
      .all() as WorkflowPackRow[];

    if (rows.length <= 0) {
      const fallback = DEFAULT_WORKFLOW_PACK_SEEDS.map((pack) => ({
        key: pack.key,
        name: pack.name,
        enabled: true,
        input_schema: pack.inputSchema,
        prompt_preset: pack.promptPreset,
        qa_rules: pack.qaRules,
        output_template: pack.outputTemplate,
        routing_keywords: pack.routingKeywords,
        cost_profile: pack.costProfile,
      }));
      return res.json({ packs: fallback, source: "seed_fallback" });
    }

    const packs = rows.map((row) => ({
      key: row.key,
      name: row.name,
      enabled: row.enabled !== 0,
      input_schema: parseStoredJson(row.input_schema_json),
      prompt_preset: parseStoredJson(row.prompt_preset_json),
      qa_rules: parseStoredJson(row.qa_rules_json),
      output_template: parseStoredJson(row.output_template_json),
      routing_keywords: parseStoredJson(row.routing_keywords_json),
      cost_profile: parseStoredJson(row.cost_profile_json),
      created_at: row.created_at,
      updated_at: row.updated_at,
    }));
    return res.json({ packs });
  });

  app.post("/api/workflow-packs", (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const packKey = normalizeTextField(body.key);
    if (!packKey || !isWorkflowPackKey(packKey)) {
      return res.status(400).json({ error: "invalid_pack_key", message: "Key is required and cannot be empty." });
    }

    const existing = db.prepare("SELECT key FROM workflow_packs WHERE key = ?").get(packKey);
    if (existing) {
      return res.status(409).json({ error: "pack_already_exists" });
    }

    const name = normalizeTextField(body.name) || packKey;
    const enabled = body.enabled === false || body.enabled === 0 || String(body.enabled) === "0" ? 0 : 1;

    const getJsonField = (aliases: string[], defaultValue: unknown = {}): string => {
      const alias = aliases.find((candidate) => candidate in body);
      if (!alias) return JSON.stringify(defaultValue);
      const normalized = normalizeJsonStorageInput(body[alias]);
      return normalized.ok ? normalized.json : JSON.stringify(defaultValue);
    };

    const inputSchemaJson = getJsonField(["input_schema", "inputSchema", "input_schema_json"]);
    const promptPresetJson = getJsonField(["prompt_preset", "promptPreset", "prompt_preset_json"]);
    const qaRulesJson = getJsonField(["qa_rules", "qaRules", "qa_rules_json"]);
    const outputTemplateJson = getJsonField(["output_template", "outputTemplate", "output_template_json"]);
    const routingKeywordsJson = getJsonField(["routing_keywords", "routingKeywords", "routing_keywords_json"], []);
    const costProfileJson = getJsonField(["cost_profile", "costProfile", "cost_profile_json"]);

    const t = nowMs();

    db.prepare(`
      INSERT INTO workflow_packs (
        key, name, enabled, input_schema_json, prompt_preset_json, qa_rules_json, output_template_json, routing_keywords_json, cost_profile_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      packKey, name, enabled, inputSchemaJson, promptPresetJson, qaRulesJson, outputTemplateJson, routingKeywordsJson, costProfileJson, t, t
    );

    const row = db.prepare("SELECT * FROM workflow_packs WHERE key = ?").get(packKey) as WorkflowPackRow | undefined;
    if (!row) return res.status(500).json({ error: "pack_creation_failed" });

    return res.json({
      ok: true,
      pack: {
        key: row.key,
        name: row.name,
        enabled: row.enabled !== 0,
        input_schema: parseStoredJson(row.input_schema_json),
        prompt_preset: parseStoredJson(row.prompt_preset_json),
        qa_rules: parseStoredJson(row.qa_rules_json),
        output_template: parseStoredJson(row.output_template_json),
        routing_keywords: parseStoredJson(row.routing_keywords_json),
        cost_profile: parseStoredJson(row.cost_profile_json),
        created_at: row.created_at,
        updated_at: row.updated_at,
      }
    });
  });

  app.delete("/api/workflow-packs/:key", (req, res) => {
    const packKey = String(req.params.key || "").trim();
    if (!packKey) return res.status(400).json({ error: "invalid_pack_key" });

    const existing = db.prepare("SELECT key FROM workflow_packs WHERE key = ?").get(packKey);
    if (!existing) return res.status(404).json({ error: "pack_not_found" });

    if (packKey === DEFAULT_WORKFLOW_PACK_KEY) {
      return res.status(400).json({ error: "cannot_delete_default_pack" });
    }

    db.prepare("DELETE FROM workflow_packs WHERE key = ?").run(packKey);
    return res.json({ ok: true });
  });

  app.put("/api/workflow-packs/:key", (req, res) => {
    const packKey = String(req.params.key || "").trim();
    if (!isWorkflowPackKey(packKey)) return res.status(400).json({ error: "invalid_pack_key" });

    const existing = db.prepare("SELECT key FROM workflow_packs WHERE key = ?").get(packKey) as
      | { key: string }
      | undefined;
    if (!existing) return res.status(404).json({ error: "pack_not_found" });

    const body = (req.body ?? {}) as Record<string, unknown>;
    const updates: string[] = ["updated_at = ?"];
    const params: SQLInputValue[] = [nowMs()];

    if ("name" in body) {
      const name = normalizeTextField(body.name);
      if (!name) return res.status(400).json({ error: "name_required" });
      updates.push("name = ?");
      params.push(name);
    }
    if ("enabled" in body) {
      const enabled = body.enabled === false || body.enabled === 0 || String(body.enabled) === "0" ? 0 : 1;
      updates.push("enabled = ?");
      params.push(enabled);
    }

    const jsonFieldSpecs: Array<{ dbField: string; aliases: string[] }> = [
      { dbField: "input_schema_json", aliases: ["input_schema", "inputSchema", "input_schema_json"] },
      { dbField: "prompt_preset_json", aliases: ["prompt_preset", "promptPreset", "prompt_preset_json"] },
      { dbField: "qa_rules_json", aliases: ["qa_rules", "qaRules", "qa_rules_json"] },
      { dbField: "output_template_json", aliases: ["output_template", "outputTemplate", "output_template_json"] },
      { dbField: "routing_keywords_json", aliases: ["routing_keywords", "routingKeywords", "routing_keywords_json"] },
      { dbField: "cost_profile_json", aliases: ["cost_profile", "costProfile", "cost_profile_json"] },
    ];

    for (const spec of jsonFieldSpecs) {
      const alias = spec.aliases.find((candidate) => candidate in body);
      if (!alias) continue;
      const normalized = normalizeJsonStorageInput(body[alias]);
      if (!normalized.ok) {
        return res.status(400).json({ error: "invalid_json_field", field: alias, reason: normalized.error });
      }
      updates.push(`${spec.dbField} = ?`);
      params.push(normalized.json);
    }

    if (updates.length <= 1) return res.status(400).json({ error: "no_fields" });

    params.push(packKey);
    db.prepare(`UPDATE workflow_packs SET ${updates.join(", ")} WHERE key = ?`).run(...params);

    const row = db.prepare("SELECT * FROM workflow_packs WHERE key = ?").get(packKey) as WorkflowPackRow | undefined;
    if (!row) return res.status(500).json({ error: "pack_reload_failed" });

    return res.json({
      ok: true,
      pack: {
        key: row.key,
        name: row.name,
        enabled: row.enabled !== 0,
        input_schema: parseStoredJson(row.input_schema_json),
        prompt_preset: parseStoredJson(row.prompt_preset_json),
        qa_rules: parseStoredJson(row.qa_rules_json),
        output_template: parseStoredJson(row.output_template_json),
        routing_keywords: parseStoredJson(row.routing_keywords_json),
        cost_profile: parseStoredJson(row.cost_profile_json),
        created_at: row.created_at,
        updated_at: row.updated_at,
      },
    });
  });

  app.post("/api/workflow/route", (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const text = normalizeTextField(body.text) ?? "";
    const explicitPackKey = normalizeTextField(body.workflow_pack_key ?? body.packKey);
    const sessionKey = normalizeTextField(body.session_key ?? body.sessionKey);
    const projectId = normalizeTextField(body.project_id ?? body.projectId);

    const enabledRows = db.prepare("SELECT key FROM workflow_packs WHERE enabled = 1").all() as Array<{ key: string }>;
    const enabledSet = new Set<WorkflowPackKey>(
      enabledRows.map((row) => row.key).filter((rowKey): rowKey is WorkflowPackKey => isWorkflowPackKey(rowKey)),
    );
    const isEnabled = (packKey: WorkflowPackKey): boolean => enabledSet.size <= 0 || enabledSet.has(packKey);

    if (explicitPackKey && isWorkflowPackKey(explicitPackKey) && isEnabled(explicitPackKey)) {
      return res.json({
        packKey: explicitPackKey,
        confidence: 1,
        reason: "explicit_request",
        candidates: [{ packKey: explicitPackKey, confidence: 1, reason: "explicit_request" }],
        requiresConfirmation: false,
      });
    }

    if (sessionKey) {
      const sessionPack = resolveSessionWorkflowPackFromDb({ db, sessionKey });
      if (sessionPack && isEnabled(sessionPack)) {
        return res.json({
          packKey: sessionPack,
          confidence: 0.95,
          reason: "session_default",
          candidates: [{ packKey: sessionPack, confidence: 0.95, reason: "session_default" }],
          requiresConfirmation: false,
        });
      }
    }

    if (projectId) {
      const row = db.prepare("SELECT default_pack_key FROM projects WHERE id = ?").get(projectId) as
        | { default_pack_key?: string | null }
        | undefined;
      const projectPack = normalizeTextField(row?.default_pack_key);
      if (projectPack && isWorkflowPackKey(projectPack) && isEnabled(projectPack)) {
        return res.json({
          packKey: projectPack,
          confidence: 0.9,
          reason: "project_default",
          candidates: [{ packKey: projectPack, confidence: 0.9, reason: "project_default" }],
          requiresConfirmation: false,
        });
      }
    }

    const inferred = classifyWorkflowPack(db, text);
    const inferredEnabled = isEnabled(inferred.packKey)
      ? inferred
      : {
          ...inferred,
          packKey: DEFAULT_WORKFLOW_PACK_KEY,
          confidence: Math.min(inferred.confidence, 0.6),
          reason: "inferred_pack_disabled",
          requiresConfirmation: true,
        };
    return res.json(inferredEnabled);
  });
}
