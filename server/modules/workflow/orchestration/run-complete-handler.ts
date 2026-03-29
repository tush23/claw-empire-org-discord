import fs from "node:fs";
import path from "node:path";
import {
  discoverVideoArtifact,
  resolveVideoArtifactRelativeCandidates,
  resolveVideoArtifactSpecForTask,
} from "../packs/video-artifact.ts";
import { evaluateRemotionOnlyGateFromLogFiles } from "../packs/video-render-engine-gate.ts";
import { createMemoryService } from "../../services/memory.ts";
import { createNotificationService } from "../../services/notifications.ts";
import { notifyDiscordStep } from "../../services/discord-event-notifier.ts";

type CreateRunCompleteHandlerDeps = Record<string, any>;

export function createRunCompleteHandler(deps: CreateRunCompleteHandlerDeps) {
  const {
    activeProcesses,
    stopProgressTimer,
    db,
    stopRequestedTasks,
    stopRequestModeByTask,
    appendTaskLog,
    clearTaskWorkflowState,
    codexThreadToSubtask,
    nowMs,
    logsDir,
    broadcast,
    processSubtaskDelegations,
    taskWorktrees,
    cleanupWorktree,
    findTeamLeader,
    getAgentDisplayName,
    pickL,
    l,
    notifyCeo,
    sendAgentMessage,
    resolveLang,
    formatTaskSubtaskProgressSummary,
    crossDeptNextCallbacks,
    recoverCrossDeptQueueAfterMissingCallback,
    subtaskDelegationCallbacks,
    finishReview,
    reconcileDelegatedSubtasksAfterRun,
    completeTaskWithoutReview,
    isReportDesignCheckpointTask,
    extractReportDesignParentTaskId,
    resumeReportAfterDesignCheckpoint,
    isPresentationReportTask,
    readReportFlowValue,
    startReportDesignCheckpoint,
    upsertReportFlowValue,
    isReportRequestTask,
    notifyTaskStatus,
    prettyStreamJson,
    getWorktreeDiffSummary,
    hasVisibleDiffSummary,
  } = deps;

  function buildStructuredCompletionReport(params: {
    title: string;
    lang: string;
    resultBody: string;
    diffSummary: string;
    branchName?: string | null;
    subtaskProgress: string;
  }): string {
    const statusLabel = pickL(
      l(["STATUS: 완료 보고"], ["STATUS: Report Update"], ["STATUS: 完了報告"], ["STATUS: 完成汇报"]),
      params.lang,
    );
    const taskLabel = pickL(
      l([`TASK: ${params.title}`], [`TASK: ${params.title}`], [`TASK: ${params.title}`], [`TASK: ${params.title}`]),
      params.lang,
    );
    const resultLabel = pickL(
      l(["RESULT:"], ["RESULT:"], ["RESULT:"], ["RESULT:"]),
      params.lang,
    );
    const nextStepLine = pickL(
      l(
        ["NEXT STEP: 최신 결과를 검토하고 다음 지시를 확정해주세요."],
        ["NEXT STEP: Review the latest result and confirm the next direction."],
        ["NEXT STEP: 最新結果を確認し、次の方向を確定してください。"],
        ["NEXT STEP: 请查看最新结果并确认下一步方向。"],
      ),
      params.lang,
    );
    const parts = [statusLabel, taskLabel, "", resultLabel, params.resultBody.trim() || "—"];
    if (params.subtaskProgress.trim()) {
      parts.push("", "RECENT UPDATES:", params.subtaskProgress.trim());
    }
    if (hasVisibleDiffSummary(params.diffSummary)) {
      const branchLine =
        params.branchName && params.branchName.trim()
          ? pickL(
              l(
                [`CHANGES (${params.branchName.trim()}):`],
                [`CHANGES (${params.branchName.trim()}):`],
                [`CHANGES (${params.branchName.trim()}):`],
                [`CHANGES (${params.branchName.trim()}):`],
              ),
              params.lang,
            )
          : "CHANGES:";
      parts.push("", branchLine, params.diffSummary.trim());
    }
    parts.push("", nextStepLine);
    return parts.join("\n");
  }

  function buildStructuredFailureReport(params: {
    title: string;
    lang: string;
    exitCode: number;
    errorBody: string;
  }): string {
    const statusLine = pickL(
      l(["STATUS: 실패 보고"], ["STATUS: Failure Report"], ["STATUS: 失敗報告"], ["STATUS: 失败汇报"]),
      params.lang,
    );
    const taskLine = `TASK: ${params.title}`;
    const resultLine = pickL(
      l(
        [`RESULT: Exit code ${params.exitCode}`],
        [`RESULT: Exit code ${params.exitCode}`],
        [`RESULT: Exit code ${params.exitCode}`],
        [`RESULT: Exit code ${params.exitCode}`],
      ),
      params.lang,
    );
    const blockersLabel = pickL(
      l(["BLOCKERS:"], ["BLOCKERS:"], ["BLOCKERS:"], ["BLOCKERS:"]),
      params.lang,
    );
    const nextStepLine = pickL(
      l(
        ["NEXT STEP: 담당 재배정 또는 작업 수정 후 다시 실행해주세요."],
        ["NEXT STEP: Reassign the agent or revise the task, then retry."],
        ["NEXT STEP: 担当再割り当てまたはタスク修正後に再実行してください。"],
        ["NEXT STEP: 请重新分配代理或修改任务后重试。"],
      ),
      params.lang,
    );
    return [statusLine, taskLine, resultLine, "", blockersLabel, params.errorBody.trim() || "—", "", nextStepLine].join(
      "\n",
    );
  }

  function handleTaskRunComplete(taskId: string, exitCode: number): void {
    activeProcesses.delete(taskId);
    stopProgressTimer(taskId);

    // Get latest task snapshot early for stop/delete race handling.
    const task = db.prepare("SELECT * FROM tasks WHERE id = ?").get(taskId) as
      | {
          assigned_agent_id: string | null;
          department_id: string | null;
          title: string;
          description: string | null;
          status: string;
          task_type: string | null;
          workflow_pack_key: string | null;
          project_id: string | null;
          project_path: string | null;
          source_task_id: string | null;
        }
      | undefined;
    const stopRequested = stopRequestedTasks.has(taskId);
    const stopMode = stopRequestModeByTask.get(taskId);
    stopRequestedTasks.delete(taskId);
    stopRequestModeByTask.delete(taskId);

    // If task was stopped/deleted or no longer in-progress, ignore late close events.
    if (!task || stopRequested || task.status !== "in_progress") {
      if (task) {
        appendTaskLog(
          taskId,
          "system",
          `RUN completion ignored (status=${task.status}, exit=${exitCode}, stop_requested=${stopRequested ? "yes" : "no"}, stop_mode=${stopMode ?? "none"})`,
        );
      }
      const keepWorkflowForResume = stopRequested && stopMode === "pause";
      if (!keepWorkflowForResume) {
        clearTaskWorkflowState(taskId);
      }
      return;
    }

    // Clean up Codex thread→subtask mappings for this task's subtasks
    for (const [tid, itemId] of codexThreadToSubtask) {
      const row = db.prepare("SELECT id FROM subtasks WHERE cli_tool_use_id = ? AND task_id = ?").get(itemId, taskId);
      if (row) codexThreadToSubtask.delete(tid);
    }

    const logPath = path.join(logsDir, `${taskId}.log`);
    const t = nowMs();
    let finalExitCode = exitCode;
    let result: string | null = null;
    try {
      if (fs.existsSync(logPath)) {
        const raw = fs.readFileSync(logPath, "utf8");
        result = raw.slice(-2000);
      }
    } catch {
      /* ignore */
    }
    const isVideoPreprodTask = task.workflow_pack_key === "video_preprod";
    const isVideoFinalRenderTask = isVideoPreprodTask && /\[VIDEO_FINAL_RENDER\]/i.test(task.title);
    const probeVideoArtifact = () => {
      const videoArtifactSpec = resolveVideoArtifactSpecForTask(db as any, {
        project_id: task.project_id,
        project_path: task.project_path,
        department_id: task.department_id,
        workflow_pack_key: task.workflow_pack_key,
      });
      const candidateRelativePaths = resolveVideoArtifactRelativeCandidates(videoArtifactSpec);
      const wtInfo = taskWorktrees.get(taskId) as { worktreePath?: string; projectPath?: string } | undefined;
      const outputRoot = task.project_path || wtInfo?.projectPath || process.cwd();
      const projectCandidates = candidateRelativePaths.map((relative) => path.join(outputRoot, relative));

      let videoArtifactReady = false;
      if (wtInfo?.worktreePath) {
        const worktreeCandidates = candidateRelativePaths.map((relative) => path.join(wtInfo.worktreePath!, relative));
        let sourceVideo: string | null = null;
        for (const candidate of worktreeCandidates) {
          if (!fs.existsSync(candidate)) continue;
          try {
            if (fs.statSync(candidate).size > 0) {
              sourceVideo = candidate;
              break;
            }
          } catch {
            // Ignore stat errors and continue searching candidates.
          }
        }

        // Fallback: discover any .mp4 in worktree's video_output/ or out/ dirs
        if (!sourceVideo) {
          sourceVideo = discoverVideoArtifact(wtInfo.worktreePath!);
          if (sourceVideo) {
            appendTaskLog(taskId, "system", `Video artifact discovered via directory scan in worktree: ${sourceVideo}`);
          }
        }

        if (sourceVideo) {
          try {
            const destVideo = path.join(outputRoot, videoArtifactSpec.relativePath);
            fs.mkdirSync(path.dirname(destVideo), { recursive: true });
            fs.copyFileSync(sourceVideo, destVideo);
            const size = fs.statSync(destVideo).size;
            if (size > 0) {
              videoArtifactReady = true;
              appendTaskLog(
                taskId,
                "system",
                `Video artifact synchronized: ${destVideo} (${size} bytes, source=${sourceVideo})`,
              );
            } else {
              appendTaskLog(taskId, "system", `Video artifact sync failed: rendered file is empty (${destVideo})`);
            }
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : String(err);
            appendTaskLog(taskId, "system", `Video artifact sync failed: ${msg}`);
          }
        } else {
          appendTaskLog(
            taskId,
            "system",
            `Video artifact not found in worktree (checked: ${worktreeCandidates.join(", ")})`,
          );
        }
      }

      if (!videoArtifactReady) {
        for (const projectVideo of projectCandidates) {
          if (!fs.existsSync(projectVideo)) continue;
          try {
            const size = fs.statSync(projectVideo).size;
            if (size > 0) {
              videoArtifactReady = true;
              appendTaskLog(
                taskId,
                "system",
                `Video artifact verified at project path: ${projectVideo} (${size} bytes)`,
              );
              break;
            }
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : String(err);
            appendTaskLog(taskId, "system", `Video artifact verification failed: ${msg}`);
          }
        }
      }

      // Final fallback: discover any .mp4 in project root's video_output/ or out/ dirs
      if (!videoArtifactReady) {
        const discovered = discoverVideoArtifact(outputRoot);
        if (discovered) {
          videoArtifactReady = true;
          appendTaskLog(
            taskId,
            "system",
            `Video artifact discovered via directory scan at project root: ${discovered}`,
          );
        }
      }

      return {
        videoArtifactReady,
        videoArtifactSpec,
        projectCandidates,
      };
    };
    if (finalExitCode !== 0 && isVideoFinalRenderTask) {
      const remotionGate = evaluateRemotionOnlyGateFromLogFiles({ logsDir, taskIds: [taskId] });
      const artifactProbe = probeVideoArtifact();
      if (remotionGate.passed && artifactProbe.videoArtifactReady) {
        appendTaskLog(
          taskId,
          "system",
          "Final render recovery: detected valid Remotion output despite non-zero exit; continuing as success.",
        );
        finalExitCode = 0;
      } else {
        appendTaskLog(
          taskId,
          "system",
          `Final render recovery skipped: remotion_ok=${remotionGate.passed ? "yes" : "no"}, artifact_ok=${artifactProbe.videoArtifactReady ? "yes" : "no"}`,
        );
      }
    }
    if (finalExitCode === 0 && isVideoFinalRenderTask) {
      const remotionGate = evaluateRemotionOnlyGateFromLogFiles({ logsDir, taskIds: [taskId] });
      if (!remotionGate.passed) {
        finalExitCode = 86;
        appendTaskLog(
          taskId,
          "system",
          `Video render engine gate failed: Remotion evidence required for [VIDEO_FINAL_RENDER]. checked_tasks=${remotionGate.checkedTaskIds.join(", ") || taskId}, remotion_tasks=${remotionGate.remotionEvidenceTaskIds.join(", ") || "none"}, forbidden_tasks=${remotionGate.forbiddenEngineTaskIds.join(", ") || "none"}`,
        );
      } else {
        appendTaskLog(
          taskId,
          "system",
          `Video render engine gate passed: Remotion evidence detected (${remotionGate.remotionEvidenceTaskIds.join(", ")})`,
        );
      }
    }

    const logKind = finalExitCode === 0 ? "completed" : "failed";
    appendTaskLog(taskId, "system", `RUN ${logKind} (exit code: ${finalExitCode})`);

    if (result) {
      db.prepare("UPDATE tasks SET result = ? WHERE id = ?").run(result, taskId);

      if (finalExitCode === 0 && task?.assigned_agent_id) {
        try {
          const memoryService = createMemoryService(db);
          memoryService.extractTaskOutcomeMemory(taskId, task.assigned_agent_id, `Task Result: ${result}`);
        } catch (err) {
          console.warn("Failed to extract agent memory:", err);
        }
      }
    }

    // Auto-complete own-department subtasks on CLI success; foreign ones get delegated
    if (finalExitCode === 0) {
      const pendingSubtasks = db
        .prepare(
          "SELECT id, target_department_id FROM subtasks WHERE task_id = ? AND status NOT IN ('done', 'cancelled')",
        )
        .all(taskId) as Array<{ id: string; target_department_id: string | null }>;
      if (pendingSubtasks.length > 0) {
        const now = nowMs();
        for (const sub of pendingSubtasks) {
          // Only auto-complete subtasks without a foreign department target
          if (!sub.target_department_id) {
            db.prepare("UPDATE subtasks SET status = 'done', completed_at = ? WHERE id = ?").run(now, sub.id);
            const updated = db.prepare("SELECT * FROM subtasks WHERE id = ?").get(sub.id);
            broadcast("subtask_update", updated);
          }
        }
      }
      // Trigger delegation for foreign-department subtasks
      processSubtaskDelegations(taskId);
    }

    // Update agent status back to idle
    if (task?.assigned_agent_id) {
      db.prepare("UPDATE agents SET status = 'idle', current_task_id = NULL WHERE id = ?").run(task.assigned_agent_id);

      if (finalExitCode === 0) {
        db.prepare(
          "UPDATE agents SET stats_tasks_done = stats_tasks_done + 1, stats_xp = stats_xp + 10 WHERE id = ?",
        ).run(task.assigned_agent_id);
      }

      const agent = db.prepare("SELECT * FROM agents WHERE id = ?").get(task.assigned_agent_id) as
        | Record<string, unknown>
        | undefined;
      broadcast("agent_status", agent);
    }

    if (finalExitCode === 0 && task) {
      if (isVideoPreprodTask) {
        const rootVideoTask = !task.source_task_id;
        const shouldCheckArtifactNow = rootVideoTask || isVideoFinalRenderTask;
        let deferArtifactGate = false;
        if (rootVideoTask && !isVideoFinalRenderTask) {
          const openSubtasksRow = db
            .prepare("SELECT COUNT(*) AS cnt FROM subtasks WHERE task_id = ? AND status NOT IN ('done', 'cancelled')")
            .get(taskId) as { cnt?: number } | undefined;
          const openChildTasksRow = db
            .prepare(
              `
              SELECT COUNT(*) AS cnt
              FROM tasks
              WHERE source_task_id = ?
                AND status NOT IN ('done', 'cancelled')
            `,
            )
            .get(taskId) as { cnt?: number } | undefined;
          const openSubtasks = Number(openSubtasksRow?.cnt ?? 0);
          const openChildTasks = Number(openChildTasksRow?.cnt ?? 0);
          deferArtifactGate = openSubtasks > 0 || openChildTasks > 0;
          if (deferArtifactGate) {
            appendTaskLog(
              taskId,
              "system",
              `Video sequencing notice: documentation/collaboration still in progress. Artifact gate deferred until review stage (open_subtasks=${openSubtasks}, open_collab_tasks=${openChildTasks})`,
            );
            notifyCeo(
              pickL(
                l(
                  [
                    `'${task.title}' 는 문서화/협업 정리가 남아 있어 영상 품질 게이트를 Review 단계에서 이어서 확인합니다. (미완료 subtask ${openSubtasks}건, 협업 task ${openChildTasks}건)`,
                  ],
                  [
                    `'${task.title}' still has documentation/collaboration work pending, so video quality gating will continue in Review stage. (open subtasks: ${openSubtasks}, open collaboration tasks: ${openChildTasks})`,
                  ],
                  [
                    `'${task.title}' は文書化/協業の整理が残っているため、動画品質ゲートは Review 段階で継続確認します。（未完了 subtask: ${openSubtasks}件、協業 task: ${openChildTasks}件）`,
                  ],
                  [
                    `'${task.title}' 仍有文档与协作收口工作，视频质量门禁将转入 Review 阶段继续检查。（未完成 subtask：${openSubtasks}，协作 task：${openChildTasks}）`,
                  ],
                ),
                resolveLang(task.description ?? task.title),
              ),
              taskId,
            );
          }
        }

        if (shouldCheckArtifactNow && !deferArtifactGate) {
          const artifactProbe = probeVideoArtifact();
          if (!artifactProbe.videoArtifactReady) {
            if (isVideoFinalRenderTask) {
              finalExitCode = 87;
              appendTaskLog(
                taskId,
                "system",
                `Video artifact gate failed: [VIDEO_FINAL_RENDER] output missing/empty. checked=${artifactProbe.projectCandidates.join(", ")}`,
              );
              notifyCeo(
                pickL(
                  l(
                    [
                      `'${task.title}' 의 최종 렌더 산출물이 확인되지 않아 실행을 실패 처리했습니다. Remotion으로 출력 파일을 생성한 뒤 다시 실행해 주세요.`,
                    ],
                    [
                      `Marked '${task.title}' as failed because final render output is missing/empty. Generate the file with Remotion and retry.`,
                    ],
                    [
                      `'${task.title}' の最終レンダー成果物が未確認のため失敗処理しました。Remotion で出力を生成後に再実行してください。`,
                    ],
                    [`'${task.title}' 最终渲染产物缺失/为空，已判定本次执行失败。请用 Remotion 重新生成后再执行。`],
                  ),
                  resolveLang(task.description ?? task.title),
                ),
                taskId,
              );
            } else {
              appendTaskLog(
                taskId,
                "system",
                `Video artifact gate notice: missing/empty render output. Review stage will require artifact verification. checked=${artifactProbe.projectCandidates.join(", ")}`,
              );
              notifyCeo(
                pickL(
                  l(
                    [
                      `'${task.title}' 영상 산출물이 아직 확인되지 않았습니다. 검토 단계에서 \`${artifactProbe.videoArtifactSpec.relativePath}\` (또는 legacy \`${artifactProbe.videoArtifactSpec.legacyRelativePath}\`) 확인 후 승인해야 합니다.`,
                    ],
                    [
                      `Video artifact for '${task.title}' is not verified yet. In review stage, approval requires \`${artifactProbe.videoArtifactSpec.relativePath}\` (or legacy \`${artifactProbe.videoArtifactSpec.legacyRelativePath}\`).`,
                    ],
                    [
                      `'${task.title}' の動画成果物はまだ未確認です。レビュー段階で \`${artifactProbe.videoArtifactSpec.relativePath}\`（または legacy \`${artifactProbe.videoArtifactSpec.legacyRelativePath}\`）確認後に承認してください。`,
                    ],
                    [
                      `任务 '${task.title}' 的视频产物尚未验证。请在 Review 阶段确认 \`${artifactProbe.videoArtifactSpec.relativePath}\`（或兼容路径 \`${artifactProbe.videoArtifactSpec.legacyRelativePath}\`）后再审批。`,
                    ],
                  ),
                  resolveLang(task.description ?? task.title),
                ),
                taskId,
              );
            }
          }
        }
      }

      if (isReportDesignCheckpointTask(task)) {
        const parentTaskId = extractReportDesignParentTaskId(task);
        completeTaskWithoutReview(
          {
            id: taskId,
            title: task.title,
            description: task.description,
            department_id: task.department_id,
            source_task_id: task.source_task_id,
            assigned_agent_id: task.assigned_agent_id,
          },
          "Status → done (report design checkpoint completed; review meeting skipped)",
        );
        if (parentTaskId) {
          resumeReportAfterDesignCheckpoint(parentTaskId, taskId);
        }
        return;
      }

      if (isPresentationReportTask(task)) {
        const designReview = (readReportFlowValue(task.description, "design_review") ?? "pending").toLowerCase();
        if (designReview !== "done") {
          const started = startReportDesignCheckpoint({
            id: taskId,
            title: task.title,
            description: task.description,
            project_id: task.project_id,
            project_path: task.project_path,
            assigned_agent_id: task.assigned_agent_id,
          });
          if (started) return;
          const fallbackDesc = upsertReportFlowValue(
            upsertReportFlowValue(task.description, "design_review", "skipped"),
            "final_regen",
            "ready",
          );
          db.prepare("UPDATE tasks SET description = ?, updated_at = ? WHERE id = ?").run(
            fallbackDesc,
            nowMs(),
            taskId,
          );
        }

        completeTaskWithoutReview(
          {
            id: taskId,
            title: task.title,
            description: task.description,
            department_id: task.department_id,
            source_task_id: task.source_task_id,
            assigned_agent_id: task.assigned_agent_id,
          },
          "Status → done (report workflow: final PPT regenerated; second design confirmation skipped)",
        );
        return;
      }

      if (isReportRequestTask(task)) {
        completeTaskWithoutReview(
          {
            id: taskId,
            title: task.title,
            description: task.description,
            department_id: task.department_id,
            source_task_id: task.source_task_id,
            assigned_agent_id: task.assigned_agent_id,
          },
          "Status → done (report workflow: review meeting skipped for documentation/report task)",
        );
        return;
      }
    }

    if (finalExitCode === 0) {
      // ── SUCCESS: Move to 'review' for team leader check ──
      db.prepare("UPDATE tasks SET status = 'review', updated_at = ? WHERE id = ?").run(t, taskId);

      appendTaskLog(taskId, "system", "Status → review (team leader review pending)");

      const updatedTask = db.prepare("SELECT * FROM tasks WHERE id = ?").get(taskId);
      broadcast("task_update", updatedTask);

      // Auto-resync org knowledge when a task completes (picks up SKILL.md/knowledge file changes)
      try {
        const orgRoot = (db.prepare("SELECT value FROM settings WHERE key = 'org_root'").get() as { value: string } | undefined)?.value
        if (orgRoot) {
          import('../../org/initializer.js').then(({ initializeOrgRoot }) => {
            initializeOrgRoot(orgRoot, db).catch(() => {/* non-fatal */})
          })
        }
      } catch { /* non-fatal */ }

      if (task) {
        notifyTaskStatus(taskId, task.title, "review", resolveLang(task.description ?? task.title));
        notifyDiscordStep(
          { type: "task_review", agentId: task.assigned_agent_id ?? "", taskTitle: task.title, taskId },
          db,
        );
      }

      // Collaboration child tasks should wait in review until parent consolidation meeting.
      // Queue continuation is still triggered so sequential delegation does not stall.
      if (task?.source_task_id) {
        reconcileDelegatedSubtasksAfterRun(taskId, 0);
        const sourceLang = resolveLang(task.description ?? task.title);
        appendTaskLog(
          taskId,
          "system",
          "Status → review (delegated collaboration task waiting for parent consolidation)",
        );
        notifyCeo(
          pickL(
            l(
              [
                `'${task.title}' 협업 하위 태스크가 Review 대기 상태로 전환되었습니다. 상위 업무의 전체 취합 회의에서 일괄 검토/머지합니다.`,
              ],
              [
                `'${task.title}' collaboration child task is now waiting in Review. It will be consolidated in the parent task's single review/merge meeting.`,
              ],
              [
                `'${task.title}' の協業子タスクはReview待機に入りました。上位タスクの一括レビュー/マージ会議で統合処理します。`,
              ],
              [`'${task.title}' 协作子任务已进入 Review 等待。将在上级任务的一次性评审/合并会议中统一处理。`],
            ),
            sourceLang,
          ),
          taskId,
        );

        const nextDelay = 800 + Math.random() * 600;
        const nextCallback = crossDeptNextCallbacks.get(taskId);
        if (nextCallback) {
          crossDeptNextCallbacks.delete(taskId);
          setTimeout(nextCallback, nextDelay);
        } else {
          recoverCrossDeptQueueAfterMissingCallback(taskId);
        }
        const subtaskNext = subtaskDelegationCallbacks.get(taskId);
        if (subtaskNext) {
          subtaskDelegationCallbacks.delete(taskId);
          setTimeout(subtaskNext, nextDelay);
        }
        return;
      }

      // Notify: task entering review
      if (task) {
        const lang = resolveLang(task.description ?? task.title);
        const leader = findTeamLeader(task.department_id);
        const leaderName = leader
          ? getAgentDisplayName(leader, lang)
          : pickL(l(["팀장"], ["Team Lead"], ["チームリーダー"], ["组长"]), lang);
        notifyCeo(
          pickL(
            l(
              [`${leaderName}이(가) '${task.title}' 결과를 검토 중입니다.`],
              [`${leaderName} is reviewing the result for '${task.title}'.`],
              [`${leaderName}が '${task.title}' の成果をレビュー中です。`],
              [`${leaderName} 正在审核 '${task.title}' 的结果。`],
            ),
            lang,
          ),
          taskId,
        );
      }

      // Schedule team leader review message (2-3s delay)
      setTimeout(() => {
        if (!task) return;
        const leader = findTeamLeader(task.department_id);
        if (!leader) {
          // No team leader — auto-approve
          finishReview(taskId, task.title);
          return;
        }

        // Read the task result and pretty-parse it for the report
        let reportBody = "";
        try {
          const logFile = path.join(logsDir, `${taskId}.log`);
          if (fs.existsSync(logFile)) {
            const raw = fs.readFileSync(logFile, "utf8");
            const pretty = prettyStreamJson(raw);
            reportBody = pretty.trim();
          }
        } catch {
          /* ignore */
        }

        // If worktree exists, include diff summary in the report
        const wtInfo = taskWorktrees.get(taskId);
        let diffSummary = "";
        if (wtInfo) {
          diffSummary = getWorktreeDiffSummary(wtInfo.projectPath, taskId);
          if (hasVisibleDiffSummary(diffSummary)) {
            appendTaskLog(taskId, "system", `Worktree diff summary:\n${diffSummary}`);
          }
        }

        // Team leader sends completion report with actual result content + diff
        const reportLang = resolveLang(task.description ?? task.title);
        const subtaskProgress = formatTaskSubtaskProgressSummary(taskId, reportLang);
        const defaultResult = pickL(
          l(
            ["작업이 성공적으로 마무리되었습니다."],
            ["The work has been finished successfully."],
            ["作業は正常に完了しました。"],
            ["任务已成功结束。"],
          ),
          reportLang,
        );
        const reportContent = buildStructuredCompletionReport({
          title: task.title,
          lang: reportLang,
          resultBody: reportBody || defaultResult,
          diffSummary,
          branchName: wtInfo?.branchName,
          subtaskProgress,
        });

        sendAgentMessage(leader, reportContent, "report", "all", null, taskId);

        // After another 2-3s: team leader approves → move to done
        setTimeout(() => {
          finishReview(taskId, task.title);
        }, 2500);
      }, 2500);
    } else {
      // ── FAILURE: Reset to inbox, team leader reports failure ──
      db.prepare("UPDATE tasks SET status = 'inbox', updated_at = ? WHERE id = ?").run(t, taskId);

      if (task?.source_task_id) {
        reconcileDelegatedSubtasksAfterRun(taskId, finalExitCode);
      }

      const updatedTask = db.prepare("SELECT * FROM tasks WHERE id = ?").get(taskId);
      broadcast("task_update", updatedTask);

      // Clean up worktree on failure — failed work shouldn't persist
      const failWtInfo = taskWorktrees.get(taskId);
      if (failWtInfo) {
        cleanupWorktree(failWtInfo.projectPath, taskId);
        appendTaskLog(taskId, "system", "Worktree cleaned up (task failed)");
      }

      if (task) {
        const leader = findTeamLeader(task.department_id);
        if (leader) {
          setTimeout(() => {
            // Read error output for failure report
            let errorBody = "";
            try {
              const logFile = path.join(logsDir, `${taskId}.log`);
              if (fs.existsSync(logFile)) {
                const raw = fs.readFileSync(logFile, "utf8");
                const pretty = prettyStreamJson(raw);
                errorBody = pretty.trim();
              }
            } catch {
              /* ignore */
            }

            const failLang = resolveLang(task.description ?? task.title);
            const fallbackError = pickL(
              l(
                ["오류 로그를 확인해주세요."],
                ["Please inspect the error log."],
                ["エラーログを確認してください。"],
                ["请检查错误日志。"],
              ),
              failLang,
            );
            const failContent = buildStructuredFailureReport({
              title: task.title,
              lang: failLang,
              exitCode: finalExitCode,
              errorBody: errorBody || fallbackError,
            });

            sendAgentMessage(leader, failContent, "report", "all", null, taskId);
          }, 1500);
        }
        const failLang = resolveLang(task.description ?? task.title);
        notifyCeo(
          pickL(
            l(
              [`'${task.title}' 작업 실패 (exit code: ${finalExitCode}).`],
              [`Task '${task.title}' failed (exit code: ${finalExitCode}).`],
              [`'${task.title}' のタスクが失敗しました (exit code: ${finalExitCode})。`],
              [`任务 '${task.title}' 失败（exit code: ${finalExitCode}）。`],
            ),
            failLang,
          ),
          taskId,
        );
        try {
          createNotificationService(db, broadcast).createNotification({
            type: "task_failed",
            title: `Task failed: ${task.title}`,
            body: `Exit code ${finalExitCode}. Reassign the agent or revise the task.`,
            task_id: taskId,
            agent_id: task.assigned_agent_id ?? undefined,
          });
        } catch {
          /* non-fatal */
        }
        notifyDiscordStep(
          { type: "task_failed", taskTitle: task.title, taskId, error: `Exit code ${finalExitCode}` },
          db,
        );
      }

      // Even on failure, trigger next cross-dept cooperation so the queue doesn't stall
      const nextCallback = crossDeptNextCallbacks.get(taskId);
      if (nextCallback) {
        crossDeptNextCallbacks.delete(taskId);
        setTimeout(nextCallback, 3000);
      }

      // Even on failure, trigger next subtask delegation so the queue doesn't stall
      const subtaskNext = subtaskDelegationCallbacks.get(taskId);
      if (subtaskNext) {
        subtaskDelegationCallbacks.delete(taskId);
        setTimeout(subtaskNext, 3000);
      }
    }
  }

  return {
    handleTaskRunComplete,
  };
}
