import type { DiscordStepEvent, EVENT_COLORS, AgentInfo, TaskInfo } from "./discord-event-notifier.ts";

export interface DiscordEmbedMeta {
  sender_name?: string;
  sender_avatar?: string;
  agent_status?: string;
  task_title?: string;
  color?: number;
}

type DiscordEmbedField = { name: string; value: string; inline: boolean };

const SUPPORTED_STRUCTURED_LABELS = [
  "PROJECT",
  "TOTAL",
  "COMPLETION",
  "STATUS",
  "TASK",
  "OBJECTIVE",
  "CONTEXT",
  "CRITERIA",
  "BLOCKERS",
  "RECENT UPDATES",
  "NEXT STEP",
  "OWNER",
  "PRIORITY",
  "DEADLINE",
] as const;

const MULTILINE_STRUCTURED_LABELS = new Set([
  "OBJECTIVE",
  "CONTEXT",
  "CRITERIA",
  "BLOCKERS",
  "RECENT UPDATES",
]);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function parseMessageForEmbed(text: string): {
  description: string;
  thinkingText: string;
  fields: Array<{ name: string; value: string; inline: boolean }>;
  priorityColor: number | null;
} {
  let description = text;
  const fields: Array<{ name: string; value: string; inline: boolean }> = [];
  let priorityColor: number | null = null;

  // 1. Handle thinking/reasoning blocks first
  let thinkingText = "";
  const thinkingMatch = description.match(/\[(?:reasoning|thinking)\]([\s\S]*?)(\n\n|$)/i);
  if (thinkingMatch) {
    thinkingText = thinkingMatch[1].trim();
    description = description.replace(thinkingMatch[0], "").trim();
  }

  // Normalize chained uppercase labels onto separate lines so the structured parser
  // can handle both inline and multiline sections consistently.
  const supportedLabelsPattern = SUPPORTED_STRUCTURED_LABELS.map(escapeRegex).join("|");
  description = description.replace(new RegExp(`\\s+(?=(?:${supportedLabelsPattern}):\\s)`, "g"), "\n");

  // 2. Detect uppercase labels dynamically instead of relying on a fixed key list.
  const labelPattern = new RegExp(`(^|\\n)(\\*?(${supportedLabelsPattern})\\*?):[ \\t]*`, "g");
  const markers: Array<{ start: number; contentStart: number; key: string }> = [];
  let labelMatch: RegExpExecArray | null;
  while ((labelMatch = labelPattern.exec(description)) !== null) {
    const rawKey = (labelMatch[3] ?? "").trim();
    if (!rawKey || !/[A-Z]{2,}/.test(rawKey)) continue;
    markers.push({
      start: labelMatch.index + (labelMatch[1] ?? "").length,
      contentStart: labelMatch.index + labelMatch[0].length,
      key: rawKey
        .toLowerCase()
        .replace(/\b\w/g, (char) => char.toUpperCase()),
    });
  }

  const matches: Array<{ start: number; end: number; key: string; value: string }> = [];
  for (let i = 0; i < markers.length; i += 1) {
    const marker = markers[i];
    const nextMarker = markers[i + 1];
    let segmentEnd = nextMarker?.start ?? description.length;
    if (!nextMarker && !MULTILINE_STRUCTURED_LABELS.has(marker.key.toUpperCase())) {
      const nextLineBreak = description.indexOf("\n", marker.contentStart);
      if (nextLineBreak >= 0) {
        segmentEnd = nextLineBreak;
      }
    }
    const rawValue = description.slice(marker.contentStart, segmentEnd).trim();
    if (!rawValue) continue;
    matches.push({
      start: marker.start,
      end: segmentEnd,
      key: marker.key,
      value: rawValue,
    });
  }

  // 4. Sort matches by start position descending to remove them safely
  matches.sort((a, b) => b.start - a.start);
  for (const m of matches) {
    fields.push({ name: m.key, value: m.value || "—", inline: true });
    if (m.key.toUpperCase() === "PRIORITY") {
      const val = m.value.toUpperCase();
      if (val.includes("P0") || val.includes("URGENT") || val.includes("CRITICAL")) {
        priorityColor = 0xed4245; // Discord Red
      } else if (val.includes("P1") || val.includes("HIGH")) {
        priorityColor = 0xfaa61a; // Discord Orange
      }
    }
    description = description.slice(0, m.start) + description.slice(m.end);
  }

  // 5. Handle options like [1] Text
  const optionRegex = /[\(\[](\d+)[\)\]]\.?\s+([^\n\[\(\)]+)/g;
  const optMatches: Array<{ start: number; end: number; num: string; text: string }> = [];
  let optMatch;
  while ((optMatch = optionRegex.exec(description)) !== null) {
    optMatches.push({
      start: optMatch.index,
      end: optMatch.index + optMatch[0].length,
      num: optMatch[1],
      text: optMatch[2].trim(),
    });
  }
  optMatches.sort((a, b) => b.start - a.start);
  for (const om of optMatches) {
    fields.push({ name: `Option ${om.num}`, value: om.text, inline: true });
    description = description.slice(0, om.start) + description.slice(om.end);
  }

  // 6. Final cleanup and tagging
  description = description.replace(/([A-Z][a-z]+ Agent|Marketing Lead|Content Agent|Growth team|CEO Agent)/g, "**@$1**").trim();

  return { description, thinkingText, fields, priorityColor };
}

export function buildRichEmbed(params: {
  description: string;
  thinkingText?: string;
  fields?: DiscordEmbedField[];
  color?: number;
  meta?: DiscordEmbedMeta;
  footerPrefix?: string;
}): any[] {
  let { description, thinkingText, fields, color = 0x0ea5e9, meta, footerPrefix = "Claw Empire" } = params;
  
  // Clean up and enforce limits on fields
  const safeFields: Array<{ name: string; value: string; inline: boolean }> = [];
  if (fields) {
    for (const f of fields) {
      let fName = f.name.trim();
      if (fName.length > 250) fName = fName.slice(0, 250) + "...";
      if (!fName) fName = "Field";

      let fVal = f.value.trim();
      if (!fVal) fVal = "—";

      // If value is > 1024, we must split it into multiple fields
      if (fVal.length <= 1024) {
        safeFields.push({ name: fName, value: fVal, inline: f.inline });
      } else {
        let partNum = 1;
        let remaining = fVal;
        while (remaining.length > 0) {
          const chunk = remaining.slice(0, 1020);
          remaining = remaining.slice(1020);
          const chunkName = partNum === 1 ? fName : `${fName} (cont.)`;
          safeFields.push({ name: chunkName, value: chunk + (remaining.length > 0 ? "..." : ""), inline: false });
          partNum++;
        }
      }
    }
  }

  // Ensure description is under 4096
  if (description && description.length > 4000) {
    description = description.slice(0, 4000) + "\n\n...[truncated]";
  }

  const embeds: any[] = [];
  let totalChars = 0;

  if (thinkingText) {
    // Limit thinking text to fit well within bounds (max 2000 roughly)
    if (thinkingText.length > 2000) {
      thinkingText = thinkingText.slice(0, 2000) + "\n\n...[thinking truncated]";
    }
    const thinkDesc = `*${thinkingText}*`;
    embeds.push({
      description: thinkDesc,
      color: 0x4f545c, // Muted grey for thinking
      footer: { text: "Thinking Process" },
    });
    totalChars += thinkDesc.length + 16; // 16 for footer
  }

  // We must ensure the main embed doesn't push us over the 6000 global limit
  const maxMainChars = 5900 - totalChars; 
  
  // Calculate current main embed size
  let mainChars = (description || "—").length;
  for (const f of safeFields) {
    mainChars += f.name.length + f.value.length;
  }
  
  // Prefer trimming fields before the main description so task instructions survive.
  if (mainChars > maxMainChars) {
    let overflow = mainChars - maxMainChars;
    while (safeFields.length > 0 && overflow > 0) {
      const lastField = safeFields[safeFields.length - 1];
      const fieldChars = lastField.name.length + lastField.value.length;
      if (fieldChars <= overflow) {
        overflow -= fieldChars;
        safeFields.pop();
        continue;
      }

      const availableChars = Math.max(0, lastField.value.length - overflow - 10);
      lastField.value =
        availableChars > 0 ? `${lastField.value.slice(0, availableChars)}...[trimmed]` : "...[trimmed]";
      overflow = 0;
    }

    if (overflow > 0 && description) {
      if (description.length > overflow + 50) {
        description = description.slice(0, description.length - overflow - 50) + "\n...[truncated due to discord limits]";
      } else {
        description = "...[description truncated entirely]";
      }
    }
  }

  const mainEmbed: any = {
    description: description || (safeFields.length > 0 ? null : "—"),
    fields: safeFields.length > 0 ? safeFields : undefined,
    color,
    timestamp: new Date().toISOString(),
  };

  if (meta?.sender_name) {
    mainEmbed.author = { name: meta.sender_name.slice(0, 256) };
    let footerText = `${footerPrefix} • ${meta.sender_name}`;
    if (meta.agent_status) footerText += ` (${meta.agent_status})`;
    if (meta.task_title) footerText += ` • ${meta.task_title}`;
    // Limit footer text
    if (footerText.length > 2000) footerText = footerText.slice(0, 2000);
    mainEmbed.footer = { text: footerText };
  } else {
    mainEmbed.footer = { text: `${footerPrefix} • AI Agent Response` };
  }

  embeds.push(mainEmbed);
  return embeds;
}

function splitLongText(value: string, maxLength: number): string[] {
  const normalized = value.trim();
  if (!normalized) return [];
  if (normalized.length <= maxLength) return [normalized];

  const chunks: string[] = [];
  let remaining = normalized;
  while (remaining.length > maxLength) {
    let cut = remaining.lastIndexOf("\n", maxLength);
    if (cut < Math.floor(maxLength * 0.5)) {
      cut = remaining.lastIndexOf(" ", maxLength);
    }
    if (cut < Math.floor(maxLength * 0.5)) {
      cut = maxLength;
    }
    chunks.push(remaining.slice(0, cut).trim());
    remaining = remaining.slice(cut).trim();
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}

function normalizeFields(fields?: DiscordEmbedField[]): DiscordEmbedField[] {
  const safeFields: DiscordEmbedField[] = [];
  if (!fields) return safeFields;

  for (const field of fields) {
    let name = field.name.trim();
    if (!name) name = "Field";
    if (name.length > 250) name = `${name.slice(0, 250)}...`;

    let value = field.value.trim();
    if (!value) value = "—";

    const valueChunks = splitLongText(value, 1024);
    if (valueChunks.length === 0) {
      safeFields.push({ name, value: "—", inline: field.inline });
      continue;
    }
    valueChunks.forEach((chunk, index) => {
      safeFields.push({
        name: index === 0 ? name : `${name} (cont.)`,
        value: chunk,
        inline: index === 0 ? field.inline : false,
      });
    });
  }

  return safeFields;
}

export function buildPaginatedRichEmbeds(params: {
  description: string;
  thinkingText?: string;
  fields?: DiscordEmbedField[];
  color?: number;
  meta?: DiscordEmbedMeta;
  footerPrefix?: string;
}): any[] {
  const { color = 0x0ea5e9, meta, footerPrefix = "Claw Empire" } = params;
  const embeds: any[] = [];

  for (const thinkingChunk of splitLongText(params.thinkingText ?? "", 2000)) {
    embeds.push({
      description: `*${thinkingChunk}*`,
      color: 0x4f545c,
      footer: { text: "Thinking Process" },
    });
  }

  const descriptionChunks = splitLongText(params.description || "—", 4000);
  const fieldQueue = normalizeFields(params.fields);
  const pages: Array<{ description: string | null; fields: DiscordEmbedField[] }> = [];

  while (descriptionChunks.length > 0 || fieldQueue.length > 0 || pages.length === 0) {
    const pageDescription = descriptionChunks.shift() ?? (pages.length === 0 ? "—" : null);
    const pageFields: DiscordEmbedField[] = [];
    let charCount = (pageDescription ?? "").length;

    while (fieldQueue.length > 0 && pageFields.length < 25) {
      const nextField = fieldQueue[0];
      const projected = charCount + nextField.name.length + nextField.value.length;
      if (pageFields.length > 0 && projected > 5900) break;
      pageFields.push(fieldQueue.shift()!);
      charCount = projected;
    }

    pages.push({ description: pageDescription, fields: pageFields });
  }

  pages.forEach((page, index) => {
    const mainEmbed: any = {
      description: page.description || (page.fields.length > 0 ? null : "—"),
      fields: page.fields.length > 0 ? page.fields : undefined,
      color,
      timestamp: new Date().toISOString(),
    };

    if (meta?.sender_name) {
      mainEmbed.author = { name: meta.sender_name.slice(0, 256) };
      let footerText = `${footerPrefix} • ${meta.sender_name}`;
      if (meta.agent_status) footerText += ` (${meta.agent_status})`;
      if (meta.task_title) footerText += ` • ${meta.task_title}`;
      if (pages.length > 1) footerText += ` • Page ${index + 1}/${pages.length}`;
      if (footerText.length > 2000) footerText = footerText.slice(0, 2000);
      mainEmbed.footer = { text: footerText };
    } else {
      const footerText = pages.length > 1 ? `${footerPrefix} • AI Agent Response • Page ${index + 1}/${pages.length}` : `${footerPrefix} • AI Agent Response`;
      mainEmbed.footer = { text: footerText };
    }

    embeds.push(mainEmbed);
  });

  return embeds;
}
