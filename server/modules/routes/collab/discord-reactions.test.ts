import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { createDirectReplyRuntime } from "./direct-chat-runtime-reply.ts";
import { sendMessengerReaction } from "../../../gateway/client.ts";

vi.mock("../../../gateway/client.ts", () => ({
  sendMessengerMessage: vi.fn().mockResolvedValue({ messageId: "sent-1" }),
  sendMessengerSessionMessage: vi.fn().mockResolvedValue({ messageId: "sent-1" }),
  sendMessengerSessionTyping: vi.fn().mockResolvedValue(undefined),
  sendMessengerTyping: vi.fn().mockResolvedValue(undefined),
  sendMessengerReaction: vi.fn().mockResolvedValue(undefined),
  sendMessengerSessionReaction: vi.fn().mockResolvedValue(undefined),
}));

describe("Discord Reaction Lifecycle", () => {
  let deps: any;

  beforeEach(() => {
    vi.useFakeTimers();
    deps = {
      db: {
        prepare: vi.fn().mockReturnValue({ get: vi.fn(), all: vi.fn() }),
      },
      logsDir: "/tmp",
      nowMs: () => Date.now(),
      broadcast: vi.fn(),
      sendAgentMessage: vi.fn(),
      sendMessengerReaction: sendMessengerReaction,
      sendMessengerSessionReaction: vi.fn().mockResolvedValue(undefined),
      detectProjectPath: vi.fn().mockReturnValue(null),
      resolveProjectPath: vi.fn().mockReturnValue("/tmp"),
      buildDirectReplyPrompt: vi.fn().mockReturnValue({ prompt: "mock", lang: "en" }),
      runAgentOneShot: vi.fn().mockResolvedValue({ text: "response" }),
      chooseSafeReply: vi.fn().mockReturnValue("safe response"),
    };
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("should add 👀, 📖 and ✅ reactions during successful reply generation", async () => {
    const runtime = createDirectReplyRuntime(deps);
    const options = {
      messengerChannel: "discord",
      messengerTargetId: "channel-1",
      messengerMessageId: "msg-1",
    };

    runtime.runDirectReplyExecution({ id: "agent-1", name: "Agent" } as any, "hello", "chat", options as any);

    // Fast-forward to trigger the setTimeout
    vi.advanceTimersByTime(5000);

    // Should have added 👀 immediately
    expect(sendMessengerReaction).toHaveBeenCalledWith(
      expect.objectContaining({
        emoji: "👀",
        messageId: "msg-1",
      }),
    );

    // Should have added 📖 after prompt build
    expect(sendMessengerReaction).toHaveBeenCalledWith(
      expect.objectContaining({
        emoji: "📖",
        messageId: "msg-1",
      }),
    );

    // Wait for the async block to finish
    await vi.runOnlyPendingTimersAsync();

    // Should have added ✅ at the end
    expect(sendMessengerReaction).toHaveBeenCalledWith(
      expect.objectContaining({
        emoji: "✅",
        messageId: "msg-1",
      }),
    );
  });

  it("should add ❌ reaction on failure", async () => {
    const runtime = createDirectReplyRuntime(deps);
    const options = {
      messengerChannel: "discord",
      messengerTargetId: "channel-1",
      messengerMessageId: "msg-1",
    };

    // Make it fail
    deps.runAgentOneShot.mockRejectedValue(new Error("failure"));

    runtime.runDirectReplyExecution({ id: "agent-1", name: "Agent" } as any, "hello", "chat", options as any);

    vi.advanceTimersByTime(5000);
    await vi.runOnlyPendingTimersAsync();

    // Should have added ❌
    expect(sendMessengerReaction).toHaveBeenCalledWith(
      expect.objectContaining({
        emoji: "❌",
        messageId: "msg-1",
      }),
    );
  });
});
