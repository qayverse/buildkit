import { AsyncLocalStorage } from "node:async_hooks";

export interface DatabaseIdentity {
  userId: string;
  workspaceId: string;
  publicSlug: string;
  tokenHash: string;
  idempotencyKey: string;
}
export const databaseIdentity = new AsyncLocalStorage<DatabaseIdentity>();
export const emptyIdentity = (): DatabaseIdentity => ({
  userId: "",
  workspaceId: "",
  publicSlug: "",
  tokenHash: "",
  idempotencyKey: "",
});
