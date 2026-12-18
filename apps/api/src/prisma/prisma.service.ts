import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";
import type { Prisma } from "@prisma/client";
import { AsyncLocalStorage } from "node:async_hooks";
import { databaseIdentity, emptyIdentity } from "./database-context";

@Injectable()
export class PrismaService
  extends PrismaClient<Prisma.PrismaClientOptions, "query">
  implements OnModuleInit, OnModuleDestroy
{
  private readonly transactions =
    new AsyncLocalStorage<Prisma.TransactionClient>();

  constructor() {
    super({
      log:
        process.env.PRISMA_QUERY_METRICS === "true"
          ? [{ emit: "event", level: "query" }]
          : [],
    });
    const delegates = new Map<string, unknown>();
    return new Proxy(this, {
      get: (target, property) => {
        if (property === "$transaction")
          return async <T>(
            callback: (tx: Prisma.TransactionClient) => Promise<T>,
          ) => {
            if (typeof callback !== "function")
              throw Error(
                "Use an interactive transaction for database context",
              );
            return target.scoped(callback);
          };
        const original: unknown = Reflect.get(target, property, target);
        if (
          typeof property !== "string" ||
          property.startsWith("$") ||
          !original ||
          typeof original !== "object" ||
          !("findMany" in original)
        ) {
          return typeof original === "function"
            ? original.bind(target)
            : original;
        }
        if (!delegates.has(property))
          delegates.set(
            property,
            new Proxy(original, {
              get:
                (_delegate, operation: string) =>
                (...args: unknown[]) =>
                  target.scoped(async (tx) => {
                    const delegate = Reflect.get(tx, property) as Record<
                      string,
                      (...values: unknown[]) => Promise<unknown>
                    >;
                    const execute = delegate[operation];
                    if (!execute) throw Error("Unsupported database operation");
                    return execute(...args);
                  }),
            }),
          );
        return delegates.get(property);
      },
    });
  }

  private async scoped<T>(
    callback: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    const current = this.transactions.getStore();
    if (current) return callback(current);
    const identity = databaseIdentity.getStore() ?? emptyIdentity();
    return super.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.user_id', ${identity.userId}, true), set_config('app.workspace_id', ${identity.workspaceId}, true), set_config('app.public_slug', ${identity.publicSlug}, true), set_config('app.token_hash', ${identity.tokenHash}, true), set_config('app.idempotency_key', ${identity.idempotencyKey}, true), set_config('app.billing_allow_fixtures', ${process.env.NODE_ENV === "production" ? "false" : "true"}, true)`;
        return this.transactions.run(tx, () => callback(tx));
      },
      { maxWait: 3000, timeout: 10000 },
    );
  }
  async onModuleInit(): Promise<void> {
    if (
      process.env.DATABASE_URL &&
      process.env.PRISMA_SKIP_CONNECT !== "true"
    ) {
      await this.$connect();
      const roles = await this.$queryRaw<
        { unsafe: boolean }[]
      >`SELECT (r.rolsuper OR r.rolbypassrls OR EXISTS (SELECT 1 FROM pg_tables t WHERE t.schemaname='public' AND t.tableowner=current_user)) AS unsafe FROM pg_roles r WHERE r.rolname=current_user`;
      if (!roles[0] || roles[0].unsafe) {
        await this.$disconnect();
        throw Error(
          "DATABASE_URL must use a non-owner, non-superuser role without BYPASSRLS",
        );
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
