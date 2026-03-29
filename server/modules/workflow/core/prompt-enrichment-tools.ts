import type { RuntimeContext } from "../../../types/runtime-context.ts";
import { createMemoryService } from "../../services/memory.ts";
import fs from "node:fs";
import path from "node:path";

type PromptEnrichmentDeps = {
  db: RuntimeContext["db"];
  getRecentConversationContext: (agentId: string, limit?: number, messengerChannel?: string | null, messengerTargetId?: string | null) => string;
  persistenceService: any;
};

export function createPromptEnrichmentService(deps: PromptEnrichmentDeps) {
  const { db, getRecentConversationContext, persistenceService } = deps;
  const memoryService = createMemoryService(db);

  function safeTruncate(text: string, maxLen: number): string {
    if (text.length <= maxLen) return text;
    
    // Attempt to avoid mid-word truncation
    let cutIdx = text.lastIndexOf(" ", maxLen);
    if (cutIdx < maxLen * 0.5) cutIdx = maxLen;
    
    let sliced = text.slice(0, cutIdx);
    
    // Attempt to close hanging markdown code blocks
    const backtickCount = (sliced.match(/```/g) || []).length;
    if (backtickCount % 2 !== 0) {
      sliced += "\n```";
    }
    
    // Attempt to close hanging JSON blocks (very naive heuristic)
    const openBraces = (sliced.match(/\{/g) || []).length;
    const closeBraces = (sliced.match(/\}/g) || []).length;
    if (openBraces > closeBraces) {
       // We won't try to synthesize valid JSON, but we'll add a note
       sliced += '\n...[JSON truncated]';
    } else {
       sliced += '...[truncated]';
    }
    
    return sliced;
  }

  function getEnrichedContext(params: {
    agentId: string;
    projectId?: string;
    query?: string;
    memoryLimit?: number;
    convLimit?: number;
    messengerChannel?: string | null;
    messengerTargetId?: string | null;
  }): string {
    const {
      agentId,
      projectId,
      query = "",
      memoryLimit = 10,
      convLimit = 20,
      messengerChannel,
      messengerTargetId,
    } = params;

    // 0. Org global knowledge (knowledge/*.md files from org_root)
    let orgKnowledgeBlock = ''
    try {
      const orgRoot = (db.prepare("SELECT value FROM settings WHERE key = 'org_root'").get() as { value: string } | undefined)?.value
      const globalPrompt = (db.prepare("SELECT value FROM settings WHERE key = 'org_global_prompt'").get() as { value: string } | undefined)?.value

      const parts: string[] = []

      if (globalPrompt) {
        parts.push(globalPrompt)
      }

      if (orgRoot) {
        const knowledgeDir = path.join(orgRoot, 'knowledge')
        if (fs.existsSync(knowledgeDir)) {
          const mdFiles = fs.readdirSync(knowledgeDir)
            .filter(f => f.endsWith('.md'))
            .sort()
          for (const f of mdFiles) {
            const content = fs.readFileSync(path.join(knowledgeDir, f), 'utf-8').trim()
            if (content) parts.push(content)
          }
        }
      }

      if (parts.length > 0) {
        orgKnowledgeBlock = '[Org Knowledge]\n' + parts.join('\n\n---\n\n')
      }
    } catch {
      // Non-fatal — org knowledge is a best-effort enrichment
    }

    // 1. Fetch relevant memories (Keyword-based ranking)
    const memories = memoryService.findRelevantMemories(agentId, query, memoryLimit) as any[];
    let memoryBlock = "";
    if (memories.length > 0) {
      memoryBlock = "[Core Memories]\n" + memories
        .map(m => {
          const content = safeTruncate(m.content, 800);
          return `- [${m.memory_type}] ${content}`;
        })
        .join("\n");
    }

    // 2. Fetch Learning Patterns
    const patterns = db.prepare(`
      SELECT description, pattern_type 
      FROM agent_learning_patterns 
      WHERE agent_id = ? 
      ORDER BY frequency DESC, last_observed_at DESC 
      LIMIT 5
    `).all(agentId) as Array<{ description: string, pattern_type: string }>;
    
    let patternsBlock = "";
    if (patterns && patterns.length > 0) {
      patternsBlock = "[Learned Best Practices]\n" + patterns
        .map(p => `- [${p.pattern_type}] ${p.description}`)
        .join("\n");
    }

    // 3. Fetch Assigned Skills
    let skillBlock = "";
    try {
      const skills = db.prepare("SELECT skill_repo FROM agent_skills WHERE agent_id = ?").all(agentId) as Array<{ skill_repo: string }>;
      if (skills && skills.length > 0) {
        const skillContents = skills
          .map((skill) => skill.skill_repo)
          .filter((skillRepo) => skillRepo.startsWith("local/"))
          .map((skillRepo) => path.join(process.cwd(), skillRepo.replace(/^local\//, "")))
          .filter((absoluteSkillPath) => fs.existsSync(absoluteSkillPath))
          .map((absoluteSkillPath) => fs.readFileSync(absoluteSkillPath, "utf-8").trim())
          .filter(Boolean);

        if (skillContents.length > 0) {
          skillBlock =
            "[Assigned Skill Directives]\nYou must strictly adhere to ALL of the following assigned skill templates and execute your task according to their guidelines:\n\n" +
            skillContents.join("\n\n---\n\n") +
            "\n";
        }
      }
    } catch (err) {
      console.warn("Failed to inject agent skills:", err);
    }

    // 4. Fetch Tier 2: Project Ledger (Summary & Entities)
    let ledgerBlock = "";
    if (projectId) {
      const latestSummary = persistenceService.getLatestProjectSummary(projectId);
      const entities = persistenceService.getEntityLedger(projectId);
      
      const parts: string[] = [];
      if (latestSummary) {
        parts.push(`[Tier 2: Project Ledger - Latest Summary]\n${latestSummary.summary}`);
      }
      if (entities && entities.length > 0) {
        const ledgerItems = entities.map((e: any) => `- [${e.entity_type}] ${e.entity_name}: ${e.description}`).join("\n");
        parts.push(`[Tier 2: Project Ledger - Entity Ledger]\n${ledgerItems}`);
      }
      
      // Inject Tool Guidelines
      parts.push(`[Tool: Project Ledger]
You can query the project ledger and latest summaries using:
node server/scripts/context-tool.mjs get-summary --project-id ${projectId}
node server/scripts/context-tool.mjs get-ledger --project-id ${projectId} [--type component|api_endpoint|db_schema|tech_decision]
Use these tools when you need more specific details not present in the proactive context above.`);

      if (parts.length > 0) {
        ledgerBlock = parts.join("\n\n");
      }
    }

    // 5. Fetch recent conversation context
    const convCtx = getRecentConversationContext(agentId, convLimit, messengerChannel, messengerTargetId);

    // 6. Combine Context Blocks
    return [orgKnowledgeBlock, skillBlock, patternsBlock, memoryBlock, ledgerBlock, convCtx].filter(Boolean).join("\n\n");
  }

  return {
    getEnrichedContext,
    safeTruncate, // exported for testing if needed
  };
}
