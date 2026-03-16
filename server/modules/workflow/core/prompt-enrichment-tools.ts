import type { RuntimeContext } from "../../../types/runtime-context.ts";
import { createMemoryService } from "../../services/memory.ts";
import fs from "node:fs";
import path from "node:path";

type PromptEnrichmentDeps = {
  db: RuntimeContext["db"];
  getRecentConversationContext: (agentId: string, limit?: number) => string;
};

export function createPromptEnrichmentService(deps: PromptEnrichmentDeps) {
  const { db, getRecentConversationContext } = deps;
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
    query?: string;
    memoryLimit?: number;
    convLimit?: number;
  }): string {
    const { agentId, query = "", memoryLimit = 10, convLimit = 20 } = params;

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

    // 4. Fetch recent conversation context
    const convCtx = getRecentConversationContext(agentId, convLimit);

    // 5. Combine Context Blocks
    return [skillBlock, patternsBlock, memoryBlock, convCtx].filter(Boolean).join("\n\n");
  }

  return {
    getEnrichedContext,
    safeTruncate, // exported for testing if needed
  };
}
