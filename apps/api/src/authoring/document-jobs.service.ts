import {
  Inject,
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  ServiceUnavailableException,
  ForbiddenException,
} from "@nestjs/common";
import { Queue, Worker } from "bullmq";
import { AuthoringService } from "./authoring.service";
import { PrismaService } from "../prisma/prisma.service";
import { redisConnection } from "../infrastructure/jobs.service";
import { databaseIdentity, emptyIdentity } from "../prisma/database-context";
import { UuidSchema } from "../common/contracts";
import type { TenantContext } from "../tenancy/tenant-context";
const QUEUE = "buildkit-documents";
@Injectable()
export class DocumentJobsService implements OnModuleInit, OnModuleDestroy {
  private queue: Queue | null = null;
  private worker: Worker | null = null;
  constructor(
    @Inject(AuthoringService) private readonly authoring: AuthoringService,
    @Inject(PrismaService) private readonly prisma: PrismaService,
  ) {}
  async enqueue(tenant: TenantContext, id: string) {
    const current = await this.authoring.getDocumentJob(tenant, id);
    if (current.extractedVersion) return current;
    if (current.status === "cancelled")
      throw new ForbiddenException("This upload was cancelled");
    try {
      this.queue ??= new Queue(QUEUE, {
        connection: redisConnection(),
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: "exponential", delay: 1000 },
          removeOnComplete: 100,
          removeOnFail: 100,
        },
      });
      await this.prisma.documentUploadJob.updateMany({
        where: {
          id,
          workspaceId: tenant.workspaceId,
          extractedVersionId: null,
          status: { not: "cancelled" },
        },
        data: { status: "queued", errorMessage: null },
      });
      const existing = await this.queue.getJob(id);
      if (existing && (await existing.getState()) === "failed")
        await existing.retry();
      else
        await this.queue.add(
          "extract",
          { id, userId: tenant.userId, workspaceId: tenant.workspaceId },
          { jobId: id },
        );
      return this.authoring.getDocumentJob(tenant, id);
    } catch {
      throw new ServiceUnavailableException(
        "Document processing is unavailable. Your upload is preserved for retry.",
      );
    }
  }
  onModuleInit() {
    if (process.env.DOCUMENT_WORKER_ENABLED !== "true") return;
    this.worker = new Worker(
      QUEUE,
      async (job) => {
        const { id, userId, workspaceId } = job.data as {
          id: string;
          userId: string;
          workspaceId: string;
        };
        for (const value of [id, userId, workspaceId]) UuidSchema.parse(value);
        return databaseIdentity.run(
          { ...emptyIdentity(), userId, workspaceId },
          async () => {
            const membership = await this.prisma.membership.findUnique({
              where: { workspaceId_userId: { workspaceId, userId } },
            });
            const workspace = await this.prisma.workspace.findUnique({
              where: { id: workspaceId },
            });
            const user = await this.prisma.user.findUnique({
              where: { id: userId },
            });
            if (
              !membership ||
              membership.status !== "active" ||
              !["owner", "admin", "editor"].includes(membership.role) ||
              workspace?.status !== "active" ||
              !user ||
              user.disabledAt
            )
              throw new ForbiddenException(
                "Document processing access was revoked",
              );
            const tenant: TenantContext = {
              workspaceId,
              userId,
              membershipId: membership.id,
              role: membership.role,
            };
            const current = await this.authoring.getDocumentJob(tenant, id);
            if (current.status === "cancelled") return { cancelled: true };
            await this.prisma.documentUploadJob.updateMany({
              where: {
                id,
                workspaceId,
                extractedVersionId: null,
                status: { not: "cancelled" },
              },
              data: { status: "processing", errorMessage: null },
            });
            try {
              return await this.authoring.processDocumentJob(tenant, id, {});
            } catch (error) {
              await this.prisma.documentUploadJob.updateMany({
                where: {
                  id,
                  workspaceId,
                  extractedVersionId: null,
                  status: { not: "cancelled" },
                },
                data: {
                  status: "failed",
                  errorMessage:
                    "Extraction failed. Review the document and retry or upload a CSV.",
                },
              });
              throw error;
            }
          },
        );
      },
      {
        connection: { ...redisConnection(), maxRetriesPerRequest: null },
        concurrency: 2,
        limiter: { max: 10, duration: 1000 },
      },
    );
    this.worker.on("error", () => {
      console.error(
        "Document queue connection failed; queued files remain available for retry",
      );
    });
  }
  async onModuleDestroy() {
    await this.worker?.close();
    await this.queue?.close();
  }
}
