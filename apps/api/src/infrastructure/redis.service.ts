import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { Redis } from "ioredis";

@Injectable()
export class RedisService implements OnModuleDestroy {
  readonly client: Redis | null;
  private connecting: Promise<unknown> | null = null;
  constructor() {
    this.client = process.env.REDIS_URL
      ? new Redis(process.env.REDIS_URL, {
          lazyConnect: true,
          connectTimeout: 1500,
          commandTimeout: 1500,
          maxRetriesPerRequest: 1,
          enableOfflineQueue: false,
          retryStrategy: () => null,
        })
      : null;
    this.client?.on("error", () => {
      /* Callers return a bounded unavailable response. */
    });
  }
  async ready(): Promise<Redis> {
    if (!this.client) throw Error("Redis is not configured");
    if (this.client.status === "wait" || this.client.status === "end") {
      this.connecting ??= this.client.connect().finally(() => {
        this.connecting = null;
      });
    }
    if (this.connecting) await this.connecting;
    if (this.client.status !== "ready") throw Error("Redis is unavailable");
    return this.client;
  }
  async onModuleDestroy(): Promise<void> {
    this.client?.disconnect();
  }
}
