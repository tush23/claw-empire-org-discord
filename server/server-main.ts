import fs from "node:fs";
import path from "node:path";
import express from "express";
import { WebSocketServer, WebSocket } from "ws";
import type { BaseRuntimeContext, RuntimeContext } from "./types/runtime-context.ts";

import { DIST_DIR, IS_PRODUCTION } from "./config/runtime.ts";
import {
  IN_PROGRESS_ORPHAN_GRACE_MS,
  IN_PROGRESS_ORPHAN_SWEEP_MS,
  SQLITE_BUSY_RETRY_BASE_DELAY_MS,
  SQLITE_BUSY_RETRY_JITTER_MS,
  SQLITE_BUSY_RETRY_MAX_ATTEMPTS,
  SQLITE_BUSY_RETRY_MAX_DELAY_MS,
  SUBTASK_DELEGATION_SWEEP_MS,
  initializeDatabaseRuntime,
} from "./db/runtime.ts";
import {
  installSecurityMiddleware,
  isIncomingMessageAuthenticated,
  isIncomingMessageSessionAuthenticated,
  isIncomingMessageOriginTrusted,
} from "./security/auth.ts";
import { assertRuntimeFunctionsResolved, createDeferredRuntimeProxy } from "./modules/deferred-runtime.ts";
import { ROUTE_RUNTIME_HELPER_KEYS } from "./modules/runtime-helper-keys.ts";
import { startLifecycle } from "./modules/lifecycle.ts";
import { registerApiRoutes } from "./modules/routes.ts";
import { initializeWorkflow } from "./modules/workflow.ts";
import {
  notifyTaskStatus,
  sendMessengerReaction,
  sendMessengerSessionReaction,
} from "./gateway/client.ts";
import {
  createReadSettingString,
  createRunInTransaction,
  firstQueryValue,
  nowMs,
  sleepMs,
} from "./modules/bootstrap/helpers.ts";
import {
  createMessageIdempotencyTools,
  IdempotencyConflictError,
  StorageBusyError,
} from "./modules/bootstrap/message-idempotency.ts";
import { createSecurityAuditTools } from "./modules/bootstrap/security-audit.ts";
import { applyBaseSchema } from "./modules/bootstrap/schema/base-schema.ts";
import { initializeOAuthRuntime } from "./modules/bootstrap/schema/oauth-runtime.ts";
import { applyTaskSchemaMigrations } from "./modules/bootstrap/schema/task-schema-migrations.ts";
import { applyOrgAuditSchema } from "./modules/bootstrap/schema/org-audit-schema.ts";
import { applyDeptToolsSchema } from "./modules/bootstrap/schema/dept-tools-schema.ts";
import { applyDefaultSeeds } from "./modules/bootstrap/schema/seeds.ts";
import { createPersistenceService } from "./modules/services/persistence.ts";

// Multi-User / Multi-Org Support
import { metaDb } from "./db/meta.ts";
import { runLegacyMigration } from "./db/migrate-legacy.ts";
import { createRequestDbProxy } from "./db/request-db-proxy.ts";
import { registerAuthRoutes } from "./modules/routes/auth-routes.ts";
import { registerOrgsRoutes } from "./modules/routes/orgs-routes.ts";

export type { TaskCreationAuditInput } from "./modules/bootstrap/security-audit.ts";

const app = express();
installSecurityMiddleware(app, { metaDb });

const { dbPath, db: fallbackDb, logsDir } = initializeDatabaseRuntime();

// Multi-tenant migration and proxy
runLegacyMigration(metaDb);
const db = createRequestDbProxy(fallbackDb);

const serverLogStream = fs.createWriteStream(path.join(logsDir, "server.log"), { flags: "a" });
const originalConsoleLog = console.log;
const originalConsoleInfo = console.info;
const originalConsoleWarn = console.warn;
const originalConsoleError = console.error;

function formatConsoleArgs(args: any[]) {
  return args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" ");
}

console.log = function (...args) {
  serverLogStream.write(`[LOG] ${new Date().toISOString()} ${formatConsoleArgs(args)}\n`);
  originalConsoleLog.apply(console, args as any);
};
console.info = function (...args) {
  serverLogStream.write(`[INFO] ${new Date().toISOString()} ${formatConsoleArgs(args)}\n`);
  originalConsoleInfo.apply(console, args as any);
};
console.warn = function (...args) {
  serverLogStream.write(`[WARN] ${new Date().toISOString()} ${formatConsoleArgs(args)}\n`);
  originalConsoleWarn.apply(console, args as any);
};
console.error = function (...args) {
  serverLogStream.write(`[ERROR] ${new Date().toISOString()} ${formatConsoleArgs(args)}\n`);
  originalConsoleError.apply(console, args as any);
};

const distDir = DIST_DIR;
const isProduction = IS_PRODUCTION;

const runInTransaction = createRunInTransaction(db);
const readSettingString = createReadSettingString(db);

applyBaseSchema(db);
const oauthRuntime = initializeOAuthRuntime({ db, nowMs, runInTransaction });
applyTaskSchemaMigrations(db);
applyOrgAuditSchema(db);
applyDeptToolsSchema(db);
applyDefaultSeeds(db);

const messageIdempotency = createMessageIdempotencyTools({
  db,
  nowMs,
  sleepMs,
  SQLITE_BUSY_RETRY_BASE_DELAY_MS,
  SQLITE_BUSY_RETRY_JITTER_MS,
  SQLITE_BUSY_RETRY_MAX_ATTEMPTS,
  SQLITE_BUSY_RETRY_MAX_DELAY_MS,
});

const securityAudit = createSecurityAuditTools({
  db,
  logsDir,
  nowMs,
  withSqliteBusyRetry: messageIdempotency.withSqliteBusyRetry,
});

const runtimeContext: Record<string, any> & BaseRuntimeContext = {
  app,
  db,
  metaDb,
  dbPath,
  logsDir,
  distDir,
  isProduction,
  nowMs,
  runInTransaction,
  firstQueryValue,
  readSettingString,

  IN_PROGRESS_ORPHAN_GRACE_MS,
  IN_PROGRESS_ORPHAN_SWEEP_MS,
  SUBTASK_DELEGATION_SWEEP_MS,

  ensureOAuthActiveAccount: oauthRuntime.ensureOAuthActiveAccount,
  getActiveOAuthAccountIds: oauthRuntime.getActiveOAuthAccountIds,
  setActiveOAuthAccount: oauthRuntime.setActiveOAuthAccount,
  setOAuthActiveAccounts: oauthRuntime.setOAuthActiveAccounts,
  removeActiveOAuthAccount: oauthRuntime.removeActiveOAuthAccount,
  oauthProviderPrefix: oauthRuntime.oauthProviderPrefix,
  normalizeOAuthProvider: oauthRuntime.normalizeOAuthProvider,
  getNextOAuthLabel: oauthRuntime.getNextOAuthLabel,
  isIncomingMessageAuthenticated,
  isIncomingMessageSessionAuthenticated: (req: any) => isIncomingMessageSessionAuthenticated(req, metaDb),
  isIncomingMessageOriginTrusted,

  IdempotencyConflictError,
  StorageBusyError,
  insertMessageWithIdempotency: messageIdempotency.insertMessageWithIdempotency,
  resolveMessageIdempotencyKey: messageIdempotency.resolveMessageIdempotencyKey,
  withSqliteBusyRetry: messageIdempotency.withSqliteBusyRetry,
  recordMessageIngressAuditOr503: securityAudit.recordMessageIngressAuditOr503,
  recordAcceptedIngressAuditOrRollback: securityAudit.recordAcceptedIngressAuditOrRollback,
  recordTaskCreationAudit: securityAudit.recordTaskCreationAudit,
  setTaskCreationAuditCompletion: securityAudit.setTaskCreationAuditCompletion,
  notifyTaskStatus,
  sendMessengerReaction,
  sendMessengerSessionReaction,

  WebSocket,
  WebSocketServer,
  express,

  DEPT_KEYWORDS: {},
  marketingToolRegistry: new Map(),
  deptToolRegistry: new Map(),
  persistenceService: createPersistenceService(db),
};

const runtimeProxy = createDeferredRuntimeProxy(runtimeContext);

Object.assign(runtimeContext, initializeWorkflow(runtimeProxy as RuntimeContext));
Object.assign(runtimeContext, registerApiRoutes(runtimeContext as RuntimeContext));

// Register New Auth/Org Routes
registerAuthRoutes(runtimeContext as RuntimeContext);
registerOrgsRoutes(runtimeContext as RuntimeContext);

assertRuntimeFunctionsResolved(runtimeContext, ROUTE_RUNTIME_HELPER_KEYS, "route helper wiring");

startLifecycle(runtimeContext as RuntimeContext);
