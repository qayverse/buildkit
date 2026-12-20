import {
  evaluateSampleWidget,
  UniversalWidgetConfigSchema,
} from "../widgets/universal-widget.schema";

// Only synthetic answers. Never create events, leads, snapshots or publish a proposal.
export function proposalExample(config: Record<string, unknown>) {
  const parsed = UniversalWidgetConfigSchema.safeParse(config);
  if (!parsed.success || !parsed.data.fields.length) return null;
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const entries = parsed.data.fields.map((f) => {
    const first = f.options?.[0]?.value;
    const value =
      f.defaultValue ??
      (f.type === "boolean"
        ? false
        : f.type === "multi_select"
          ? first
            ? [first]
            : []
          : (first ??
            (f.type === "text"
              ? f.calendar || (parsed.data.wedding && f.id === "date")
                ? tomorrow
                : "Example"
              : f.min !== undefined && f.min > 0
                ? f.min
                : Math.min(f.max ?? 1, 1))));
    return {
      id: f.id,
      label: f.label,
      value,
      display: Array.isArray(value)
        ? value
            .map((v) => f.options?.find((o) => o.value === v)?.label ?? v)
            .join(", ")
        : typeof value === "boolean"
          ? value
            ? "Yes"
            : "No"
          : (f.options?.find((o) => o.value === value)?.label ?? String(value)),
    };
  });
  try {
    const evaluated = evaluateSampleWidget(
      parsed.data,
      Object.fromEntries(entries.map((e) => [e.id, e.value])),
    );
    if (evaluated.validationErrors.length) return null;
    const decision = evaluated.decisions.find((d) => d.outcomeType !== "addon");
    return {
      answers: entries.map((e) => e.label + " = " + e.display),
      result: decision
        ? decision.label + " - " + decision.explanation
        : evaluated.currency + " " + evaluated.total,
    };
  } catch {
    return null;
  }
}
