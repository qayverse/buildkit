// Rates are optional USD per million tokens. Missing usage/rates stay unknown.
export function aiMetering(value: {
  inputTokens?: number;
  outputTokens?: number;
}) {
  const count = (n: unknown) =>
    typeof n === "number" && Number.isSafeInteger(n) && n >= 0 && n <= 10000000
      ? n
      : null;
  const inputTokens = count(value.inputTokens),
    outputTokens = count(value.outputTokens);
  const rate = (key: string) => {
    const raw = process.env[key];
    if (!raw?.trim()) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 && n <= 1000 ? n : null;
  };
  const inputRate = rate("AI_INPUT_USD_PER_MILLION"),
    outputRate = rate("AI_OUTPUT_USD_PER_MILLION");
  const estimate =
    inputTokens !== null &&
    outputTokens !== null &&
    inputRate !== null &&
    outputRate !== null
      ? Math.ceil(inputTokens * inputRate + outputTokens * outputRate)
      : null;
  return {
    inputTokens,
    outputTokens,
    estimatedCostMicros: estimate === null ? null : BigInt(estimate),
  };
}
