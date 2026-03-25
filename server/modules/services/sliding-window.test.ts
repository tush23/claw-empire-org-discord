import { describe, it, expect } from "vitest";
import { createSlidingWindowService } from "./sliding-window.js";
import type { StoredMessage } from "../../types/runtime-context.js";

describe("SlidingWindowService", () => {
  const mockDocs = {
    product: "# Product Docs",
    techStack: "# Tech Stack",
    workflow: "# Workflow"
  };

  const createMsg = (id: string, content: string): StoredMessage => ({
    id,
    sender_type: "agent",
    sender_id: "agent_1",
    receiver_type: "all",
    receiver_id: null,
    content,
    message_type: "chat",
    task_id: null,
    idempotency_key: null,
    created_at: Date.now()
  });

  it("should anchor rules from project docs", () => {
    const service = createSlidingWindowService();
    const result = service.processMessages([], { maxMessages: 10, projectDocs: mockDocs });
    
    expect(result.systemPrompt).toContain("# Product Docs");
    expect(result.systemPrompt).toContain("# Tech Stack");
    expect(result.systemPrompt).toContain("# Workflow");
  });

  it("should manage the last N messages (sliding window)", () => {
    const service = createSlidingWindowService();
    const messages = Array.from({ length: 20 }, (_, i) => createMsg(String(i), `Message ${i}`));
    
    const result = service.processMessages(messages, { maxMessages: 5, projectDocs: mockDocs });
    
    expect(result.messages.length).toBe(5);
    expect(result.messages[0].content).toBe("Message 15");
    expect(result.messages[4].content).toBe("Message 19");
  });

  it("should prune filler messages", () => {
    const service = createSlidingWindowService();
    const messages = [
      createMsg("1", "Here is the technical spec..."),
      createMsg("2", "thanks"),
      createMsg("3", "okay"),
      createMsg("4", "I will do that now."),
      createMsg("5", "got it"),
      createMsg("6", "Important code snippet: console.log('test')")
    ];

    const result = service.processMessages(messages, { maxMessages: 10, projectDocs: mockDocs });
    
    // Pruning logic should remove 2, 3, 5. "I will do that now." might be kept or removed based on logic, but let's test specific one-word fillers.
    const contents = result.messages.map(m => m.content.toLowerCase());
    
    expect(contents).toContain("here is the technical spec...");
    expect(contents).toContain("important code snippet: console.log('test')");
    expect(contents).not.toContain("thanks");
    expect(contents).not.toContain("okay");
    expect(contents).not.toContain("got it");
  });
});
