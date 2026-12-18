import { BadRequestException } from '@nestjs/common';
import type { RateItemDto } from '../common/contracts';

const ALLOWED_EXTENSIONS: Record<string, string> = {
  'text/csv': '.csv',
  'application/pdf': '.pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
};

export function validateUploadMetadata(filename: string, mimeType: string): void {
  const expectedExt = ALLOWED_EXTENSIONS[mimeType];
  if (!expectedExt || !filename.toLowerCase().endsWith(expectedExt)) {
    throw new BadRequestException({
      code: 'UNSUPPORTED_FILE_TYPE',
      message: `Filename extension must match ${mimeType}`,
    });
  }
  if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
    throw new BadRequestException({
      code: 'INVALID_FILENAME',
      message: 'Filename contains disallowed path characters',
    });
  }
}

export function verifyMagicBytes(mimeType: string, buffer: Buffer): void {
  if (buffer.length === 0) {
    throw new BadRequestException({
      code: 'EMPTY_FILE',
      message: 'Uploaded file is empty',
    });
  }

  if (mimeType === 'application/pdf') {
    const header = buffer.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
      throw new BadRequestException({
        code: 'INVALID_FILE_SIGNATURE',
        message: 'File content does not match PDF signature',
      });
    }
    return;
  }

  if (
    mimeType ===
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ) {
    if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
      throw new BadRequestException({
        code: 'INVALID_FILE_SIGNATURE',
        message: 'File content does not match XLSX signature',
      });
    }
    return;
  }

  if (mimeType === 'text/csv') {
    // Reject binary/executable payloads masquerading as CSV
    for (let i = 0; i < Math.min(buffer.length, 512); i++) {
      if (buffer[i] === 0x00) {
        throw new BadRequestException({
          code: 'INVALID_FILE_SIGNATURE',
          message: 'CSV file contains binary null bytes',
        });
      }
    }
  }
}

export function parseCsvRateCard(csvText: string): {
  rates: RateItemDto[];
  confidenceFlags: { itemId: string; level: 'medium' | 'low'; reason: string }[];
} {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new BadRequestException({
      code: 'INVALID_RATE_CARD_CSV',
      message: 'CSV must contain a header row and at least one rate row',
    });
  }

  const headers = lines[0]!.split(',').map((h) => h.trim().toLowerCase());
  const labelIdx = headers.findIndex((h) =>
    ['item', 'name', 'label', 'service', 'product'].includes(h),
  );
  const rateIdx = headers.findIndex((h) =>
    ['rate', 'price', 'cost', 'amount'].includes(h),
  );
  const unitIdx = headers.findIndex((h) => ['unit', 'per'].includes(h));

  if (labelIdx === -1 || rateIdx === -1) {
    throw new BadRequestException({
      code: 'MISSING_RATE_COLUMNS',
      message: 'CSV header must include item/label and rate/price columns',
    });
  }

  const rates: RateItemDto[] = [];
  const confidenceFlags: { itemId: string; level: 'medium' | 'low'; reason: string }[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i]!.split(',').map((c) => c.trim());
    const label = cols[labelIdx] ?? '';
    if (!label) continue;

    const id = label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || `item-${i}`;

    const rawRate = (cols[rateIdx] ?? '').replace(/[^0-9.-]/g, '');
    const parsedRate = Number(rawRate);
    const hasValidRate = rawRate.length > 0 && Number.isFinite(parsedRate) && parsedRate >= 0;
    const unit = unitIdx >= 0 && cols[unitIdx] ? cols[unitIdx]! : 'unit';

    const confidence: 'high' | 'medium' | 'low' = hasValidRate
      ? unitIdx >= 0 && cols[unitIdx]
        ? 'high'
        : 'medium'
      : 'low';

    if (confidence !== 'high') {
      confidenceFlags.push({
        itemId: id,
        level: confidence,
        reason: hasValidRate
          ? 'Unit column missing; defaulted to "unit"'
          : 'Rate could not be parsed cleanly; review required',
      });
    }

    rates.push({
      id,
      label,
      unit,
      rate: hasValidRate ? parsedRate : 0,
      confidence,
      sourceRef: `row:${i + 1}`,
    });
  }

  if (rates.length === 0) {
    throw new BadRequestException({
      code: 'NO_RATES_EXTRACTED',
      message: 'No rate rows could be extracted from CSV',
    });
  }

  return { rates, confidenceFlags };
}
