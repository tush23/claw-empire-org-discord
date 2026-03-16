import { describe, expect, it } from "vitest";

import { evaluateDirectChatMeetingPolicy } from "./direct-chat-meeting-policy.ts";

describe("direct-chat meeting policy", () => {
  it("skips planned meetings for direct chat", () => {
    expect(evaluateDirectChatMeetingPolicy()).toEqual({
      skipPlannedMeeting: true,
      skipPlanSubtasks: false,
    });
  });

  it("returns a fresh object per call", () => {
    const first = evaluateDirectChatMeetingPolicy();
    const second = evaluateDirectChatMeetingPolicy();
    expect(first).not.toBe(second);
  });
});
