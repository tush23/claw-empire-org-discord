import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import {
  buildMessengerContextCandidates,
  buildMessengerContextKey,
  clearActiveProjectContext,
  loadActiveProjectContext,
  mergeDelegationOptionsWithProject,
  saveActiveProjectContext,
} from "./direct-chat-active-project-context.ts";

function createDb(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE messenger_active_project_context (
      context_key TEXT PRIMARY KEY,
      channel TEXT NOT NULL,
      target_id TEXT NOT NULL,
      session_key TEXT,
      project_id TEXT,
      project_path TEXT,
      project_context TEXT,
      updated_at INTEGER NOT NULL
    );
  `);
  return db;
}

describe("direct-chat active project context", () => {
  it("prefers messengerSessionKey when building context key", () => {
    expect(
      buildMessengerContextKey({
        messengerChannel: "discord",
        messengerTargetId: "channel:123",
        messengerSessionKey: "discord:ops",
      }),
    ).toBe("discord:ops");
  });

  it("normalizes raw and prefixed target identities into the same context candidates", () => {
    expect(
      buildMessengerContextCandidates({
        messengerChannel: "discord",
        messengerTargetId: "channel:123",
      }),
    ).toEqual(["discord:123", "discord:channel:123"]);
  });

  it("stores and replaces active project per conversation", () => {
    const db = createDb();
    try {
      const options = {
        messengerChannel: "discord" as const,
        messengerTargetId: "channel:123",
        messengerSessionKey: "discord:ops",
      };

      const first = saveActiveProjectContext(
        db as any,
        options,
        { projectId: "project-1", projectPath: "/tmp/project-1", projectContext: "alpha" },
        () => 1000,
      );
      expect(first.replaced).toBe(false);
      expect(loadActiveProjectContext(db as any, options)).toEqual({
        projectId: "project-1",
        projectPath: "/tmp/project-1",
        projectContext: "alpha",
      });

      const second = saveActiveProjectContext(
        db as any,
        options,
        { projectId: "project-2", projectPath: "/tmp/project-2", projectContext: "beta" },
        () => 2000,
      );
      expect(second.replaced).toBe(true);
      expect(loadActiveProjectContext(db as any, options)).toEqual({
        projectId: "project-2",
        projectPath: "/tmp/project-2",
        projectContext: "beta",
      });
    } finally {
      db.close();
    }
  });

  it("clears active project for a reset conversation", () => {
    const db = createDb();
    try {
      const options = {
        messengerChannel: "discord" as const,
        messengerTargetId: "channel:123",
        messengerSessionKey: "discord:ops",
      };

      saveActiveProjectContext(
        db as any,
        options,
        { projectId: "project-1", projectPath: "/tmp/project-1", projectContext: "alpha" },
        () => 1000,
      );

      clearActiveProjectContext(db as any, options);

      expect(loadActiveProjectContext(db as any, options)).toBeNull();
    } finally {
      db.close();
    }
  });

  it("hydrates options from active project without overwriting explicit values", () => {
    const merged = mergeDelegationOptionsWithProject(
      {
        messengerChannel: "discord",
        messengerTargetId: "channel:123",
        projectId: "explicit-project",
      },
      {
        projectId: "stored-project",
        projectPath: "/tmp/stored",
        projectContext: "stored context",
      },
    );

    expect(merged.projectId).toBe("explicit-project");
    expect(merged.projectPath).toBe("/tmp/stored");
    expect(merged.projectContext).toBe("stored context");
  });

  it("loads stored context across normalized Discord target aliases", () => {
    const db = createDb();
    try {
      saveActiveProjectContext(
        db as any,
        {
          messengerChannel: "discord",
          messengerTargetId: "channel:123",
        },
        { projectId: "project-1", projectPath: "/tmp/project-1", projectContext: "alpha" },
        () => 1000,
      );

      expect(
        loadActiveProjectContext(db as any, {
          messengerChannel: "discord",
          messengerTargetId: "123",
        }),
      ).toEqual({
        projectId: "project-1",
        projectPath: "/tmp/project-1",
        projectContext: "alpha",
      });
    } finally {
      db.close();
    }
  });
});
