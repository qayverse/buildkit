import type { DistributionConfigDto } from "../common/contracts";

export function toOriginList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((v): v is string => {
        if (typeof v !== "string") return false;
        try {
          const url = new URL(v);
          return (
            url.origin === v &&
            (url.protocol === "https:" ||
              (url.protocol === "http:" &&
                ["localhost", "127.0.0.1"].includes(url.hostname)))
          );
        } catch {
          return false;
        }
      })
    : [];
}

export function buildDistribution(params: {
  widgetId: string;
  slug: string;
  versionId: string;
  versionNumber: number;
  checksum: string;
  allowedEmbedOrigins: string[];
}): DistributionConfigDto {
  const publicBase =
    process.env.PUBLIC_WIDGET_ORIGIN ||
    process.env.STUDIO_ORIGIN ||
    "https://app.buildkit.local";
  const cdnBase = process.env.PUBLIC_CDN_ORIGIN || publicBase;
  const publicUrl = `${publicBase}/w/${params.slug}`;
  return {
    widgetId: params.widgetId,
    slug: params.slug,
    publishedVersionId: params.versionId,
    versionNumber: params.versionNumber,
    versionChecksum: params.checksum,
    publicUrl,
    qrDestinationUrl: `${publicUrl}?src=qr&v=${params.versionNumber}`,
    embedScript: `<script src="${cdnBase}/widget.js" data-slug="${params.slug}" data-widget-origin="${publicBase}" defer></script>`,
    iframeCode: `<iframe src="${publicUrl}?embed=1" title="${params.slug}" style="width:100%;border:0;min-height:520px" loading="lazy"></iframe>`,
    allowedEmbedOrigins: params.allowedEmbedOrigins,
  };
}
