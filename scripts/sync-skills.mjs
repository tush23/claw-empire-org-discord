#!/usr/bin/env node

/**
 * Sync Skills to Database
 *
 * Scans the `.agents/skills` directory.
 * Maps top level folders to Departments.
 * Maps `SKILL.md` files within those folders to Agents.
 * 
 * Usage:
 *   node scripts/sync-skills.mjs
 *   node scripts/sync-skills.mjs --wipe-data
 */
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.DB_PATH || path.resolve(__dirname, "..", "claw-empire.sqlite");
const skillsDir = path.resolve(__dirname, "..", ".agents", "skills");

const args = new Set(process.argv.slice(2));
const wipeData = args.has("--wipe-data");

if (!fs.existsSync(dbPath)) {
    console.error(`[Sync-Skills] ERROR: Database not found at: ${dbPath}`);
    process.exit(1);
}

const db = new DatabaseSync(dbPath);

console.log(`[Sync-Skills] Connected to Database: ${dbPath}`);
console.log(`[Sync-Skills] Target Skills Directory: ${skillsDir}`);

db.exec("BEGIN TRANSACTION;");

try {
    if (wipeData) {
        console.log("[Sync-Skills] ===============================================");
        console.log("[Sync-Skills] WARNING: --wipe-data FLAG DETECTED");
        console.log("[Sync-Skills] Purging tasks, messages, agents, and departments...");
        db.exec(`
      DELETE FROM task_logs;
      DELETE FROM subtasks;
      DELETE FROM messages;
      DELETE FROM tasks;
      DELETE FROM agents;
      DELETE FROM departments;
    `);
        console.log("[Sync-Skills] Database wiped cleanly.");
        console.log("[Sync-Skills] ===============================================");
    }

    if (!fs.existsSync(skillsDir)) {
        console.log(`[Sync-Skills] No skills directory found. Expected: ${skillsDir}`);
        db.exec("COMMIT;");
        process.exit(0);
    }

    const entries = fs.readdirSync(skillsDir, { withFileTypes: true });
    let newDepartments = 0;
    let newAgents = 0;
    let updatedAgents = 0;
    let sortOrderCounter = 1;

    for (const entry of entries) {
        if (entry.isDirectory()) {
            const deptName = entry.name;
            // Convert 'paid-ads' to 'paid_ads'
            const deptId = deptName.toLowerCase().replace(/[^a-z0-9_]/g, "_");
            const deptPath = path.join(skillsDir, deptName);

            // Convert 'paid-ads' to 'Paid Ads'
            const humanDeptName = deptName.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase());

            // Create or update Department
            const existingDept = db.prepare("SELECT id FROM departments WHERE id = ?").get(deptId);

            if (!existingDept) {
                db.prepare(
                    "INSERT INTO departments (id, name, name_ko, name_ja, name_zh, icon, color, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
                ).run(
                    deptId,
                    humanDeptName,
                    humanDeptName,
                    humanDeptName,
                    humanDeptName,
                    "🏢", // Default Fallback Icon
                    "#3b82f6", // Default Blue Color
                    sortOrderCounter++,
                    Date.now()
                );
                console.log(`[Sync-Skills] + Configured Department: ${humanDeptName} (${deptId})`);
                newDepartments++;
            } else {
                console.log(`[Sync-Skills] = Department exists: ${humanDeptName} (${deptId})`);
            }

            // Check for SKILL.md inside the department folder recursively
            const findSkills = (dir) => {
                let results = [];
                const items = fs.readdirSync(dir, { withFileTypes: true });
                for (const item of items) {
                    const res = path.resolve(dir, item.name);
                    if (item.isDirectory()) {
                        results = results.concat(findSkills(res));
                    } else if (item.name === 'SKILL.md') {
                        results.push(res);
                    }
                }
                return results;
            };

            const skillFiles = findSkills(deptPath);

            if (skillFiles.length > 0) {
                for (const skillFile of skillFiles) {
                    const content = fs.readFileSync(skillFile, "utf-8");

                    let nameMatch = content.match(/^name:\s*(.+)$/m);
                    // Fallback parsing for folder name
                    const parentDirName = path.basename(path.dirname(skillFile));
                    let defaultAgentName = parentDirName.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase());
                    let agentName = nameMatch ? nameMatch[1].trim() : defaultAgentName;

                    let description = "";
                    const blockMatch = content.match(/^description:\s*>\s*\n((?:\s+.+\n)+)/m);
                    if (blockMatch) {
                        description = blockMatch[1].replace(/\n/g, " ").replace(/\s+/g, " ").trim();
                    } else {
                        const inlineDescMatch = content.match(/^description:\s*(.+)$/m);
                        if (inlineDescMatch) description = inlineDescMatch[1].trim();
                    }

                    // Use the folder name as the agent ID, or fallback
                    const agentIdRaw = parentDirName.toLowerCase().replace(/[^a-z0-9_]/g, "_");
                    const agentId = `${deptId}_${agentIdRaw}_agent`;

                    // Check if role is specified in frontmatter
                    let roleMatch = content.match(/^role:\s*(.+)$/m);
                    let role = roleMatch ? roleMatch[1].trim() : "senior";
                    if (deptId === 'ceo') role = 'team_leader';

                    const existingAgent = db.prepare("SELECT id FROM agents WHERE id = ?").get(agentId);
                    if (!existingAgent) {
                        db.prepare(
                            `INSERT INTO agents 
               (id, name, name_ko, name_ja, name_zh, department_id, role, cli_provider, avatar_emoji, created_at, personality, status)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
                        ).run(
                            agentId,
                            agentName,
                            agentName,
                            agentName,
                            agentName,
                            deptId,
                            role,
                            "claude",
                            "🤖",
                            Date.now(),
                            description,
                            "idle"
                        );
                        console.log(`[Sync-Skills]   + Created Agent: ${agentName} (${agentId})`);
                        newAgents++;
                    } else {
                        db.prepare(
                            "UPDATE agents SET name = ?, name_ko = ?, name_ja = ?, name_zh = ?, department_id = ?, personality = ?, role = ? WHERE id = ?"
                        ).run(agentName, agentName, agentName, agentName, deptId, description, role, agentId);
                        console.log(`[Sync-Skills]   ~ Updated Agent: ${agentName} (${agentId})`);
                        updatedAgents++;
                    }
                }
            } else {
                console.log(`[Sync-Skills]   ! No SKILL.md found anywhere in ${deptName}, skipping agent creation.`);
            }
        }
    }

    db.exec("COMMIT;");
    console.log(`[Sync-Skills] Operation complete! Departments Inserted: ${newDepartments}. Agents Inserted: ${newAgents}. Agents Updated: ${updatedAgents}.`);
} catch (e) {
    db.exec("ROLLBACK;");
    console.error("[Sync-Skills] Fatal Error during sync, transaction safely rolled back.", e);
    process.exit(1);
} finally {
    db.close();
}
