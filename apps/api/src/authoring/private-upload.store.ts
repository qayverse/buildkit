import { supabaseHeaders } from "../infrastructure/supabase-headers";
import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";
import { mkdir, readFile, writeFile, rm, stat } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
const MAX_BYTES = 10 * 1024 * 1024;
@Injectable()
export class PrivateUploadStore {
  private driver() {
    const driver =
      process.env.STORAGE_DRIVER ??
      (process.env.NODE_ENV === "production" ? "supabase" : "local");
    if (
      !["local", "supabase"].includes(driver) ||
      (driver === "local" && process.env.NODE_ENV === "production")
    )
      throw new ServiceUnavailableException(
        "Configure private Supabase storage before production",
      );
    return driver;
  }
  private local(key: string) {
    if (
      !/^workspaces\/[0-9a-f-]{36}\/rate-cards\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/.test(
        key,
      )
    )
      throw new BadRequestException("Invalid upload location");
    const root = resolve(
      process.env.LOCAL_UPLOAD_ROOT ?? "../../tmp/private-uploads",
    );
    const path = resolve(root, key);
    if (!path.startsWith(root + sep))
      throw new BadRequestException("Invalid upload location");
    return path;
  }
  private config() {
    const base = process.env.SUPABASE_URL,
      key = process.env.SUPABASE_SECRET_KEY,
      bucket = process.env.SUPABASE_STORAGE_BUCKET ?? "buildkit-private";
    if (
      !base ||
      !key ||
      !/^https:\/\//.test(base) ||
      !/^[a-z0-9-]{1,63}$/.test(bucket)
    )
      throw new ServiceUnavailableException(
        "Private storage is not configured",
      );
    return { base: base.replace(/\/$/, ""), key, bucket };
  }
  async uploadUrl(
    key: string,
    workspace: string,
    job: string,
  ): Promise<string> {
    if (this.driver() === "local") {
      this.local(key);
      return (
        (process.env.API_PUBLIC_URL ?? "http://127.0.0.1:3001") +
        "/api/v1/workspaces/" +
        workspace +
        "/rate-cards/jobs/" +
        job +
        "/content"
      );
    }
    const config = this.config();
    const path = "/storage/v1/object/upload/sign/" + config.bucket + "/" + key;
    try {
      const response = await fetch(config.base + path, {
        method: "POST",
        headers: {
          ...supabaseHeaders(config.key),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ upsert: false }),
        signal: AbortSignal.timeout(10000),
        redirect: "error",
      });
      if (!response.ok) throw Error();
      const payload = (await response.json()) as {
        url?: string;
        signedURL?: string;
      };
      const signed = payload.url ?? payload.signedURL;
      if (!signed || !signed.startsWith("/object/upload/sign/")) throw Error();
      return config.base + "/storage/v1" + signed;
    } catch {
      throw new ServiceUnavailableException("Private storage is unavailable");
    }
  }
  async put(key: string, bytes: Buffer) {
    if (this.driver() !== "local")
      throw new BadRequestException("Use the signed private storage URL");
    if (bytes.length < 1 || bytes.length > MAX_BYTES)
      throw new BadRequestException("Upload must be between 1 byte and 10 MB");
    const path = this.local(key);
    await mkdir(dirname(path), { recursive: true });
    try {
      await writeFile(path, bytes, { flag: "wx", mode: 0o600 });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      const previous = await readFile(path);
      if (!previous.equals(bytes))
        throw new BadRequestException("An upload already exists for this job");
    }
  }
  async read(key: string): Promise<Buffer> {
    if (this.driver() === "local") {
      try {
        const bytes = await readFile(this.local(key));
        if (bytes.length > MAX_BYTES) throw Error();
        return bytes;
      } catch {
        throw new BadRequestException("Upload the document before processing");
      }
    }
    const config = this.config();
    const response = await fetch(
      config.base +
        "/storage/v1/object/authenticated/" +
        config.bucket +
        "/" +
        key,
      {
        headers: {
          ...supabaseHeaders(config.key),
        },
        signal: AbortSignal.timeout(15000),
        redirect: "error",
      },
    );
    if (!response.ok || !response.body)
      throw new BadRequestException("The private upload could not be read");
    const chunks: Buffer[] = [];
    let size = 0;
    const reader = response.body.getReader();
    try {
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        size += part.value.length;
        if (size > MAX_BYTES)
          throw new BadRequestException("Upload exceeds 10 MB");
        chunks.push(Buffer.from(part.value));
      }
    } finally {
      await reader.cancel();
      reader.releaseLock();
    }
    return Buffer.concat(chunks);
  }
  async exists(key: string): Promise<boolean> {
    this.local(key);
    if (this.driver() === "local") {
      try {
        return (await stat(this.local(key))).isFile();
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
        throw error;
      }
    }
    const config = this.config();
    const response = await fetch(
      config.base +
        "/storage/v1/object/authenticated/" +
        config.bucket +
        "/" +
        key,
      {
        method: "HEAD",
        headers: {
          ...supabaseHeaders(config.key),
        },
        signal: AbortSignal.timeout(10000),
        redirect: "error",
      },
    );
    if (response.status === 404) return false;
    // Hosted Storage can report NoSuchKey as HTTP 400. HEAD has no error
    // body, so confirm that specific condition without masking other failures.
    if (response.status === 400) {
      const detail = await fetch(
        config.base +
          "/storage/v1/object/authenticated/" +
          config.bucket +
          "/" +
          key,
        {
          headers: { ...supabaseHeaders(config.key), Range: "bytes=0-0" },
          signal: AbortSignal.timeout(10000),
          redirect: "error",
        },
      );
      try {
        if (detail.status === 404) return false;
        if (detail.status === 400) {
          const error: unknown = await detail.json().catch(() => null);
          if (
            error !== null &&
            typeof error === "object" &&
            "code" in error &&
            error.code === "NoSuchKey" &&
            "statusCode" in error &&
            String(error.statusCode) === "404"
          )
            return false;
        }
      } finally {
        if (!detail.bodyUsed) await detail.body?.cancel();
      }
    }
    if (!response.ok)
      throw new ServiceUnavailableException("Private storage is unavailable");
    return true;
  }
  async remove(key: string) {
    this.local(key);
    if (this.driver() === "local") {
      await rm(this.local(key), { force: true });
      return;
    }
    const config = this.config();
    const response = await fetch(
      config.base + "/storage/v1/object/" + config.bucket,
      {
        method: "DELETE",
        headers: {
          ...supabaseHeaders(config.key),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ prefixes: [key] }),
        signal: AbortSignal.timeout(10000),
        redirect: "error",
      },
    );
    await response.body?.cancel();
    if (!response.ok)
      throw new ServiceUnavailableException(
        "Private storage cleanup is unavailable",
      );
  }
  async removeLocal(key: string) {
    if (this.driver() === "local") await rm(this.local(key), { force: true });
  }
}
