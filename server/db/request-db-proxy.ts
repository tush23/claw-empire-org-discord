import { AsyncLocalStorage } from "node:async_hooks";
import type { DatabaseSync } from "node:sqlite";

/**
 * AsyncLocalStorage for organization-specific database context.
 * Injected by security middleware.
 */
export const requestDbStore = new AsyncLocalStorage<DatabaseSync>();

/**
 * Creates a Proxy for a DatabaseSync instance that dynamically routes
 * calls to the organization's database in the current AsyncLocalStorage
 * context, falling back to a default database if no context is found.
 */
export function createRequestDbProxy(fallback: DatabaseSync): DatabaseSync {
  return new Proxy(fallback, {
    get(target, prop, receiver) {
      const activeDb = requestDbStore.getStore() ?? target;
      const value = Reflect.get(activeDb, prop, activeDb);

      if (typeof value === "function") {
        return value.bind(activeDb);
      }

      return value;
    },
  }) as DatabaseSync;
}
