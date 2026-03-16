import { describe, expect, it } from "vitest";
import { formatDiscordRelayContent } from "./direct-chat-runtime-reply.ts";

describe("formatDiscordRelayContent", () => {
  it("keeps casual chat compact", () => {
    const content = formatDiscordRelayContent("Hey CEO, I'm on it.", { messageType: "chat" });
    expect(content).toBe("Hey CEO, I'm on it.");
  });

  it("converts progress replies into structured uppercase labels", () => {
    const content = formatDiscordRelayContent(
      "Got it. Here's the current project progress summary.\n\n- Project: Testing Project\n- Total: 14 / Completion: 14%\n- Status: Inbox 3, Review 3\n\nRecent updates:\n1. [Review] QA follow-up",
      { formatHint: "structured_progress" },
    );

    expect(content).toContain("PROJECT: Testing Project");
    expect(content).toContain("TOTAL: 14");
    expect(content).toContain("COMPLETION: 14%");
    expect(content).toContain("STATUS: Inbox 3, Review 3");
    expect(content).toContain("RECENT UPDATES:");
  });

  it("converts task acknowledgements into structured task status", () => {
    const content = formatDiscordRelayContent(
      "Understood. I will register this as a task and start right away.",
      { messageType: "task_assign" },
    );

    expect(content).toContain("STATUS: Task Acknowledged");
    expect(content).toContain("NEXT STEP:");
  });

  it("converts report replies into structured report envelopes", () => {
    const content = formatDiscordRelayContent(
      "CEO, 'Main report' work was completed without review meeting.\nThe consolidated archive has been generated.",
      { messageType: "report" },
    );

    expect(content).toContain("STATUS: Report Update");
    expect(content).toContain("TASK: Main report");
    expect(content).toContain("NEXT STEP:");
  });

  it("strips auto-reply persona blocks before relay", () => {
    const content = formatDiscordRelayContent(
      "[Auto Reply - In Character]\nYou are ceo-agent.\nScenario: test\nOutput rules...\nThe real line.",
      { messageType: "chat" },
    );
    expect(content).toBe("The real line.");
  });
});
