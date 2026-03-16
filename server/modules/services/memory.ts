import { randomUUID } from "node:crypto";

export interface AgentMemoryPayload {
    agent_id: string;
    memory_type: 'task_outcome' | 'meeting_insight' | 'skill_learning' | 'user_feedback' | 'error_pattern';
    content: string;
    context_json?: any;
    relevance_score?: number;
}

export function createMemoryService(db: any) {
    function saveAgentMemory({
        agent_id,
        memory_type,
        content,
        context_json = null,
        relevance_score = 1.0,
    }: AgentMemoryPayload) {
        const id = randomUUID();
        db.prepare(
            `INSERT INTO agent_memories (id, agent_id, memory_type, content, context_json, relevance_score)
         VALUES (?, ?, ?, ?, ?, ?)`
        ).run(id, agent_id, memory_type, content, context_json ? JSON.stringify(context_json) : null, relevance_score);
        return id;
    }

    function getAgentMemories(agent_id: string, limit: number = 10) {
        return db.prepare(
            `SELECT * FROM agent_memories 
         WHERE agent_id = ? 
         ORDER BY relevance_score DESC, created_at DESC 
         LIMIT ?`
        ).all(agent_id, limit);
    }

    function findRelevantMemories(agent_id: string, query: string, limit: number = 10) {
        const keywords = query.toLowerCase()
            .replace(/[^\w\sㄱ-ㅎ가-힣]/g, ' ')
            .split(/\s+/)
            .filter(k => k.length > 1);

        if (keywords.length === 0) {
            return getAgentMemories(agent_id, limit);
        }

        // Basic term-frequency heuristic using LIKE
        // We'll fetch a larger set and rank them in JS for better control
        const candidates = db.prepare(
            `SELECT * FROM agent_memories 
             WHERE agent_id = ? 
             ORDER BY created_at DESC 
             LIMIT 100`
        ).all(agent_id) as any[];

        const ranked = candidates.map(m => {
            let score = m.relevance_score || 1.0;
            const content = m.content.toLowerCase();
            for (const kw of keywords) {
                if (content.includes(kw)) score += 1.0;
            }
            return { ...m, match_score: score };
        });

        return ranked.sort((a, b) => b.match_score - a.match_score).slice(0, limit);
    }

    function extractTaskOutcomeMemory(taskId: string, agentId: string, summary: string) {
        return saveAgentMemory({
            agent_id: agentId,
            memory_type: 'task_outcome',
            content: summary,
            context_json: { task_id: taskId },
        });
    }

    return { saveAgentMemory, getAgentMemories, findRelevantMemories, extractTaskOutcomeMemory };
}
