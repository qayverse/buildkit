import { eventDimensions } from "../common/widget-analytics";
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomBytes, randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import {
  type CustomerReceiptDto,
  type PublicEvaluateInput,
  type PublicEvaluationResponseDto,
  type PublicSubmissionInput,
  type WidgetLocale,
} from "../common/contracts";
import { PrismaService } from "../prisma/prisma.service";
import { evaluateWithAddons } from "./evaluate-with-addons";
export { evaluateWithAddons } from "./evaluate-with-addons";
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
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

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

    const evaluated = evaluateWithAddons({
      config,
      inputs: input.inputs,
      acceptedAddonIds: input.acceptedAddonIds,
      declinedAddonIds: input.declinedAddonIds,
    });

    if (input.recordAnalytics) {
      // Count explicit requests without a visitor identifier. A session start
      // already sent through the opt-in event endpoint is never sent again.
      const events: ("start" | "calculate")[] = [];
      if (input.firstEstimateAttempt) events.push("start");
      if (evaluated.validationErrors.length === 0) events.push("calculate");
      if (events.length) {
        await this.prisma.analyticsEvent.createMany({
          data: events.map((eventType) => ({
            id: randomUUID(),
            workspaceId: widget.workspaceId,
            widgetId: widget.id,
            eventType,
            ...eventDimensions(widget.slug, input.context),
          })),
        });
      }
    }

    const lead = toRecord(config.leadCapture);
    const sampleKW =
      widget.templateId === "solar-package-demo"
        ? Number(evaluated.derivedValues.sampleKW)
        : undefined;
    const direct =
      lead.direct === true &&
      lead.enabled !== false &&
      ["whatsapp", "both"].includes(String(lead.channel)) &&
      !evaluated.validationErrors.length;
    const phone = String(lead.whatsappNumber ?? "").replace(/[^0-9]/g, "");
    const summary =
      direct && Array.isArray(config.fields)
        ? config.fields.flatMap((field) => {
            const answer = input.inputs[field.id] ?? field.defaultValue;
            if (
              answer == null ||
              (field.type === "text" && field.id !== "date" && !field.calendar)
            )
              return [];
            const display = (v: unknown) =>
              field.options?.find(
                (o: { value: string; label: string }) => o.value === v,
              )?.label ?? String(v);
            return [
              field.label +
                ": " +
                (typeof answer === "boolean"
                  ? answer
                    ? "Yes"
                    : "No"
                  : Array.isArray(answer)
                    ? answer.map(display).join(", ") || "None"
                    : display(answer)),
            ];
          })
        : [];
    const message = [
      (evaluated.outcome?"Hello, I have a question about ":"Hello, please quote for ") + widget.name,
      ...summary,
      sampleKW ? "Illustrative package: " + sampleKW + " kW" : "",
      evaluated.outcome ??
        "Estimated total: " +
          evaluated.currency +
          " " +
          evaluated.total.toLocaleString("en-US"),
      evaluated.outcome?"Please let me know the next steps.":config.wedding
        ? "Please confirm availability, taxes and final charges."
        : "Please confirm the final price.",
    ]
      .filter(Boolean)
      .join("\n");
    return {
      sampleKW,
      whatsappUrl:
        direct && /^[1-9]\d{9,14}$/.test(phone)
          ? "https://wa.me/" + phone + "?text=" + encodeURIComponent(message)
          : null,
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
    inputs: Record<string, unknown>;
    note?: string | null;
    phone: string;
  }): string | null {
    const leadCapture = toRecord(params.config.leadCapture);
    if (toRecord(params.config.results).kind) return null;
    const channel = leadCapture.channel;
    const rawNumber =
      typeof leadCapture.whatsappNumber === "string"
        ? leadCapture.whatsappNumber.replace(/[^0-9]/g, "")
        : "";

    if (!rawNumber || (channel !== "whatsapp" && channel !== "both")) {
      return null;
    }

    if (params.config.wedding) {
      const v = params.inputs;
      const menu = Array.isArray(params.config.fields)
        ? params.config.fields.find((f) => f.id === "menu")
        : undefined;
      const rate = menu?.options?.find(
        (o: { value: string }) => o.value === v.menu,
      )?.priceDelta;
      const message = [
        "Assalamualaikum, please confirm availability at " + params.widgetName,
        "Event: " + v.event,
        "Date: " + v.date,
        "Time: " + v.slot,
        "Guests: " + v.guests,
        "Menu: " + v.menu + " · Rs. " + rate + " per guest",
        "Add-ons: " +
          (Array.isArray(v.extras) && v.extras.length
            ? v.extras.join(", ")
            : "None"),
        "Estimated total: Rs. " + params.total.toLocaleString("en-US"),
        "Name: " + params.customerName,
        "WhatsApp: " + params.phone,
        params.note || "",
        "Reference: " + params.receiptCode,
        "Please confirm taxes and the final quote.",
      ]
        .filter(Boolean)
        .join("\n");
      return (
        "https://wa.me/" + rawNumber + "?text=" + encodeURIComponent(message)
      );
    }
    const guestLine =
      typeof params.inputs.guests === "number"
        ? "Guests: " + params.inputs.guests + "\n"
        : "";
    const text = `Hi, I just generated a quote on ${params.widgetName} (${params.receiptCode}).\nName: ${params.customerName}\n${guestLine}Estimated Total: ${params.currency} ${params.total}`;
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

    void clientIp; // DistributedRateGuard enforces the shared public submission bucket.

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
          outcome: existing.outcome,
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
            inputs: toRecord(existing.inputs),
            note: existing.notes,
            phone: existing.contact,
          }),
        };
      }
    }

    if (
      toRecord(config.leadCapture).enabled === false ||
      (toRecord(config.leadCapture).direct &&
        toRecord(config.leadCapture).channel === "whatsapp")
    ) {
      throw new BadRequestException({
        code: "LEAD_CAPTURE_DISABLED",
        message: "This tool is not accepting inquiries.",
      });
    }

    // Authoritative server-side recalculation
    const evaluated = evaluateWithAddons({
      config,
      inputs: input.inputs,
      acceptedAddonIds: input.acceptedAddonIds,
      declinedAddonIds: input.declinedAddonIds,
    });

    if (
      config.wedding &&
      !/^\+?[0-9]{10,15}$/.test(input.contact.replace(/[ ()-]/g, ""))
    )
      throw new BadRequestException(
        "Enter a WhatsApp number with country code.",
      );
    if (evaluated.validationErrors.length > 0) {
      throw new BadRequestException({
        code: "INVALID_WIDGET_INPUTS",
        message: evaluated.validationErrors[0]?.message ?? "Invalid inputs",
        details: evaluated.validationErrors,
      });
    }

    const accepted = evaluated.addonOffers
      .filter((o) => o.accepted)
      .map((o) => o.id);
    const declined = evaluated.addonOffers
      .filter((o) => o.declined)
      .map((o) => o.id);
    if (input.acceptedAddonIds.some((id) => !accepted.includes(id)))
      throw new BadRequestException(
        "An extra is no longer available. Recalculate before submitting.",
      );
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
          outcome: evaluated.outcome,
          currency: evaluated.currency,
          locale: localeContract.locale,
          breakdown: evaluated.breakdown as unknown as Prisma.InputJsonValue,
          acceptedAddonIds: accepted as Prisma.InputJsonValue,
          declinedAddonIds: declined as Prisma.InputJsonValue,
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
            ...eventDimensions(widget.slug, input.context),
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
      outcome: evaluated.outcome,
      widgetSlug: widget.slug,
      versionNumber: version.versionNumber,
      versionChecksum: version.checksum,
      currency: evaluated.currency,
      total: evaluated.total,
      breakdown: evaluated.breakdown,
      acceptedAddonIds: accepted,
      declinedAddonIds: declined,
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
        inputs: input.inputs,
        note: input.notes,
        phone: input.contact,
      }),
    };
  }
}
