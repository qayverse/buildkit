import type { RateCardDiffDto, RateItemDto } from '../common/contracts';

export function computeRateCardDiff(input: {
  fromVersion: number;
  toVersion: number;
  oldRates: RateItemDto[];
  newRates: RateItemDto[];
  affectedWidgetIds: string[];
}): RateCardDiffDto {
  const oldById = new Map(input.oldRates.map((r) => [r.id, r]));
  const newById = new Map(input.newRates.map((r) => [r.id, r]));

  const added: RateItemDto[] = [];
  const removed: RateItemDto[] = [];
  const changed: RateCardDiffDto['changed'] = [];

  for (const item of input.newRates) {
    const prev = oldById.get(item.id);
    if (!prev) {
      added.push(item);
    } else if (prev.rate !== item.rate) {
      const deltaPercent =
        prev.rate === 0
          ? null
          : Number((((item.rate - prev.rate) / prev.rate) * 100).toFixed(2));
      changed.push({
        id: item.id,
        label: item.label,
        oldRate: prev.rate,
        newRate: item.rate,
        deltaPercent,
      });
    }
  }

  for (const prev of input.oldRates) {
    if (!newById.has(prev.id)) {
      removed.push(prev);
    }
  }

  return {
    fromVersion: input.fromVersion,
    toVersion: input.toVersion,
    neverAltersLivePrices: true,
    added,
    removed,
    changed,
    affectedWidgetIds: input.affectedWidgetIds,
  };
}
