/**
 * CSV bulk import parser for tasks.
 *
 * Supported columns (case-insensitive headers):
 *   title*, description, department, priority, task_type, labels,
 *   assignee, due_date, project, status, estimated_hours, story_points, parent_task
 *
 * * = required
 */

export interface ParsedCsvRow {
  /** Row index (1-based, after header) */
  row: number;
  title: string;
  description: string | null;
  /** Raw department string as written in CSV */
  department_raw: string | null;
  priority: number | null;
  /** Raw task_type as written in CSV */
  task_type_raw: string | null;
  /** Comma-separated labels from CSV */
  labels_raw: string | null;
  /** Assignee name or email as written */
  assignee_raw: string | null;
  /** ISO date string or null */
  due_date_raw: string | null;
  /** Project name or id as written */
  project_raw: string | null;
  /** Status as written */
  status_raw: string | null;
  estimated_hours: number | null;
  story_points: number | null;
  /** Parent task reference */
  parent_task_raw: string | null;
}

export interface CsvParseError {
  row: number;
  message: string;
}

export interface CsvParseResult {
  rows: ParsedCsvRow[];
  errors: CsvParseError[];
  header_warnings: string[];
}

// Maps normalised header variants → canonical field name
const HEADER_MAP: Record<string, keyof ParsedCsvRow | "__skip__"> = {
  title: "title",
  name: "title",
  task: "title",
  "task title": "title",
  description: "description",
  desc: "description",
  details: "description",
  department: "department_raw",
  dept: "department_raw",
  team: "department_raw",
  priority: "priority",
  pri: "priority",
  importance: "priority",
  task_type: "task_type_raw",
  "task type": "task_type_raw",
  type: "task_type_raw",
  category: "task_type_raw",
  labels: "labels_raw",
  tags: "labels_raw",
  label: "labels_raw",
  tag: "labels_raw",
  assignee: "assignee_raw",
  assigned_to: "assignee_raw",
  owner: "assignee_raw",
  agent: "assignee_raw",
  due_date: "due_date_raw",
  "due date": "due_date_raw",
  deadline: "due_date_raw",
  due: "due_date_raw",
  project: "project_raw",
  "project name": "project_raw",
  project_id: "project_raw",
  status: "status_raw",
  state: "status_raw",
  estimated_hours: "estimated_hours",
  "estimated hours": "estimated_hours",
  hours: "estimated_hours",
  story_points: "story_points",
  "story points": "story_points",
  points: "story_points",
  sp: "story_points",
  parent_task: "parent_task_raw",
  "parent task": "parent_task_raw",
  parent: "parent_task_raw",
  parent_id: "parent_task_raw",
};

/**
 * Splits a single CSV line into fields, handling quoted strings.
 * Supports: "field", field, "field with, comma", "field with ""escaped"" quote"
 */
function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;
  let i = 0;

  while (i < line.length) {
    const ch = line[i];

    if (inQuotes) {
      if (ch === '"') {
        // Check for escaped quote ""
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      current += ch;
      i++;
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
      i++;
      continue;
    }

    if (ch === ",") {
      fields.push(current.trim());
      current = "";
      i++;
      continue;
    }

    current += ch;
    i++;
  }

  fields.push(current.trim());
  return fields;
}

/**
 * Parses raw CSV content into structured rows.
 * First non-empty line is treated as the header row.
 */
export function parseCsvImport(content: string): CsvParseResult {
  const result: CsvParseResult = { rows: [], errors: [], header_warnings: [] };

  const lines = content
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((l) => l.trimEnd());

  // Find first non-empty line as header
  let headerLineIndex = lines.findIndex((l) => l.trim().length > 0);
  if (headerLineIndex === -1) {
    result.errors.push({ row: 0, message: "CSV is empty or contains only blank lines" });
    return result;
  }

  const headerFields = splitCsvLine(lines[headerLineIndex]).map((h) => h.toLowerCase().trim());

  if (!headerFields.some((h) => h === "title" || h === "name" || h === "task" || h === "task title")) {
    result.errors.push({
      row: headerLineIndex + 1,
      message: `Missing required "title" column. Found headers: ${headerFields.join(", ")}`,
    });
    return result;
  }

  // Map column index → canonical field
  const colMap: Array<keyof ParsedCsvRow | "__skip__"> = headerFields.map((h) => HEADER_MAP[h] ?? "__skip__");

  // Warn about unrecognised headers
  for (let ci = 0; ci < headerFields.length; ci++) {
    if (colMap[ci] === "__skip__") {
      result.header_warnings.push(`Unknown column "${headerFields[ci]}" (column ${ci + 1}) will be ignored`);
    }
  }

  let dataRowNumber = 0;
  for (let li = headerLineIndex + 1; li < lines.length; li++) {
    const rawLine = lines[li];
    if (!rawLine.trim()) continue; // skip blank lines

    dataRowNumber++;
    const fields = splitCsvLine(rawLine);
    const rowNum = dataRowNumber;

    const get = (key: keyof ParsedCsvRow): string => {
      const idx = colMap.indexOf(key as keyof ParsedCsvRow | "__skip__");
      if (idx === -1) return "";
      return (fields[idx] ?? "").trim();
    };

    const title = get("title");
    if (!title) {
      result.errors.push({ row: rowNum, message: "Row skipped: title is empty" });
      continue;
    }

    const priorityRaw = get("priority");
    let priority: number | null = null;
    if (priorityRaw) {
      const parsed = parseInt(priorityRaw, 10);
      if (!Number.isNaN(parsed)) {
        priority = Math.max(1, Math.min(5, parsed));
      } else {
        // Map text values
        const pmap: Record<string, number> = {
          low: 1, normal: 2, medium: 3, high: 4, critical: 5, urgent: 5,
        };
        priority = pmap[priorityRaw.toLowerCase()] ?? null;
      }
    }

    const estRaw = get("estimated_hours");
    let estimatedHours: number | null = null;
    if (estRaw) {
      const v = parseFloat(estRaw);
      estimatedHours = Number.isFinite(v) ? Math.max(0, v) : null;
    }

    const spRaw = get("story_points");
    let storyPoints: number | null = null;
    if (spRaw) {
      const v = parseInt(spRaw, 10);
      storyPoints = Number.isNaN(v) ? null : Math.max(0, v);
    }

    const row: ParsedCsvRow = {
      row: rowNum,
      title,
      description: get("description") || null,
      department_raw: get("department_raw") || null,
      priority,
      task_type_raw: get("task_type_raw") || null,
      labels_raw: get("labels_raw") || null,
      assignee_raw: get("assignee_raw") || null,
      due_date_raw: get("due_date_raw") || null,
      project_raw: get("project_raw") || null,
      status_raw: get("status_raw") || null,
      estimated_hours: estimatedHours,
      story_points: storyPoints,
      parent_task_raw: get("parent_task_raw") || null,
    };

    result.rows.push(row);
  }

  if (result.rows.length === 0 && result.errors.length === 0) {
    result.errors.push({ row: 0, message: "No data rows found after header" });
  }

  return result;
}

/**
 * Parses a due_date string into a Unix timestamp (ms), or null if unparseable.
 */
export function parseDueDate(raw: string | null): number | null {
  if (!raw) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return d.getTime();
}

/**
 * Normalises a task_type_raw string to one of the valid TaskType values.
 */
export function normaliseTaskType(
  raw: string | null,
): "general" | "development" | "design" | "analysis" | "presentation" | "documentation" {
  if (!raw) return "general";
  const lower = raw.toLowerCase();
  const map: Record<string, "general" | "development" | "design" | "analysis" | "presentation" | "documentation"> = {
    dev: "development",
    develop: "development",
    development: "development",
    eng: "development",
    engineering: "development",
    code: "development",
    coding: "development",
    design: "design",
    ui: "design",
    ux: "design",
    qa: "analysis",
    test: "analysis",
    testing: "analysis",
    analysis: "analysis",
    analytics: "analysis",
    research: "analysis",
    presentation: "presentation",
    present: "presentation",
    slide: "presentation",
    slides: "presentation",
    docs: "documentation",
    doc: "documentation",
    documentation: "documentation",
    write: "documentation",
    writing: "documentation",
  };
  return map[lower] ?? "general";
}
