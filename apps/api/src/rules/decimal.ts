export type RoundingMode = 'half_up' | 'half_even' | 'ceil' | 'floor';

const SCALE_FACTOR = 10_000; // 4 decimal places internal fixed-point precision

export function toFixedScaled(value: number): number {
  if (!Number.isFinite(value)) {
    throw new Error('Value must be a finite number');
  }
  return Math.round(value * SCALE_FACTOR);
}

export function fromFixedScaled(scaled: number): number {
  return scaled / SCALE_FACTOR;
}

export function roundDecimal(
  value: number,
  decimals = 2,
  mode: RoundingMode = 'half_up',
): number {
  if (!Number.isFinite(value)) {
    throw new Error('Value must be a finite number');
  }
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 6) {
    throw new Error('Decimals must be an integer between 0 and 6');
  }

  const factor = 10 ** decimals;
  // Normalize floating-point representation noise (e.g. 1.005 * 100 = 100.49999999999999)
  const shifted = Number((value * factor).toPrecision(14));
  const sign = shifted < 0 ? -1 : 1;
  const abs = Math.abs(shifted);
  const floorVal = Math.floor(abs);
  const frac = abs - floorVal;

  let roundedAbs: number;
  if (mode === 'ceil') {
    return Math.ceil(shifted) / factor;
  }
  if (mode === 'floor') {
    return Math.floor(shifted) / factor;
  }
  if (mode === 'half_even') {
    if (frac > 0.5) roundedAbs = floorVal + 1;
    else if (frac < 0.5) roundedAbs = floorVal;
    else roundedAbs = floorVal % 2 === 0 ? floorVal : floorVal + 1;
  } else {
    // half_up (away from zero on exact .5)
    roundedAbs = frac >= 0.5 ? floorVal + 1 : floorVal;
  }

  const result = (sign * roundedAbs) / factor;
  return Object.is(result, -0) ? 0 : result;
}

export function toMinorUnits(amount: number, minorDigits = 2): number {
  const factor = 10 ** minorDigits;
  return Math.round(roundDecimal(amount, minorDigits, 'half_up') * factor);
}

export function fromMinorUnits(minor: number, minorDigits = 2): number {
  const factor = 10 ** minorDigits;
  return minor / factor;
}

export function addMoney(a: number, b: number, decimals = 2): number {
  return roundDecimal(
    fromFixedScaled(toFixedScaled(a) + toFixedScaled(b)),
    decimals,
    'half_up',
  );
}

export function multiplyMoney(
  quantity: number,
  unitRate: number,
  decimals = 2,
  mode: RoundingMode = 'half_up',
): number {
  if (!Number.isFinite(quantity) || !Number.isFinite(unitRate)) {
    throw new Error('Operands must be finite numbers');
  }
  return roundDecimal(quantity * unitRate, decimals, mode);
}
