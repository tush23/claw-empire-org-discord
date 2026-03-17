import { isMessengerChannel } from "../../../messenger/channels.ts";
import type { Lang } from "../../../types/lang.ts";
import type { DelegationOptions } from "./project-resolution.ts";
import { loadActiveProjectContext, normalizeMessengerTargetId } from "./direct-chat-active-project-context.ts";
import { resolveProjectBindingFromText } from "./direct-chat-project-binding.ts";
import type { DiscordRelayFormatHint } from "./direct-chat-runtime-reply.ts";
import type { AgentRow, DirectChatDeps, ProjectProgressTarget, ProjectProgressTaskRow } from "./direct-chat-types.ts";

type BuildProjectProgressDeps = Pick<
  DirectChatDeps,
  "db" | "l" | "pickL" | "resolveLang" | "resolveProjectFromOptions" | "detectProjectPath" | "normalizeTextField"
>;

type SendProjectProgressDeps = BuildProjectProgressDeps &
  Pick<DirectChatDeps, "sendAgentMessage" | "sendMessengerReaction"> & {
    sendInCharacterAutoMessage: (params: {
      agent: AgentRow;
      lang: Lang;
      scenario: string;
      fallback: string;
      options: DelegationOptions;
      messageType?: string;
      taskId?: string | null;
      strictFallback?: boolean;
    }) => void;
    composeInCharacterAutoMessage: (agent: AgentRow, lang: Lang, scenario: string, fallback: string) => Promise<string>;
    relayReplyToMessenger: (
      options: DelegationOptions,
      agent: AgentRow,
      rawContent: string,
      context?: { messageType?: string; scenario?: string; formatHint?: DiscordRelayFormatHint },
    ) => Promise<void>;
  };

function resolveProjectProgressTargetFromBinding(
  deps: Pick<BuildProjectProgressDeps, "normalizeTextField" | "resolveProjectFromOptions">,
  projectIdLike: string | null | undefined,
  projectPathLike: string | null | undefined,
): ProjectProgressTarget | null {
  const resolved = deps.resolveProjectFromOptions({
    projectId: deps.normalizeTextField(projectIdLike),
    projectPath: deps.normalizeTextField(projectPathLike),
  });
  if (!resolved.id && !resolved.projectPath) return null;
  return {
    projectId: resolved.id ?? null,
    projectName: resolved.name ?? null,
    projectPath: resolved.projectPath ?? null,
    projectContext: resolved.coreGoal ?? null,
  };
}

function resolveProjectProgressTargetBySessionRoute(
  deps: Pick<BuildProjectProgressDeps, "db" | "normalizeTextField" | "resolveProjectFromOptions">,
  options: DelegationOptions,
): ProjectProgressTarget | null {
  if (!isMessengerChannel(options.messengerChannel)) return null;
  const targetId = normalizeMessengerTargetId(options.messengerChannel, options.messengerTargetId);
  if (!targetId) return null;

  const routeLine = `[messenger-route] ${options.messengerChannel}:${targetId}`;
  const activeRow = deps.db
    .prepare(
      `
        SELECT t.project_id, t.project_path
        FROM task_logs tl
        JOIN tasks t ON t.id = tl.task_id
        WHERE tl.kind = 'system'
          AND tl.message = ?
          AND COALESCE(t.hidden, 0) = 0
          AND (
            (t.project_id IS NOT NULL AND TRIM(t.project_id) <> '')
            OR (t.project_path IS NOT NULL AND TRIM(t.project_path) <> '')
          )
          AND t.status NOT IN ('done', 'cancelled')
        ORDER BY tl.created_at DESC, t.updated_at DESC
        LIMIT 1
      `,
    )
    .get(routeLine) as { project_id: string | null; project_path: string | null } | undefined;
  const activeTarget = resolveProjectProgressTargetFromBinding(deps, activeRow?.project_id, activeRow?.project_path);
  if (activeTarget) return activeTarget;

  const latestRow = deps.db
    .prepare(
      `
        SELECT t.project_id, t.project_path
        FROM task_logs tl
        JOIN tasks t ON t.id = tl.task_id
        WHERE tl.kind = 'system'
          AND tl.message = ?
          AND COALESCE(t.hidden, 0) = 0
          AND (
            (t.project_id IS NOT NULL AND TRIM(t.project_id) <> '')
            OR (t.project_path IS NOT NULL AND TRIM(t.project_path) <> '')
          )
        ORDER BY tl.created_at DESC, t.updated_at DESC
        LIMIT 1
      `,
    )
    .get(routeLine) as { project_id: string | null; project_path: string | null } | undefined;
  return resolveProjectProgressTargetFromBinding(deps, latestRow?.project_id, latestRow?.project_path);
}

function resolveProjectProgressTargetByAgentRecent(
  deps: Pick<BuildProjectProgressDeps, "db" | "resolveProjectFromOptions" | "normalizeTextField">,
  agent: AgentRow,
): ProjectProgressTarget | null {
  const activeRow = deps.db
    .prepare(
      `
        SELECT project_id, project_path
        FROM tasks
        WHERE (assigned_agent_id = ? OR department_id = ?)
          AND (
            (project_id IS NOT NULL AND TRIM(project_id) <> '')
            OR (project_path IS NOT NULL AND TRIM(project_path) <> '')
          )
          AND status NOT IN ('done', 'cancelled')
        ORDER BY updated_at DESC
        LIMIT 1
      `,
    )
    .get(agent.id, agent.department_id) as { project_id: string | null; project_path: string | null } | undefined;
  const activeTarget = resolveProjectProgressTargetFromBinding(deps, activeRow?.project_id, activeRow?.project_path);
  if (activeTarget) return activeTarget;

  const latestRow = deps.db
    .prepare(
      `
        SELECT project_id, project_path
        FROM tasks
        WHERE (assigned_agent_id = ? OR department_id = ?)
          AND (
            (project_id IS NOT NULL AND TRIM(project_id) <> '')
            OR (project_path IS NOT NULL AND TRIM(project_path) <> '')
          )
        ORDER BY updated_at DESC
        LIMIT 1
      `,
    )
    .get(agent.id, agent.department_id) as { project_id: string | null; project_path: string | null } | undefined;
  return resolveProjectProgressTargetFromBinding(deps, latestRow?.project_id, latestRow?.project_path);
}

function resolveProjectProgressTarget(
  deps: BuildProjectProgressDeps,
  agent: AgentRow,
  ceoMessage: string,
  options: DelegationOptions,
): ProjectProgressTarget | null {
  const fromText = resolveProjectBindingFromText(
    {
      db: deps.db,
      detectProjectPath: deps.detectProjectPath,
      normalizeTextField: deps.normalizeTextField,
    },
    ceoMessage,
  );
  if (fromText) {
    const resolved = deps.resolveProjectFromOptions({
      ...options,
      projectId: fromText.projectId ?? options.projectId,
      projectPath: fromText.projectPath ?? options.projectPath,
      projectContext: fromText.projectContext ?? options.projectContext,
    });
    if (resolved.id || resolved.projectPath) {
      return {
        projectId: resolved.id ?? null,
        projectName: resolved.name ?? null,
        projectPath: resolved.projectPath ?? null,
        projectContext: resolved.coreGoal ?? null,
      };
    }
  }

  const fromOptions = deps.resolveProjectFromOptions(options);
  if (fromOptions.id || fromOptions.projectPath) {
    return {
      projectId: fromOptions.id ?? null,
      projectName: fromOptions.name ?? null,
      projectPath: fromOptions.projectPath ?? null,
      projectContext: fromOptions.coreGoal ?? null,
    };
  }

  const activeContext = loadActiveProjectContext(deps.db, options);
  if (activeContext?.projectId || activeContext?.projectPath) {
    const resolved = deps.resolveProjectFromOptions({
      ...options,
      projectId: activeContext.projectId ?? options.projectId,
      projectPath: activeContext.projectPath ?? options.projectPath,
      projectContext: activeContext.projectContext ?? options.projectContext,
    });
    if (resolved.id || resolved.projectPath) {
      return {
        projectId: resolved.id ?? null,
        projectName: resolved.name ?? null,
        projectPath: resolved.projectPath ?? null,
        projectContext: resolved.coreGoal ?? null,
      };
    }
  }

  if (agent.current_task_id) {
    const currentTaskBinding = deps.db
      .prepare("SELECT project_id, project_path FROM tasks WHERE id = ? LIMIT 1")
      .get(agent.current_task_id) as { project_id: string | null; project_path: string | null } | undefined;
    const currentTaskTarget = resolveProjectProgressTargetFromBinding(
      deps,
      currentTaskBinding?.project_id,
      currentTaskBinding?.project_path,
    );
    if (currentTaskTarget) return currentTaskTarget;
  }

  return null;
}

function resolveProgressStatusLabel(status: string, lang: Lang): string {
  const labels: Record<string, Record<Lang, string>> = {
    inbox: { ko: "접수", en: "Inbox", ja: "受信", zh: "收件" },
    planned: { ko: "계획", en: "Planned", ja: "計画", zh: "计划" },
    collaborating: { ko: "협업", en: "Collaborating", ja: "協業", zh: "协作" },
    in_progress: { ko: "진행", en: "In Progress", ja: "進行中", zh: "进行中" },
    review: { ko: "검토", en: "Review", ja: "レビュー", zh: "评审" },
    pending: { ko: "보류", en: "Pending", ja: "保留", zh: "待处理" },
    done: { ko: "완료", en: "Done", ja: "完了", zh: "完成" },
    cancelled: { ko: "취소", en: "Cancelled", ja: "取消", zh: "取消" },
  };
  return labels[status]?.[lang] ?? status;
}

function loadProjectProgressTasks(
  deps: Pick<BuildProjectProgressDeps, "db" | "normalizeTextField">,
  target: ProjectProgressTarget,
): ProjectProgressTaskRow[] {
  if (target.projectId) {
    return deps.db
      .prepare(
        `
          SELECT
            t.id,
            t.title,
            t.status,
            t.updated_at,
            t.assigned_agent_id,
            a.name AS assignee_name,
            a.name_ko AS assignee_name_ko
          FROM tasks t
          LEFT JOIN agents a ON a.id = t.assigned_agent_id
          WHERE t.project_id = ?
            AND COALESCE(t.hidden, 0) = 0
          ORDER BY t.updated_at DESC
          LIMIT 250
        `,
      )
      .all(target.projectId) as ProjectProgressTaskRow[];
  }

  const projectPath = deps.normalizeTextField(target.projectPath);
  if (!projectPath) return [];
  if (process.platform === "win32" || process.platform === "darwin") {
    return deps.db
      .prepare(
        `
          SELECT
            t.id,
            t.title,
            t.status,
            t.updated_at,
            t.assigned_agent_id,
            a.name AS assignee_name,
            a.name_ko AS assignee_name_ko
          FROM tasks t
          LEFT JOIN agents a ON a.id = t.assigned_agent_id
          WHERE LOWER(t.project_path) = LOWER(?)
            AND COALESCE(t.hidden, 0) = 0
          ORDER BY t.updated_at DESC
          LIMIT 250
        `,
      )
      .all(projectPath) as ProjectProgressTaskRow[];
  }
  return deps.db
    .prepare(
      `
        SELECT
          t.id,
          t.title,
          t.status,
          t.updated_at,
          t.assigned_agent_id,
          a.name AS assignee_name,
          a.name_ko AS assignee_name_ko
        FROM tasks t
        LEFT JOIN agents a ON a.id = t.assigned_agent_id
        WHERE t.project_path = ?
          AND COALESCE(t.hidden, 0) = 0
        ORDER BY t.updated_at DESC
        LIMIT 250
      `,
    )
    .all(projectPath) as ProjectProgressTaskRow[];
}

type ProjectStatusMode = "progress_summary" | "task_list" | "blocker_summary";

export function buildProjectProgressSummary(
  deps: BuildProjectProgressDeps,
  agent: AgentRow,
  ceoMessage: string,
  options: DelegationOptions,
): {
  lang: Lang;
  content: string;
  projectFound: boolean;
} {
  const lang = deps.resolveLang(ceoMessage);
  const target = resolveProjectProgressTarget(deps, agent, ceoMessage, options);
  if (!target) {
    return {
      lang,
      projectFound: false,
      content: deps.pickL(
        deps.l(
          [
            "진행 현황을 조회할 프로젝트를 아직 찾지 못했습니다. 프로젝트 이름이나 경로를 함께 알려주시면 바로 확인하겠습니다.",
          ],
          [
            "I couldn't identify which project to inspect yet. Share the project name or path and I'll check immediately.",
          ],
          ["進捗を確認する対象プロジェクトが見つかりません。プロジェクト名またはパスを送ってください。"],
          ["还没找到要查询的项目。请提供项目名称或路径，我马上确认。"],
        ),
        lang,
      ),
    };
  }

  const rows = loadProjectProgressTasks(deps, target);
  const projectName =
    target.projectName ||
    target.projectPath ||
    target.projectId ||
    deps.pickL(deps.l(["(미지정)"], ["(unknown)"]), lang);
  if (rows.length === 0) {
    return {
      lang,
      projectFound: true,
      content: deps.pickL(
        deps.l(
          [`프로젝트 '${projectName}'에 등록된 태스크가 아직 없습니다.`],
          [`There are no tasks registered yet for project '${projectName}'.`],
          [`プロジェクト '${projectName}' にはまだ登録されたタスクがありません。`],
          [`项目 '${projectName}' 目前还没有已登记任务。`],
        ),
        lang,
      ),
    };
  }

  const counts = new Map<string, number>();
  for (const row of rows) {
    counts.set(row.status, (counts.get(row.status) ?? 0) + 1);
  }

  const total = rows.length;
  const done = counts.get("done") ?? 0;
  const completionRate = total > 0 ? Math.round((done / total) * 100) : 0;
  const statusOrder = ["inbox", "planned", "collaborating", "in_progress", "review", "pending", "done", "cancelled"];
  const statusSummary = statusOrder
    .map((status) => ({ status, count: counts.get(status) ?? 0 }))
    .filter((entry) => entry.count > 0)
    .map((entry) => {
      const label = resolveProgressStatusLabel(entry.status, lang);
      if (lang === "ko") return `${label} ${entry.count}건`;
      if (lang === "ja") return `${label} ${entry.count}件`;
      if (lang === "zh") return `${label} ${entry.count}项`;
      return `${label} ${entry.count}`;
    })
    .join(lang === "ko" || lang === "ja" || lang === "zh" ? " / " : ", ");

  const recentRows = rows.slice(0, 5);
  const recentLines = recentRows.map((row, index) => {
    const statusLabel = resolveProgressStatusLabel(row.status, lang);
    const assignee =
      lang === "ko"
        ? deps.normalizeTextField(row.assignee_name_ko) || deps.normalizeTextField(row.assignee_name)
        : deps.normalizeTextField(row.assignee_name);
    if (lang === "ko") {
      return `${index + 1}. [${statusLabel}] ${row.title}${assignee ? ` · 담당: ${assignee}` : ""}`;
    }
    if (lang === "ja") {
      return `${index + 1}. [${statusLabel}] ${row.title}${assignee ? ` · 担当: ${assignee}` : ""}`;
    }
    if (lang === "zh") {
      return `${index + 1}. [${statusLabel}] ${row.title}${assignee ? ` · 负责人: ${assignee}` : ""}`;
    }
    return `${index + 1}. [${statusLabel}] ${row.title}${assignee ? ` · owner: ${assignee}` : ""}`;
  });

  const header = deps.pickL(
    deps.l(
      [
        `PROJECT: ${projectName}\nTOTAL: ${total}건\nCOMPLETION: ${completionRate}%\nSTATUS: ${statusSummary}\n\nRECENT UPDATES:\n${recentLines.join("\n")}`,
      ],
      [
        `PROJECT: ${projectName}\nTOTAL: ${total}\nCOMPLETION: ${completionRate}%\nSTATUS: ${statusSummary}\n\nRECENT UPDATES:\n${recentLines.join("\n")}`,
      ],
      [
        `PROJECT: ${projectName}\nTOTAL: ${total}件\nCOMPLETION: ${completionRate}%\nSTATUS: ${statusSummary}\n\nRECENT UPDATES:\n${recentLines.join("\n")}`,
      ],
      [
        `PROJECT: ${projectName}\nTOTAL: ${total}项\nCOMPLETION: ${completionRate}%\nSTATUS: ${statusSummary}\n\nRECENT UPDATES:\n${recentLines.join("\n")}`,
      ],
    ),
    lang,
  );

  return {
    lang,
    projectFound: true,
    content: header,
  };
}

function buildTaskListSummary(
  deps: BuildProjectProgressDeps,
  agent: AgentRow,
  ceoMessage: string,
  options: DelegationOptions,
  target: ProjectProgressTarget,
): { lang: Lang; content: string } {
  const lang = deps.resolveLang(ceoMessage);
  const rows = loadProjectProgressTasks(deps, target).filter((row) => row.status !== "done" && row.status !== "cancelled");
  const projectName =
    target.projectName ||
    target.projectPath ||
    target.projectId ||
    deps.pickL(deps.l(["(미지정)"], ["(unknown)"]), lang);
  if (rows.length === 0) {
    return {
      lang,
      content: deps.pickL(
        deps.l(
          [`PROJECT: ${projectName}\nOPEN TASKS:\n(없음)`],
          [`PROJECT: ${projectName}\nOPEN TASKS:\n(none)`],
          [`PROJECT: ${projectName}\nOPEN TASKS:\n(なし)`],
          [`PROJECT: ${projectName}\nOPEN TASKS:\n(无)`],
        ),
        lang,
      ),
    };
  }

  const lines = rows.map((row, index) => {
    const statusLabel = resolveProgressStatusLabel(row.status, lang);
    const assignee =
      lang === "ko"
        ? deps.normalizeTextField(row.assignee_name_ko) || deps.normalizeTextField(row.assignee_name)
        : deps.normalizeTextField(row.assignee_name);
    if (lang === "ko") return `${index + 1}. [${statusLabel}] ${row.title}${assignee ? ` · 담당: ${assignee}` : ""}`;
    if (lang === "ja") return `${index + 1}. [${statusLabel}] ${row.title}${assignee ? ` · 担当: ${assignee}` : ""}`;
    if (lang === "zh") return `${index + 1}. [${statusLabel}] ${row.title}${assignee ? ` · 负责人: ${assignee}` : ""}`;
    return `${index + 1}. [${statusLabel}] ${row.title}${assignee ? ` · owner: ${assignee}` : ""}`;
  });

  const header = deps.pickL(
    deps.l(
      [`PROJECT: ${projectName}\nOPEN TASKS:\n${lines.join("\n")}`],
      [`PROJECT: ${projectName}\nOPEN TASKS:\n${lines.join("\n")}`],
      [`PROJECT: ${projectName}\nOPEN TASKS:\n${lines.join("\n")}`],
      [`PROJECT: ${projectName}\nOPEN TASKS:\n${lines.join("\n")}`],
    ),
    lang,
  );

  return { lang, content: header };
}

function buildBlockerSummary(
  deps: BuildProjectProgressDeps,
  agent: AgentRow,
  ceoMessage: string,
  options: DelegationOptions,
  target: ProjectProgressTarget,
): { lang: Lang; content: string } {
  const lang = deps.resolveLang(ceoMessage);
  const rows = loadProjectProgressTasks(deps, target).filter((row) => row.status === "pending");
  const projectName =
    target.projectName ||
    target.projectPath ||
    target.projectId ||
    deps.pickL(deps.l(["(미지정)"], ["(unknown)"]), lang);
  if (rows.length === 0) {
    return {
      lang,
      content: deps.pickL(
        deps.l(
          [`PROJECT: ${projectName}\nBLOCKERS:\n(없음)`],
          [`PROJECT: ${projectName}\nBLOCKERS:\n(none)`],
          [`PROJECT: ${projectName}\nBLOCKERS:\n(なし)`],
          [`PROJECT: ${projectName}\nBLOCKERS:\n(无)`],
        ),
        lang,
      ),
    };
  }

  const lines = rows.map((row, index) => {
    const assignee =
      lang === "ko"
        ? deps.normalizeTextField(row.assignee_name_ko) || deps.normalizeTextField(row.assignee_name)
        : deps.normalizeTextField(row.assignee_name);
    if (lang === "ko") return `${index + 1}. [블로커] ${row.title}${assignee ? ` · 담당: ${assignee}` : ""}`;
    if (lang === "ja") return `${index + 1}. [ブロッカー] ${row.title}${assignee ? ` · 担当: ${assignee}` : ""}`;
    if (lang === "zh") return `${index + 1}. [阻塞] ${row.title}${assignee ? ` · 负责人: ${assignee}` : ""}`;
    return `${index + 1}. [Blocker] ${row.title}${assignee ? ` · owner: ${assignee}` : ""}`;
  });

  const header = deps.pickL(
    deps.l(
      [`PROJECT: ${projectName}\nBLOCKERS:\n${lines.join("\n")}`],
      [`PROJECT: ${projectName}\nBLOCKERS:\n${lines.join("\n")}`],
      [`PROJECT: ${projectName}\nBLOCKERS:\n${lines.join("\n")}`],
      [`PROJECT: ${projectName}\nBLOCKERS:\n${lines.join("\n")}`],
    ),
    lang,
  );

  return { lang, content: header };
}

export function buildProjectStatusReply(
  deps: BuildProjectProgressDeps,
  agent: AgentRow,
  ceoMessage: string,
  options: DelegationOptions,
  mode: ProjectStatusMode = "progress_summary",
): {
  lang: Lang;
  content: string;
  projectFound: boolean;
} {
  if (mode === "progress_summary") {
    return buildProjectProgressSummary(deps, agent, ceoMessage, options);
  }

  const target = resolveProjectProgressTarget(deps, agent, ceoMessage, options);
  if (!target) {
    const lang = deps.resolveLang(ceoMessage);
    return {
      lang,
      projectFound: false,
      content: deps.pickL(
        deps.l(
          [
            "진행 현황을 조회할 프로젝트를 아직 찾지 못했습니다. 프로젝트 이름이나 경로를 함께 알려주시면 바로 확인하겠습니다.",
          ],
          [
            "I couldn't identify which project to inspect yet. Share the project name or path and I'll check immediately.",
          ],
          ["進捗を確認する対象プロジェクトが見つかりません。プロジェクト名またはパスを送ってください。"],
          ["还没找到要查询的项目。请提供项目名称或路径，我马上确认。"],
        ),
        lang,
      ),
    };
  }

  if (mode === "task_list") {
    const summary = buildTaskListSummary(deps, agent, ceoMessage, options, target);
    return { ...summary, projectFound: true };
  }

  if (mode === "blocker_summary") {
    const summary = buildBlockerSummary(deps, agent, ceoMessage, options, target);
    return { ...summary, projectFound: true };
  }

  return buildProjectProgressSummary(deps, agent, ceoMessage, options);
}

export function sendProjectProgressReply(
  deps: SendProjectProgressDeps,
  agent: AgentRow,
  ceoMessage: string,
  options: DelegationOptions,
  mode: ProjectStatusMode = "progress_summary",
): void {
  const summary = buildProjectStatusReply(deps, agent, ceoMessage, options, mode);
  
  // Add 📖 reaction to indicate context reading/summary generation
  void deps.sendMessengerReaction({
    channel: options.messengerChannel as any,
    targetId: options.messengerTargetId as any,
    messageId: options.messengerMessageId as any,
    emoji: "📖",
  }).catch(() => {});

  if (!summary.projectFound) {
    deps.sendInCharacterAutoMessage({
      agent,
      lang: summary.lang,
      scenario: "The user asked for project progress but no project is identified. Ask for project name or path.",
      fallback: summary.content,
      options,
    });
    // InCharacterAutoMessage handler will add its own ✅/❌ via its own relay call
    return;
  }

  const leadFallback = deps.pickL(
    deps.l(
      ["네 대표님, 현재 프로젝트 진행 현황 정리했습니다."],
      ["Got it. Here's the current project progress summary."],
      ["了解しました。現在のプロジェクト進捗をまとめました。"],
      ["收到，以下是当前项目进度汇总。"],
    ),
    summary.lang,
  );

  const content = `${leadFallback}\n\n${summary.content}`;
  deps.sendAgentMessage(agent, content);
  deps
    .relayReplyToMessenger(options, agent, content, { messageType: "chat", formatHint: "structured_progress" })
    .then(() => {
      void deps.sendMessengerReaction({
        channel: options.messengerChannel as any,
        targetId: options.messengerTargetId as any,
        messageId: options.messengerMessageId as any,
        emoji: "✅",
      }).catch(() => {});
    })
    .catch((err) => {
      console.warn(`[project-progress] failed to send progress reply from ${agent.name}: ${String(err)}`);
      void deps.sendMessengerReaction({
        channel: options.messengerChannel as any,
        targetId: options.messengerTargetId as any,
        messageId: options.messengerMessageId as any,
        emoji: "❌",
      }).catch(() => {});
    });
}
