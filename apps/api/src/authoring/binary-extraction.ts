import { BadRequestException } from "@nestjs/common";
import { Worker } from "node:worker_threads";
import { join } from "node:path";
export function assertSafeZip(bytes: Buffer): void {
  let offset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--)
    if (bytes.readUInt32LE(i) === 0x06054b50) {
      offset = i;
      break;
    }
  if (offset < 0) throw new BadRequestException("Invalid XLSX archive");
  const count = bytes.readUInt16LE(offset + 10);
  let cursor = bytes.readUInt32LE(offset + 16),
    total = 0;
  if (count > 1000)
    throw new BadRequestException("Spreadsheet contains too many entries");
  for (let i = 0; i < count; i++) {
    if (cursor + 46 > bytes.length || bytes.readUInt32LE(cursor) !== 0x02014b50)
      throw new BadRequestException("Invalid XLSX archive");
    total += bytes.readUInt32LE(cursor + 24);
    if (total > 64 * 1024 * 1024)
      throw new BadRequestException(
        "Spreadsheet expands beyond the allowed size",
      );
    cursor +=
      46 +
      bytes.readUInt16LE(cursor + 28) +
      bytes.readUInt16LE(cursor + 30) +
      bytes.readUInt16LE(cursor + 32);
  }
}
export async function extractBinaryDocument(
  mimeType: string,
  bytes: Buffer,
): Promise<string> {
  if (bytes.length > 10 * 1024 * 1024)
    throw new BadRequestException("Document exceeds 10 MB");
  if (mimeType !== "application/pdf") assertSafeZip(bytes);
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      join(__dirname, "document-extraction.worker.mjs"),
      {
        workerData: { mimeType, bytes },
        resourceLimits: {
          maxOldGenerationSizeMb: 256,
          maxYoungGenerationSizeMb: 32,
        },
      },
    );
    let finished = false;
    const timer = setTimeout(
      () =>
        finish(
          new BadRequestException({
            code: "EXTRACTION_TIMEOUT",
            message:
              "The document took too long to process. Split it into smaller files.",
          }),
        ),
      20000,
    );
    function finish(error?: Error, text?: string) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      void worker.terminate();
      if (error) reject(error);
      else resolve(text ?? "");
    }
    worker.once("message", (value: { text?: string; error?: string }) =>
      value.error
        ? finish(
            new BadRequestException({
              code: value.error,
              message:
                value.error +
                ": Use a text PDF, remove spreadsheet formulas or upload a CSV.",
            }),
          )
        : finish(undefined, value.text),
    );
    worker.once("error", () =>
      finish(new BadRequestException("Document could not be processed")),
    );
    worker.once("exit", () => {
      if (!finished)
        finish(new BadRequestException("Document processor stopped"));
    });
  });
}
