import { describe, expect, it } from "vitest";
import { buildRichEmbed, buildPaginatedRichEmbeds, parseMessageForEmbed } from "./discord-embed-utils.ts";

describe("buildRichEmbed", () => {
  it("parses dynamic uppercase labels without a fixed allowlist", () => {
    const parsed = parseMessageForEmbed(
      "STATUS: Review queued OWNER: Planning Lead NEXT STEP: Merge after approval\nBody text stays here.",
    );

    expect(parsed.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "Status", value: "Review queued" }),
        expect.objectContaining({ name: "Owner", value: "Planning Lead" }),
        expect.objectContaining({ name: "Next Step", value: "Merge after approval" }),
      ]),
    );
    expect(parsed.description).toContain("Body text stays here.");
  });

  it("parses multiline structured sections like RECENT UPDATES into fields", () => {
    const parsed = parseMessageForEmbed(
      "PROJECT: Testing Project\nTOTAL: 14\nRECENT UPDATES:\n1. [Review] QA follow-up\n2. [Done] Design sync complete",
    );

    expect(parsed.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "Project", value: "Testing Project" }),
        expect.objectContaining({ name: "Total", value: "14" }),
        expect.objectContaining({
          name: "Recent Updates",
          value: "1. [Review] QA follow-up\n2. [Done] Design sync complete",
        }),
      ]),
    );
  });

  it("trims fields before description when exceeding Discord global limits", () => {
    const description = "D".repeat(3900);
    const embeds = buildRichEmbed({
      description,
      fields: [
        { name: "Field A", value: "A".repeat(1000), inline: false },
        { name: "Field B", value: "B".repeat(1000), inline: false },
        { name: "Field C", value: "C".repeat(1000), inline: false },
      ],
      color: 0x5865f2,
    });

    expect(embeds).toHaveLength(1);
    expect(embeds[0]?.description).toBe(description);
    expect(embeds[0]?.fields?.length).toBeLessThan(3);
  });

  it("paginates long structured content without trimming the tail", () => {
    const embeds = buildPaginatedRichEmbeds({
      description: "Lead summary",
      fields: [
        { name: "Result", value: "R".repeat(5000), inline: false },
        { name: "Changes", value: "C".repeat(5000), inline: false },
      ],
      color: 0x5865f2,
    });

    expect(embeds.length).toBeGreaterThan(1);
    const combinedFieldText = embeds
      .flatMap((embed) => (embed.fields ?? []).map((field: { value?: string }) => field.value ?? ""))
      .join("");
    expect(combinedFieldText).toContain("R".repeat(1000));
    expect(combinedFieldText).toContain("C".repeat(1000));
    expect(combinedFieldText).not.toContain("[trimmed]");
  });
});
