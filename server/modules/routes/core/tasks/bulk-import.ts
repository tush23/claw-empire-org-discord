/**
 * Bulk task import endpoint.
 *
 * POST /api/projects/:id/tasks/bulk-import
 *
 * Two-phase flow:
 *   1. dry_run=true  → parse + auto-assign, return preview (no DB writes)
 *   2. dry_run=false → accept confirmed items array, create tasks in transaction
 */

import { randomUUID } from "node:crypto";
import type { Express } from "express";
import type { DatabaseSync } from "node:sqlite";
import { parseCsvImport, parseDueDate, normaliseTaskType } from "./bulk-import-csv.ts";
import { autoAssignTask } from "./bulk-import-auto-assign.ts";

const MAX_TASKS_PER_IMPORT = 200;

type NowMs = () => number;
type AppendTaskLog = (taskId: string, kind: string, message: string) => void;

interface Deps {
  app: Express;
  db: DatabaseSync;
  nowMs: NowMs;
  appendTaskLog: AppendTaskLog;
}

export function registerBulkImportRoute({ app, db, nowMs, appendTaskLog }: Deps): void {
  app.post("/api/projects/:id/tasks/bulk-import", (req, res) => {
    const projectId = String(req.params.id);

    const project = db.prepare("SELECT id, default_pack_key FROM projects WHERE id = ?").get(projectId) as
      | { id: string; default_pack_key: string | null }
      | undefined;
    if (!project) return res.status(404).json({ ok: false, error: "project_not_found" });

    const body = req.body ?? {};
    const dryRun: boolean = body.dry_run !== false; // default true
    const csvContent: string | undefined = body.content;

    // ── DRY-RUN: parse & score ──────────────────────────────────────────────
    if (dryRun) {
      if (typeof csvContent !== "string" || !csvContent.trim()) {
        return res.status(400).json({ ok: false, error: "content_required", message: "Provide CSV content" });
      }

      const parsed = parseCsvImport(csvContent);

      if (parsed.rows.length === 0) {
        return res.status(400).json({
          ok: false,
          error: "no_rows_parsed",
          parse_errors: parsed.errors,
          header_warnings: parsed.header_warnings,
        });
      }

      if (parsed.rows.length > MAX_TASKS_PER_IMPORT) {
        return res.status(400).json({
          ok: false,
          error: "too_many_rows",
          message: `Max ${MAX_TASKS_PER_IMPORT} tasks per import. Found ${parsed.rows.length}.`,
        });
      }

      // Existing task titles for duplicate detection
      const existingTasks = db
        .prepare(
          "SELECT id, title FROM tasks WHERE project_id = ? AND status NOT IN ('cancelled','done')",
        )
        .all(projectId) as Array<{ id: string; title: string }>;
      const existingByTitle = new Map(existingTasks.map((t) => [t.title.toLowerCase(), t.id]));

      const preview = parsed.rows.map((row) => {
        const assigned = autoAssignTask(db, {
          title: row.title,
          description: row.description,
          department_raw: row.department_raw,
          assignee_raw: row.assignee_raw,
          workflow_pack_key: project.default_pack_key,
        });

        const dupId = existingByTitle.get(row.title.toLowerCase()) ?? null;

        return {
          _row: row.row,
          title: row.title,
          description: row.description,
          department_id: assigned.department_id,
          assigned_agent_id: assigned.agent_id,
          priority: row.priority ?? 0,
          task_type: normaliseTaskType(row.task_type_raw),
          labels: row.labels_raw ? JSON.stringify(row.labels_raw.split(",").map((s) => s.trim())) : null,
          deadline: parseDueDate(row.due_date_raw),
          confidence: Math.round(assigned.confidence * 100) / 100,
          match_reason: assigned.match_reason,
          duplicate_of_task_id: dupId,
          status_raw: row.status_raw,
          parent_task_id: row.parent_task_raw || null,
          estimated_hours: row.estimated_hours,
          story_points: row.story_points,
        };
      });

      return res.json({
        ok: true,
        dry_run: true,
        total: preview.length,
        preview,
        parse_errors: parsed.errors,
        header_warnings: parsed.header_warnings,
      });
    }

    // ── EXECUTE: create tasks ───────────────────────────────────────────────
    const items: Array<{
      _row: number;
      title: string;
      description?: string | null;
      department_id?: string | null;
      assigned_agent_id?: string | null;
      priority?: number;
      task_type?: string;
      deadline?: number | null;
      // New fields
      labels?: string | null; // Expecting JSON string from dry-run preview
      estimated_hours?: number | null;
      story_points?: number | null;
      parent_task_id?: string | null;
    }> = body.items;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ ok: false, error: "items_required", message: "Provide items array from dry-run" });
    }

    if (items.length > MAX_TASKS_PER_IMPORT) {
      return res.status(400).json({
        ok: false,
        error: "too_many_items",
        message: `Max ${MAX_TASKS_PER_IMPORT} tasks per import`,
      });
    }

    const batchId = randomUUID();
    const t = nowMs();
    const created: Array<{ id: string; title: string }> = [];
    const skipped: Array<{ row: number; reason: string }> = [];
    const errors: Array<{ row: number; message: string }> = [];

    try {
      // Use begin/commit manually (db is DatabaseSync — synchronous)
      db.exec("BEGIN");
      try {
        // Create batch record
        db.prepare(
          "INSERT INTO task_import_batches (id, project_id, source_format, task_count, created_at) VALUES (?, ?, 'csv', ?, ?)",
        ).run(batchId, projectId, items.length, t);

        for (const item of items) {
          const rowNum = item._row ?? 0;

          const title = (item.title ?? "").trim();
          if (!title) {
            errors.push({ row: rowNum, message: "title is empty" });
            continue;
          }

          const validTaskTypes = new Set(["general", "development", "design", "analysis", "presentation", "documentation"]);
          const taskType = validTaskTypes.has(item.task_type ?? "") ? item.task_type! : "general";

          const priority = typeof item.priority === "number" ? Math.max(0, Math.min(5, item.priority)) : 0;

          const taskId = randomUUID();
          db.prepare(
            `INSERT INTO tasks
              (id, title, description, department_id, assigned_agent_id, project_id, status,
               priority, task_type, workflow_pack_key, deadline, import_batch_id, created_at, updated_at,
               labels, estimated_hours, story_points, parent_task_id)
             VALUES (?, ?, ?, ?, ?, ?, 'inbox', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).run(
            taskId,
            title,
            item.description ?? null,
            item.department_id ?? null,
            item.assigned_agent_id ?? null,
            projectId,
            priority,
            taskType,
            project.default_pack_key ?? "development",
            item.deadline ?? null,
            batchId,
            t,
            t,
            item.labels ?? null, // New field
            item.estimated_hours ?? null, // New field
            item.story_points ?? null, // New field
            item.parent_task_id ?? null, // New field
          );

          appendTaskLog(taskId, "system", `Imported via CSV bulk import (batch ${batchId})`);
          created.push({ id: taskId, title });
        }

        // Update batch task_count to actual created count
        db.prepare("UPDATE task_import_batches SET task_count = ? WHERE id = ?").run(created.length, batchId);

        // Touch project last_used_at
        db.prepare("UPDATE projects SET last_used_at = ?, updated_at = ? WHERE id = ?").run(t, t, projectId);

        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return res.status(500).json({ ok: false, error: "import_failed", message: msg });
    }

    return res.json({
      ok: true,
      dry_run: false,
      batch_id: batchId,
      created_count: created.length,
      skipped_count: skipped.length,
      error_count: errors.length,
      created,
      skipped,
      errors,
    });
  });
}
