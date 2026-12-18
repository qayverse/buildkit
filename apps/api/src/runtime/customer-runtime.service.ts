import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomBytes, randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import {
  type AddonOfferDto,
  type CustomerReceiptDto,
  type PublicEvaluateInput,
  type PublicEvaluationResponseDto,
  type PublicSubmissionInput,
  type WidgetLocale,
} from "../common/contracts";
import { PrismaService } from "../prisma/prisma.service";
import { addMoney, roundDecimal } from "../rules/decimal";
import {
  evaluateWidgetRules,
  type RulesWidgetConfig,
} from "../rules/rules-engine";
import { getLocaleContract } from "./locale-contract";

function toRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function toStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((v): v is string => typeof v === "string")
    : [];
}

function toBreakdown(value: unknown): { label: string; amount: number }[] {
  return Array.isArray(value)
    ? (value as { label: string; amount: number }[])
    : [];
}

@Injectable()
export class CustomerRuntimeService {
  private readonly submissionRateBuckets = new Map<string, number[]>();

  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
  ) {}

  private enforceSubmissionRateLimit(slug: string, clientIp: string): void {
    const key = `${slug}:${clientIp}`;
    const now = Date.now();
    const windowMs = 60_000;
    const maxRequests = 15;

    const history = (this.submissionRateBuckets.get(key) ?? []).filter(
      (ts) => now - ts < windowMs,
    );
    if (history.length >= maxRequests) {
      throw new HttpException(
        {
          code: "RATE_LIMIT_EXCEEDED",
          message: "Too many submissions. Please wait a minute and try again.",
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    history.push(now);
    this.submissionRateBuckets.set(key, history);
  }

  private async loadPublishedWidgetAndVersion(slug: string) {
    const widget = await this.prisma.widget.findFirst({
      where: { slug, status: "published", deletedAt: null },
    });
    if (!widget || !widget.publishedVersionId) {
      throw new NotFoundException({
        code: "PUBLIC_WIDGET_NOT_FOUND",
        message: "Published widget not found",
      });
    }

    const version = await this.prisma.widgetVersion.findFirst({
      where: {
        id: widget.publishedVersionId,
        workspaceId: widget.workspaceId,
        widgetId: widget.id,
      },
    });
    if (!version) {
      throw new NotFoundException({
        code: "PUBLIC_WIDGET_NOT_FOUND",
        message: "Published widget version not found",
      });
    }

    return { widget, version };
  }

  private evaluateWithAddons(params: {
    config: Record<string, unknown>;
    inputs: Record<string, unknown>;
    acceptedAddonIds: string[];
    declinedAddonIds: string[];
  }) {
    const rulesConfig = params.config as unknown as RulesWidgetConfig;
    const baseEval = evaluateWidgetRules(rulesConfig, params.inputs);
    const decimals = rulesConfig.pricing?.decimals ?? 2;
    const rounding = rulesConfig.pricing?.roundingMode ?? "half_up";

    const acceptedSet = new Set(params.acceptedAddonIds);
    const declinedSet = new Set(params.declinedAddonIds);

    // Separate FR-19 add-on rules from base total so add-ons are only charged if accepted and not declined
    let adjustedTotal = baseEval.total;
    const adjustedBreakdown = [...baseEval.breakdown];
    const addonOffers: AddonOfferDto[] = [];

    for (const d of baseEval.decisions) {
      if (d.outcomeType !== "addon") continue;
      const accepted = acceptedSet.has(d.id) && !declinedSet.has(d.id);
      const declined = declinedSet.has(d.id);

      // evaluateWidgetRules already added d.priceDelta when condition matched; remove if not accepted
      if (!accepted && d.priceDelta !== 0) {
        adjustedTotal = roundDecimal(
          addMoney(adjustedTotal, -d.priceDelta, decimals),
          decimals,
          rounding,
        );
        const idx = adjustedBreakdown.findIndex((b) => b.label === d.label);
        if (idx >= 0) adjustedBreakdown.splice(idx, 1);
      }

      addonOffers.push({
        id: d.id,
        label: d.label,
        explanation: d.explanation,
        priceDelta: d.priceDelta,
        accepted,
        declined,
      });
    }

    return {
      ...baseEval,
      subtotal: adjustedTotal,
      total: adjustedTotal,
      breakdown: adjustedBreakdown,
      addonOffers,
    };
  }

  async evaluatePublicWidget(
    slug: string,
    input: PublicEvaluateInput,
  ): Promise<PublicEvaluationResponseDto> {
    const { widget, version } = await this.loadPublishedWidgetAndVersion(slug);

    if (input.versionChecksum && input.versionChecksum !== version.checksum) {
      throw new ConflictException({
        code: "STALE_WIDGET_VERSION",
        message:
          "Widget pricing has changed. Refresh to load the latest version.",
        currentVersionNumber: version.versionNumber,
        currentVersionChecksum: version.checksum,
      });
    }

    const config = toRecord(version.config);
    const locale =
      input.locale ??
      (typeof config.locale === "string"
        ? (config.locale as WidgetLocale)
        : "en");
    const localeContract = getLocaleContract(locale);

    const evaluated = this.evaluateWithAddons({
      config,
      inputs: input.inputs,
      acceptedAddonIds: input.acceptedAddonIds,
      declinedAddonIds: input.declinedAddonIds,
    });

    await this.prisma.analyticsEvent.createMany({
      data: [
        {
          id: randomUUID(),
          workspaceId: widget.workspaceId,
          widgetId: widget.id,
          eventType: "calculate",
        },
      ],
    });

    return {
      slug: widget.slug,
      versionNumber: version.versionNumber,
      versionChecksum: version.checksum,
      localeContract,
      currency: evaluated.currency,
      subtotal: evaluated.subtotal,
      total: evaluated.total,
      rangeMin: evaluated.rangeMin,
      rangeMax: evaluated.rangeMax,
      breakdown: evaluated.breakdown,
      validationErrors: evaluated.validationErrors,
      visibleFieldIds: evaluated.visibleFieldIds,
      visibleSectionIds: evaluated.visibleSectionIds,
      decisions: evaluated.decisions,
      addonOffers: evaluated.addonOffers,
    };
  }

  private buildWhatsappUrl(params: {
    config: Record<string, unknown>;
    widgetName: string;
    total: number;
    currency: string;
    receiptCode: string;
    customerName: string;
  }): string | null {
    const leadCapture = toRecord(params.config.leadCapture);
    const channel = leadCapture.channel;
    const rawNumber =
      typeof leadCapture.whatsappNumber === "string"
        ? leadCapture.whatsappNumber.replace(/[^0-9]/g, "")
        : "";

    if (!rawNumber || (channel !== "whatsapp" && channel !== "both")) {
      return null;
    }

    const text = `Hi, I just generated a quote on ${params.widgetName} (${params.receiptCode}).\nName: ${params.customerName}\nEstimated Total: ${params.currency} ${params.total}`;
    return `https://wa.me/${rawNumber}?text=${encodeURIComponent(text)}`;
  }

  async submitPublicQuote(
    slug: string,
    input: PublicSubmissionInput,
    idempotencyKey: string | undefined,
    clientIp: string,
  ): Promise<CustomerReceiptDto> {
    if (input.honeypot && input.honeypot.trim().length > 0) {
      throw new BadRequestException({
        code: "SPAM_DETECTED",
        message: "Submission could not be processed",
      });
    }

    this.enforceSubmissionRateLimit(slug, clientIp);

    const { widget, version } = await this.loadPublishedWidgetAndVersion(slug);

    if (input.versionChecksum !== version.checksum) {
      throw new ConflictException({
        code: "STALE_WIDGET_VERSION",
        message:
          "Widget pricing has changed since your last calculation. Please recalculate before submitting.",
        currentVersionNumber: version.versionNumber,
        currentVersionChecksum: version.checksum,
      });
    }

    const config = toRecord(version.config);
    const locale =
      input.locale ??
      (typeof config.locale === "string"
        ? (config.locale as WidgetLocale)
        : "en");
    const localeContract = getLocaleContract(locale);

    // Idempotent replay check
    if (idempotencyKey && idempotencyKey.trim().length > 0) {
      const existing = await this.prisma.lead.findFirst({
        where: {
          workspaceId: widget.workspaceId,
          idempotencyKey: idempotencyKey.trim(),
        },
      });
      if (existing) {
        const receiptCode =
          existing.receiptCode ?? `BK-${existing.id.slice(0, 8).toUpperCase()}`;
        return {
          submissionId: existing.id,
          receiptCode,
          idempotentReplay: true,
          widgetSlug: widget.slug,
          versionNumber: version.versionNumber,
          versionChecksum: existing.versionChecksum ?? version.checksum,
          currency: existing.currency,
          total: existing.quoteTotal,
          breakdown: toBreakdown(existing.breakdown),
          acceptedAddonIds: toStringArray(existing.acceptedAddonIds),
          declinedAddonIds: toStringArray(existing.declinedAddonIds),
          consentVersion: existing.consentVersion,
          consentedAt: existing.consentedAt.toISOString(),
          localeContract: getLocaleContract(existing.locale),
          whatsappUrl: this.buildWhatsappUrl({
            config,
            widgetName: widget.name,
            total: existing.quoteTotal,
            currency: existing.currency,
            receiptCode,
            customerName: existing.name,
          }),
        };
      }
    }

    // Authoritative server-side recalculation
    const evaluated = this.evaluateWithAddons({
      config,
      inputs: input.inputs,
      acceptedAddonIds: input.acceptedAddonIds,
      declinedAddonIds: input.declinedAddonIds,
    });

    if (evaluated.validationErrors.length > 0) {
      throw new BadRequestException({
        code: "INVALID_WIDGET_INPUTS",
        message: evaluated.validationErrors[0]?.message ?? "Invalid inputs",
        details: evaluated.validationErrors,
      });
    }

    const submissionId = randomUUID();
    const receiptCode = `BK-${randomBytes(4).toString("hex").toUpperCase()}`;
    const consentedAt = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.lead.create({
        data: {
          id: submissionId,
          workspaceId: widget.workspaceId,
          widgetId: widget.id,
          versionId: version.id,
          versionChecksum: version.checksum,
          idempotencyKey: idempotencyKey?.trim() || null,
          name: input.name,
          contact: input.contact,
          status: "new",
          inputs: input.inputs as Prisma.InputJsonValue,
          quoteTotal: evaluated.total,
          currency: evaluated.currency,
          locale: localeContract.locale,
          breakdown: evaluated.breakdown as unknown as Prisma.InputJsonValue,
          acceptedAddonIds:
            input.acceptedAddonIds as unknown as Prisma.InputJsonValue,
          declinedAddonIds:
            input.declinedAddonIds as unknown as Prisma.InputJsonValue,
          consentVersion: input.consentVersion,
          consentedAt,
          receiptCode,
          notes: input.notes ?? null,
        },
      });

      await tx.analyticsEvent.createMany({
        data: [
          {
            id: randomUUID(),
            workspaceId: widget.workspaceId,
            widgetId: widget.id,
            eventType: "submit",
          },
        ],
      });

      await tx.workspaceEvent.createMany({
        data: [
          {
            id: randomUUID(),
            workspaceId: widget.workspaceId,
            actorUserId: null,
            action: "lead.captured",
            entityType: "lead",
            entityId: submissionId,
            summary: `New quote submission (${receiptCode})`,
            metadata: {
              widgetId: widget.id,
              total: evaluated.total,
              currency: evaluated.currency,
            },
          },
        ],
      });
    });

    return {
      submissionId,
      receiptCode,
      idempotentReplay: false,
      widgetSlug: widget.slug,
      versionNumber: version.versionNumber,
      versionChecksum: version.checksum,
      currency: evaluated.currency,
      total: evaluated.total,
      breakdown: evaluated.breakdown,
      acceptedAddonIds: input.acceptedAddonIds,
      declinedAddonIds: input.declinedAddonIds,
      consentVersion: input.consentVersion,
      consentedAt: consentedAt.toISOString(),
      localeContract,
      whatsappUrl: this.buildWhatsappUrl({
        config,
        widgetName: widget.name,
        total: evaluated.total,
        currency: evaluated.currency,
        receiptCode,
        customerName: input.name,
      }),
    };
  }
}
