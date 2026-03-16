#!/usr/bin/env node

/**
 * Claw-Empire Agent Tool: Project Context Ledger
 * 
 * Provides AI agents with access to Tier 2 (Warm Memory) data:
 * - Project Summaries (Latest snapshot of project state)
 * - Entity Ledger (List of components, API endpoints, schemas, etc.)
 */

import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const args = process.argv.slice(2);
const command = args[0];

function printUsage() {
  console.log("Usage:");
  console.log("  node context-tool.mjs get-summary --project-id <id> [--db-path <path>]");
  console.log("  node context-tool.mjs get-ledger --project-id <id> [--type <type>] [--db-path <path>]");
  process.exit(1);
}

if (!command || !["get-summary", "get-ledger"].includes(command)) {
  printUsage();
}

const argMap = {};
for (let i = 1; i < args.length; i += 2) {
  const key = args[i].replace(/^--/, "");
  const value = args[i + 1];
  argMap[key] = value;
}

const projectId = argMap["project-id"];
const dbPath = argMap["db-path"] || path.join(process.cwd(), "claw-empire.sqlite");
const typeFilter = argMap["type"];

if (!projectId) {
  console.error("Error: --project-id is required");
  printUsage();
}

let db;
try {
  db = new DatabaseSync(dbPath);
} catch (err) {
  console.error(`Error: Failed to open database at ${dbPath}: ${err.message}`);
  process.exit(1);
}

if (command === "get-summary") {
  const row = db.prepare(
    `SELECT summary, token_count, created_at FROM project_summaries 
     WHERE project_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1`
  ).get(projectId);

  if (!row) {
    console.log(`No summary found for project ${projectId}`);
  } else {
    console.log(`[Project Summary for ${projectId}]`);
    console.log(`Date: ${new Date(row.created_at).toISOString()}`);
    console.log(`token_count: ${row.token_count || "unknown"}`);
    console.log(`\n${row.summary}`);
  }
} else if (command === "get-ledger") {
  let query = `SELECT entity_type, entity_name, description, updated_at FROM entity_ledger WHERE project_id = ?`;
  const params = [projectId];

  if (typeFilter) {
    query += ` AND entity_type = ?`;
    params.push(typeFilter);
  }

  query += ` ORDER BY entity_type ASC, entity_name ASC`;

  const rows = db.prepare(query).all(...params);

  if (rows.length === 0) {
    console.log(`No ledger entries found for project ${projectId}${typeFilter ? ` with type ${typeFilter}` : ""}`);
  } else {
    console.log(`[Entity Ledger for ${projectId}${typeFilter ? ` (Type: ${typeFilter})` : ""}]`);
    rows.forEach(row => {
      console.log(`- [${row.entity_type}] ${row.entity_name}: ${row.description}`);
    });
  }
}
