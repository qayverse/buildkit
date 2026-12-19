import { createServer, type Server } from "node:http";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, it, expect, vi } from "vitest";
import { PrivateUploadStore } from "../src/authoring/private-upload.store";
import { supabaseHeaders } from "../src/infrastructure/supabase-headers";
describe("BE-15 Supabase key HTTP compatibility", () => {
  let server: Server, base: string;
  const calls: {
    method: string;
    key: string | undefined;
    authorization: string | undefined;
  }[] = [];
  const nativeFetch = globalThis.fetch;
  let missingCode: string | null = null;
  const key = `workspaces/${randomUUID()}/rate-cards/${randomUUID()}/${randomUUID()}`;
  beforeAll(async () => {
    server = createServer(async (req, res) => {
      for await (const _part of req) {
        void _part;
      }
      calls.push({
        method: req.method ?? "GET",
        key:
          typeof req.headers.apikey === "string"
            ? req.headers.apikey
            : undefined,
        authorization: req.headers.authorization,
      });
      if (missingCode) {
        res.statusCode = 400;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ statusCode: "404", code: missingCode }));
        return;
      }
      if (req.method === "HEAD") {
        res.end();
        return;
      }
      if (req.method === "GET") {
        res.end("actual private source");
        return;
      }
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          url: "/object/upload/sign/buildkit-private/" + key + "?token=fixture",
        }),
      );
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const address = server.address();
    if (!address || typeof address === "string") throw Error();
    base = "http://127.0.0.1:" + address.port;
    vi.stubEnv("STORAGE_DRIVER", "supabase");
    vi.stubEnv("SUPABASE_URL", "https://storage-fixture.invalid");
    vi.stubEnv("SUPABASE_STORAGE_BUCKET", "buildkit-private");
    vi.stubGlobal(
      "fetch",
      (
        input: Parameters<typeof fetch>[0],
        init: Parameters<typeof fetch>[1],
      ) => {
        const url = new URL(String(input));
        if (url.origin !== "https://storage-fixture.invalid")
          throw Error("Unexpected host");
        return nativeFetch(base + url.pathname + url.search, init);
      },
    );
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
  it("sends new secret keys as apikey for signed upload/read/head/delete over actual HTTP", async () => {
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_fixture_only");
    const store = new PrivateUploadStore();
    expect(await store.uploadUrl(key, randomUUID(), randomUUID())).toContain(
      "/storage/v1/object/upload/sign/",
    );
    expect((await store.read(key)).toString()).toBe("actual private source");
    expect(await store.exists(key)).toBe(true);
    await store.remove(key);
    expect(calls.map((call) => call.method)).toEqual([
      "POST",
      "GET",
      "HEAD",
      "DELETE",
    ]);
    for (const call of calls) {
      expect(call.key).toBe("sb_secret_fixture_only");
      expect(call.authorization).toBeUndefined();
    }
  });
  it("retains legacy JWT compatibility without changing privileged key exposure", () => {
    expect(supabaseHeaders("legacy-fixture-jwt")).toEqual({
      apikey: "legacy-fixture-jwt",
      Authorization: "Bearer legacy-fixture-jwt",
    });
  });
  it.each(["NoSuchKey", "InvalidJWT", "NoSuchBucket"])(
    "only treats the confirmed hosted NoSuchKey error as absent: %s",
    async (code) => {
      missingCode = code;
      try {
        const check = new PrivateUploadStore().exists(key);
        if (code === "NoSuchKey") await expect(check).resolves.toBe(false);
        else
          await expect(check).rejects.toThrow("Private storage is unavailable");
      } finally {
        missingCode = null;
      }
    },
  );
});
