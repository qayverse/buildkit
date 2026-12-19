import { isStudioOrigin } from "../../../auth/server";
import { provider } from "../../../auth/server";
import { reply, resolveAccessToken } from "../../workspaces/session";
import { readWorkspaceBody } from "../../workspaces/transport";
export async function POST(request: Request) {
  const session = await resolveAccessToken();
  if ("error" in session) return session.error;
  if (!isStudioOrigin(request.headers.get("origin"), session.config.studio))
    return reply({}, 403);
  const body = await readWorkspaceBody(request, 256);
  if ("error" in body) return body.error;
  if (typeof body.value.code !== "string" || !/^\d{6}$/.test(body.value.code))
    return reply({ message: "Enter the six-digit authenticator code." }, 400);
  try {
    const { auth } = await provider(session.config);
    const factors = await auth.mfa.listFactors();
    const factor = factors.data?.totp.find(
      (item) => item.status === "verified",
    );
    if (!factor)
      return reply(
        {
          message:
            "An enrolled authenticator is required. Contact your platform operator.",
        },
        403,
      );
    const result = await auth.mfa.challengeAndVerify({
      factorId: factor.id,
      code: body.value.code,
    });
    if (result.error)
      return reply(
        {
          message:
            "Code could not be verified. Use a fresh code and try again.",
        },
        result.error.status === 429 ? 429 : 400,
      );
    return reply({ verified: true });
  } catch {
    return reply(
      { message: "Account verification is temporarily unavailable." },
      503,
    );
  }
}
