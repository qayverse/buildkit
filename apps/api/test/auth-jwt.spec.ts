import { UnauthorizedException } from "@nestjs/common";
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  type JWK,
  SignJWT,
} from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { SupabaseJwtVerifier } from "../src/auth/supabase-jwt.verifier";

const ISSUER = "https://example-project.supabase.co/auth/v1";
const AUDIENCE = "authenticated";
const USER_UUID = "11111111-1111-4111-8111-111111111111";

type SigningKey = Awaited<ReturnType<typeof generateKeyPair>>["privateKey"];

describe("SupabaseJwtVerifier", () => {
  let privateKey: SigningKey;
  let otherPrivateKey: SigningKey;
  let verifier: SupabaseJwtVerifier;

  beforeAll(async () => {
    const primary = await generateKeyPair("ES256");
    privateKey = primary.privateKey;
    const publicJwk: JWK = await exportJWK(primary.publicKey);
    publicJwk.kid = "primary-key";
    publicJwk.alg = "ES256";
    publicJwk.use = "sig";

    const secondary = await generateKeyPair("ES256");
    otherPrivateKey = secondary.privateKey;

    const jwks = createLocalJWKSet({ keys: [publicJwk] });
    verifier = new SupabaseJwtVerifier({
      config: {
        issuer: ISSUER,
        audience: AUDIENCE,
        jwksUri: `${ISSUER}/.well-known/jwks.json`,
      },
      getKey: jwks,
    });
  });

  it("verifies a valid ES256 Supabase access token", async () => {
    const token = await new SignJWT({ email: "owner@example.com" })
      .setProtectedHeader({ alg: "ES256", kid: "primary-key" })
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setSubject(USER_UUID)
      .setIssuedAt()
      .setExpirationTime("10m")
      .sign(privateKey);

    const principal = await verifier.verifyAccessToken(token);
    expect(principal.userId).toBe(USER_UUID);
    expect(principal.email).toBe("owner@example.com");
    expect(typeof principal.expiresAt).toBe("string");
  });

  it("rejects expired tokens", async () => {
    const token = await new SignJWT({ email: "owner@example.com" })
      .setProtectedHeader({ alg: "ES256", kid: "primary-key" })
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setSubject(USER_UUID)
      .setIssuedAt(Math.floor(Date.now() / 1000) - 600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(privateKey);

    await expect(verifier.verifyAccessToken(token)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it("rejects tokens from a wrong Supabase project issuer", async () => {
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: "ES256", kid: "primary-key" })
      .setIssuer("https://other-project.supabase.co/auth/v1")
      .setAudience(AUDIENCE)
      .setSubject(USER_UUID)
      .setIssuedAt()
      .setExpirationTime("10m")
      .sign(privateKey);

    await expect(verifier.verifyAccessToken(token)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it("rejects tokens with wrong audience", async () => {
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: "ES256", kid: "primary-key" })
      .setIssuer(ISSUER)
      .setAudience("anon")
      .setSubject(USER_UUID)
      .setIssuedAt()
      .setExpirationTime("10m")
      .sign(privateKey);

    await expect(verifier.verifyAccessToken(token)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it("rejects tokens signed by an untrusted key", async () => {
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: "ES256", kid: "primary-key" })
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setSubject(USER_UUID)
      .setIssuedAt()
      .setExpirationTime("10m")
      .sign(otherPrivateKey);

    await expect(verifier.verifyAccessToken(token)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it("rejects tokens with non-UUID subject", async () => {
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: "ES256", kid: "primary-key" })
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setSubject("not-a-uuid")
      .setIssuedAt()
      .setExpirationTime("10m")
      .sign(privateKey);

    await expect(verifier.verifyAccessToken(token)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it("rejects malformed tokens", async () => {
    await expect(verifier.verifyAccessToken("not.a.jwt")).rejects.toThrow(
      UnauthorizedException,
    );
  });
  it("uses only the verified signed aal claim for MFA assurance", async () => {
    for (const [claims, expected] of [
      [{ aal: "aal2" }, "aal2"],
      [{ aal: "aal1", user_metadata: { aal: "aal2" } }, "aal1"],
      [{}, "aal1"],
    ] as const) {
      const token = await new SignJWT(claims)
        .setProtectedHeader({ alg: "ES256", kid: "primary-key" })
        .setIssuer(ISSUER)
        .setAudience(AUDIENCE)
        .setSubject(USER_UUID)
        .setIssuedAt()
        .setExpirationTime("10m")
        .sign(privateKey);
      expect((await verifier.verifyAccessToken(token)).assuranceLevel).toBe(
        expected,
      );
    }
  });
});
