// A view may result in multiple requests. This ratio is not a unique-visitor percentage.
export function submissionsPerView(
  submits: number,
  views: number,
): number | null {
  return views > 0 ? Number(((submits / views) * 100).toFixed(2)) : null;
}
export function reportingStart(days: number, now = new Date()) {
  return new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() - days + 1,
    ),
  );
}
