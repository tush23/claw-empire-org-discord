import type { StoredMessage } from "../../types/runtime-context.js";

export interface ProjectDocs {
  product: string;
  techStack: string;
  workflow: string;
}

export interface SlidingWindowOptions {
  maxMessages: number;
  projectDocs: ProjectDocs;
}

export interface SlidingWindowResult {
  systemPrompt: string;
  messages: StoredMessage[];
}

export function createSlidingWindowService() {
  function processMessages(messages: StoredMessage[], options: SlidingWindowOptions): SlidingWindowResult {
    // 1. Build System Prompt (Anchoring rules)
    const systemPrompt = `
You are an AI assistant for Claw-Empire.
Please adhere to the following project guidelines:

### Product Definition
${options.projectDocs.product}

### Tech Stack
${options.projectDocs.techStack}

### Workflow
${options.projectDocs.workflow}
`.trim();

    // 2. Prune Filler Messages
    const fillerPhrases = new Set([
      "thanks", "thanks!", "thank you", "thank you!", 
      "okay", "okay.", "ok", "ok.", 
      "got it", "got it.", "understood", "understood."
    ]);
    
    const prunedMessages = messages.filter(msg => {
      // Don't prune non-chat messages or system/tool messages if they exist
      if (msg.message_type !== "chat") return true;

      const text = msg.content.trim().toLowerCase();
      // Only prune very short messages that match filler phrases
      if (text.length < 20 && fillerPhrases.has(text)) {
        return false;
      }
      return true;
    });

    // 3. Sliding Window
    const recentMessages = prunedMessages.slice(-options.maxMessages);

    return {
      systemPrompt,
      messages: recentMessages
    };
  }

  return { processMessages };
}
