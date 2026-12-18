import { randomUUID } from "node:crypto";
import { createHash } from "node:crypto";
import { databaseIdentity, emptyIdentity } from "../prisma/database-context";
import type { NextFunction, Request, Response } from "express";
import type { RequestWithId } from "./http-exception.filter";

const REQUEST_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

export function requestContextMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const incoming = req.header("x-request-id");
  const requestId =
    incoming && REQUEST_ID_PATTERN.test(incoming) ? incoming : randomUUID();

  (req as RequestWithId).requestId = requestId;
  res.setHeader("x-request-id", requestId);
  res.setHeader("Cache-Control","no-store");
  const identity = emptyIdentity();
  const idempotencyKey = req.header("idempotency-key");
  if (idempotencyKey && /^[A-Za-z0-9_-]{8,100}$/.test(idempotencyKey))
    identity.idempotencyKey = idempotencyKey;
  const workspace = req.path.match(/\/workspaces\/([0-9a-f-]{36})(?:\/|$)/i);
  if (workspace?.[1]) identity.workspaceId = workspace[1];
  const slug = req.path.match(/\/public\/widgets\/([^/]+)/);
  if (slug?.[1]) identity.publicSlug = slug[1];
  const token = req.path.match(
    /\/public\/(?:previews|client-approvals)\/([^/]+)/,
  );
  if (token?.[1])
    identity.tokenHash = createHash("sha256").update(token[1]).digest("hex");
  databaseIdentity.run(identity, next);
}
