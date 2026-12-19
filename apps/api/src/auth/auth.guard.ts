import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request } from "express";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedPrincipal } from "./auth.types";
import { SupabaseJwtVerifier } from "./supabase-jwt.verifier";
import { databaseIdentity } from "../prisma/database-context";

export interface AuthenticatedRequest extends Request {
  auth?: AuthenticatedPrincipal;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(SupabaseJwtVerifier)
    private readonly jwtVerifier: SupabaseJwtVerifier,
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authHeader = request.header("authorization");

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new UnauthorizedException({
        code: "UNAUTHORIZED",
        message: "Missing bearer token",
      });
    }

    const token = authHeader.slice("Bearer ".length).trim();
    const principal = await this.jwtVerifier.verifyAccessToken(token);
    const database = databaseIdentity.getStore();
    if (database) database.userId = principal.userId;

    const existingUser = await this.prisma.user.findUnique({
      where: { id: principal.userId },
      select: { id: true, disabledAt: true, email: true },
    });

    if (existingUser?.disabledAt) {
      throw new UnauthorizedException({
        code: "USER_DISABLED",
        message: "User account is disabled",
      });
    }

    const verifiedEmail = principal.email?.toLowerCase() ?? null;
    if (!existingUser || existingUser.email !== verifiedEmail)
      await this.prisma.user.upsert({
        where: { id: principal.userId },
        create: { id: principal.userId, email: verifiedEmail },
        update: { email: verifiedEmail },
      });
    request.auth = principal;
    return true;
  }
}
