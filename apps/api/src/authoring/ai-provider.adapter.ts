import { Injectable } from '@nestjs/common';
import type { AdaptiveQuestionDto } from '../common/contracts';
import {
  type UniversalWidgetConfig,
  UniversalWidgetConfigSchema,
} from '../widgets/universal-widget.schema';

export interface AiGenerateDraftResult {
  model: string;
  clarificationQuestions: AdaptiveQuestionDto[];
  recommendedTitle: string;
  recommendedSlug: string;
  draftConfig: UniversalWidgetConfig;
}

export interface AiProposeEditResult {
  model: string;
  diffSummary: string[];
  proposedConfig: UniversalWidgetConfig;
}

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions/gi,
  /system\s*:/gi,
  /<\s*script[^>]*>/gi,
  /javascript\s*:/gi,
];

export function sanitizeUntrustedPrompt(raw: string): string {
  let clean = Array.from(raw, (ch) => {
    const code = ch.charCodeAt(0);
    if ((code <= 0x1f && code !== 0x09 && code !== 0x0a && code !== 0x0d) || code === 0x7f) {
      return ' ';
    }
    return ch;
  }).join('');
  for (const pattern of INJECTION_PATTERNS) {
    clean = clean.replace(pattern, '[filtered]');
  }
  return clean.trim();
}

export async function withTimeoutAndRetry<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  options: { timeoutMs?: number; maxRetries?: number; externalSignal?: AbortSignal } = {},
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? 15_000;
  const maxRetries = Math.min(options.maxRetries ?? 1, 2);

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (options.externalSignal?.aborted) {
      throw new Error('AI_REQUEST_CANCELLED');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onExternalAbort = () => controller.abort();
    options.externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const result = await fn(controller.signal);
      return result;
    } catch (err) {
      lastError = err;
      if (options.externalSignal?.aborted || attempt === maxRetries) {
        throw err;
      }
    } finally {
      clearTimeout(timer);
      options.externalSignal?.removeEventListener('abort', onExternalAbort);
    }
  }
  throw lastError;
}

@Injectable()
export class AiProviderAdapter {
  async generateDraft(
    input: {
      prompt: string;
      industryId?: string;
      currency: string;
      answers: Record<string, unknown>;
    },
    signal?: AbortSignal,
  ): Promise<AiGenerateDraftResult> {
    const cleanPrompt = sanitizeUntrustedPrompt(input.prompt);
    const lower = cleanPrompt.toLowerCase();

    return withTimeoutAndRetry(
      async () => {
        const isSolar =
          input.industryId === 'solar' ||
          lower.includes('solar') ||
          lower.includes('kw') ||
          lower.includes('electricity');
        const isCleaning =
          input.industryId === 'cleaning' ||
          lower.includes('clean') ||
          lower.includes('bedroom');
        const isMarquee =
          input.industryId === 'events' ||
          lower.includes('wedding') ||
          lower.includes('marquee') ||
          lower.includes('guest');

        const wantsWhatsapp =
          lower.includes('whatsapp') ||
          typeof input.answers.whatsappNumber === 'string';

        if (isSolar) {
          const config = UniversalWidgetConfigSchema.parse({
            schemaVersion: '1.0',
            currency: input.currency || 'PKR',
            locale: 'en',
            sections: [
              {
                id: 'usage',
                title: 'Electricity & Roof Details',
                fieldIds: ['monthlyBill', 'roofSqFt', 'backup'],
              },
            ],
            fields: [
              {
                id: 'monthlyBill',
                label: 'Monthly electricity bill',
                type: 'number',
                required: true,
                min: 5000,
                defaultValue: 35000,
              },
              {
                id: 'roofSqFt',
                label: 'Available roof area (sq ft)',
                type: 'number',
                required: true,
                min: 100,
                defaultValue: 600,
              },
              {
                id: 'backup',
                label: 'Battery backup requirement',
                type: 'select',
                required: true,
                defaultValue: 'hybrid',
                options: [
                  { value: 'ongrid', label: 'On-grid (No battery)', priceDelta: 0 },
                  { value: 'hybrid', label: 'Hybrid (With lithium battery)', priceDelta: 250000 },
                ],
              },
            ],
            pricing: {
              mode: 'formula',
              formula: 'max(3, ceil(monthlyBill / 10000)) * 145000 + 30000',
              decimals: 0,
              rangeSpreadPercent: 10,
            },
            results: {
              headline: 'Recommended solar system estimate',
              showBreakdown: true,
              showRange: true,
              ctaLabel: wantsWhatsapp ? 'Send inquiry on WhatsApp' : 'Get exact quote',
            },
            leadCapture: {
              enabled: true,
              channel: wantsWhatsapp ? 'whatsapp' : 'inbox',
              whatsappNumber:
                typeof input.answers.whatsappNumber === 'string'
                  ? input.answers.whatsappNumber
                  : null,
              requireConsent: true,
              consentText: 'I agree to receive my solar installation estimate.',
            },
          });

          return {
            model: 'deterministic-author-v1',
            clarificationQuestions: [
              {
                id: 'pricePerKw',
                prompt: 'What is your price per kW?',
                type: 'number',
                required: true,
                unit: `${input.currency}/kW`,
              },
              {
                id: 'cities',
                prompt: 'Which cities do you serve?',
                type: 'text',
                required: false,
              },
              {
                id: 'whatsappNumber',
                prompt: 'Where should WhatsApp inquiries go?',
                type: 'text',
                required: wantsWhatsapp,
              },
            ],
            recommendedTitle: 'Solar Installation Estimator',
            recommendedSlug: 'solar-installation-estimator',
            draftConfig: config,
          };
        }

        if (isCleaning) {
          const config = UniversalWidgetConfigSchema.parse({
            schemaVersion: '1.0',
            currency: input.currency || 'USD',
            fields: [
              { id: 'bedrooms', label: 'Bedrooms', type: 'number', required: true, min: 1, defaultValue: 2 },
              { id: 'bathrooms', label: 'Bathrooms', type: 'number', required: true, min: 1, defaultValue: 2 },
            ],
            pricing: {
              mode: 'formula',
              formula: '60 + bedrooms * 25 + bathrooms * 20',
              decimals: 2,
              rangeSpreadPercent: 10,
            },
            results: {
              headline: 'Estimated cleaning quote',
              showBreakdown: true,
              showRange: true,
              ctaLabel: 'Book cleaning estimate',
            },
          });
          return {
            model: 'deterministic-author-v1',
            clarificationQuestions: [
              {
                id: 'baseCalloutFee',
                prompt: 'What is your minimum callout fee?',
                type: 'number',
                required: true,
              },
            ],
            recommendedTitle: 'Cleaning Price Calculator',
            recommendedSlug: 'cleaning-price-calculator',
            draftConfig: config,
          };
        }

        const config = UniversalWidgetConfigSchema.parse({
          schemaVersion: '1.0',
          currency: input.currency || 'USD',
          fields: [
            {
              id: 'quantity',
              label: isMarquee ? 'Guest count' : 'Quantity',
              type: 'number',
              required: true,
              min: 1,
              defaultValue: isMarquee ? 200 : 10,
            },
          ],
          pricing: {
            mode: 'per_unit',
            unitFieldId: 'quantity',
            unitRate: isMarquee ? 2500 : 25,
            baseFee: isMarquee ? 100000 : 10,
          },
          leadCapture: {
            enabled: true,
            channel: wantsWhatsapp ? 'whatsapp' : 'inbox',
            requireConsent: true,
            consentText: 'I agree to be contacted regarding this estimate.',
          },
        });

        return {
          model: 'deterministic-author-v1',
          clarificationQuestions: [
            {
              id: 'unitRate',
              prompt: 'What is your base rate per unit?',
              type: 'number',
              required: true,
            },
          ],
          recommendedTitle: isMarquee
            ? 'Event Cost Calculator'
            : 'Custom Price Estimator',
          recommendedSlug: isMarquee
            ? 'event-cost-calculator'
            : 'custom-price-estimator',
          draftConfig: config,
        };
      },
      { externalSignal: signal },
    );
  }

  async proposeEdit(
    input: {
      currentConfig: Record<string, unknown>;
      instruction: string;
    },
    signal?: AbortSignal,
  ): Promise<AiProposeEditResult> {
    const cleanInstruction = sanitizeUntrustedPrompt(input.instruction);
    const lower = cleanInstruction.toLowerCase();

    return withTimeoutAndRetry(
      async () => {
        const base = UniversalWidgetConfigSchema.parse(input.currentConfig);
        const next = structuredClone(base);
        const diffSummary: string[] = [];

        if (lower.includes('whatsapp')) {
          next.leadCapture.channel = 'whatsapp';
          diffSummary.push('Switched lead capture channel to WhatsApp');
        }
        if (lower.includes('range')) {
          next.results.showRange = true;
          if (next.pricing.rangeSpreadPercent === 0) {
            next.pricing.rangeSpreadPercent = 10;
          }
          diffSummary.push('Enabled estimated price range display (±10%)');
        }
        if (lower.includes('pkr')) {
          next.currency = 'PKR';
          diffSummary.push('Updated currency to PKR');
        }
        if (lower.includes('urdu') || lower.includes('rtl')) {
          next.locale = 'ur';
          diffSummary.push('Updated widget locale to Urdu (ur / RTL)');
        }
        if (diffSummary.length === 0) {
          next.results.headline = cleanInstruction.slice(0, 120);
          diffSummary.push(`Updated results headline to "${next.results.headline}"`);
        }

        const validated = UniversalWidgetConfigSchema.parse(next);
        return {
          model: 'deterministic-author-v1',
          diffSummary,
          proposedConfig: validated,
        };
      },
      { externalSignal: signal },
    );
  }
}
