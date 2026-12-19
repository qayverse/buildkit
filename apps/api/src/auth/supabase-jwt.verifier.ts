import { Injectable, Optional, UnauthorizedException } from "@nestjs/common";
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { UuidSchema } from "../common/contracts";
import {
  type AuthenticatedPrincipal,
  loadSupabaseAuthConfig,
  type SupabaseAuthConfig,
} from "./auth.types";

export const ALLOWED_JWT_ALGORITHMS = ["ES256", "RS256"] as const;

export interface JwtVerifierOptions {
  config?: SupabaseAuthConfig;
  getKey?: JWTVerifyGetKey;
}

@Injectable()
export class SupabaseJwtVerifier {
  private readonly config: SupabaseAuthConfig;
  private remoteJwks: JWTVerifyGetKey | null = null;
  private readonly injectedGetKey?: JWTVerifyGetKey;

  constructor(@Optional() options?: JwtVerifierOptions) {
    this.config = options?.config ?? loadSupabaseAuthConfig();
    this.injectedGetKey = options?.getKey;
  }

  private resolveKeySet(): JWTVerifyGetKey {
    if (this.injectedGetKey) {
      return this.injectedGetKey;
    }

    if (!this.config.jwksUri || !this.config.issuer) {
      throw new UnauthorizedException({
        code: "AUTH_NOT_CONFIGURED",
        message: "Token verification is not configured",
      });
    }

    if (!this.remoteJwks) {
      this.remoteJwks = createRemoteJWKSet(new URL(this.config.jwksUri));
    }

    return this.remoteJwks;
  }

  async verifyAccessToken(token: string): Promise<AuthenticatedPrincipal> {
    if (!token || token.trim().length === 0) {
      throw new UnauthorizedException({
        code: "UNAUTHORIZED",
        message: "Missing access token",
      });
    }

    if (!this.config.issuer || !this.config.audience) {
      throw new UnauthorizedException({
        code: "AUTH_NOT_CONFIGURED",
        message: "Token verification is not configured",
      });
    }

    try {
      const keySet = this.resolveKeySet();
      const { payload } = await jwtVerify(token, keySet, {
        issuer: this.config.issuer,
        audience: this.config.audience,
        algorithms: [...ALLOWED_JWT_ALGORITHMS],
      });

      const subResult = UuidSchema.safeParse(payload.sub);
      if (!subResult.success || typeof payload.exp !== "number") {
        throw new UnauthorizedException({
          code: "INVALID_TOKEN",
          message: "Invalid token claims",
        });
      }

      const email =
        typeof payload.email === "string" && payload.email.length > 0
          ? payload.email
          : null;

      return {
        assuranceLevel: payload.aal === "aal2" ? "aal2" : "aal1",
        userId: subResult.data,
        email,
        expiresAt: new Date(payload.exp * 1000).toISOString(),
        issuedAt: typeof payload.iat === "number" ? payload.iat : null,
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException({
        code: "INVALID_TOKEN",
        message: "Invalid or expired access token",
      });
    }
  }
}
