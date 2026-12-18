export interface AuthenticatedPrincipal {
  userId: string;
  email: string | null;
  expiresAt: string;
  issuedAt: number | null;
  assuranceLevel?: "aal1" | "aal2";
}

export interface SupabaseAuthConfig {
  issuer: string;
  audience: string;
  jwksUri: string;
}

export function loadSupabaseAuthConfig(): SupabaseAuthConfig {
  const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const issuer =
    process.env.SUPABASE_JWT_ISSUER?.replace(/\/+$/, "") ||
    (supabaseUrl ? `${supabaseUrl}/auth/v1` : "");
  const audience = process.env.SUPABASE_JWT_AUDIENCE || "authenticated";
  const jwksUri =
    process.env.SUPABASE_JWKS_URI ||
    (issuer ? `${issuer}/.well-known/jwks.json` : "");

  return {
    issuer,
    audience,
    jwksUri,
  };
}
