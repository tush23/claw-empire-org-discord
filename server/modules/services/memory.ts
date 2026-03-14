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

    function extractTaskOutcomeMemory(taskId: string, agentId: string, summary: string) {
        return saveAgentMemory({
            agent_id: agentId,
            memory_type: 'task_outcome',
            content: summary,
            context_json: { task_id: taskId },
        });
    }

    return { saveAgentMemory, getAgentMemories, extractTaskOutcomeMemory };
}
