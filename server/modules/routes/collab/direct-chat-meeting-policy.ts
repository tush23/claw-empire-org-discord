import type { DelegationOptions } from "./project-resolution.ts";

export type DirectChatMeetingPolicy = Pick<DelegationOptions, "skipPlannedMeeting" | "skipPlanSubtasks">;

/**
 * Direct chat requests are live and should not open the planned approval meeting flow.
 * Planned meetings are intended for async structured planning, not real-time chat.
 */
export function evaluateDirectChatMeetingPolicy(): DirectChatMeetingPolicy {
  return {
    skipPlannedMeeting: true,
    skipPlanSubtasks: false,
  };
}
