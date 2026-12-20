import {
  addMoney,
  multiplyMoney,
  roundDecimal,
  type RoundingMode,
} from './decimal';
import {
  type AstNode,
  evaluateAst,
  extractIdentifiers,
  parseExpression,
  RulesEngineError,
  type RuleValue,
} from './expression';

export interface DerivedVariableDef {
  id: string;
  formula: string;
}

export interface LookupRowDef {
  match?: Record<string, RuleValue>;
  min?: number;
  max?: number;
  value: number;
}

export interface LookupTableDef {
  id: string;
  keyFieldId: string;
  mode: 'exact' | 'range';
  rows: LookupRowDef[];
  defaultValue?: number;
}

export interface ValidationRuleDef {
  id: string;
  fieldId?: string;
  condition: string;
  message: string;
}

export interface DecisionRuleDef {
  id: string;
  condition: string;
  outcomeType: 'recommend' | 'eligible' | 'ineligible' | 'addon';
  label: string;
  explanation: string;
  priceDelta?: number;
}

export interface RulesFieldDef {
  id: string;
  label: string;
  type:
    | 'number'
    | 'range'
    | 'select'
    | 'radio'
    | 'boolean'
    | 'text'
    | 'multi_select';
  required?: boolean;
  min?: number;
  max?: number;
  defaultValue?: unknown;
  visibleWhen?: string;
  options?: { value: string; label: string; priceDelta?: number }[];
}

export interface RulesSectionDef {
  id: string;
  title: string;
  fieldIds: string[];
  visibleWhen?: string;
}

export interface RulesPricingDef {
  mode: 'per_unit' | 'tiered' | 'package' | 'formula';
  tierMode?: 'flat' | 'progressive';
  roundingMode?: RoundingMode;
  decimals?: number;
  unitFieldId?: string;
  unitRate?: number;
  baseFee?: number;
  rangeSpreadPercent?: number;
  tiers?: { upTo: number | null; unitRate: number }[];
  formula?: string;
}

export interface RulesWidgetConfig {
  currency?: string;
  sections?: RulesSectionDef[];
  fields?: RulesFieldDef[];
  pricing?: RulesPricingDef;
  results?: {
    showRange?: boolean;
  };
  derivedVariables?: DerivedVariableDef[];
  lookupTables?: LookupTableDef[];
  validationRules?: ValidationRuleDef[];
  decisionRules?: DecisionRuleDef[];
}

export interface EvaluatedDecision {
  id: string;
  outcomeType: 'recommend' | 'eligible' | 'ineligible' | 'addon';
  label: string;
  explanation: string;
  priceDelta: number;
}

export interface RulesEvaluationResult {
  isSample: true;
  sideEffectsRecorded: false;
  currency: string;
  subtotal: number;
  total: number;
  rangeMin: number | null;
  rangeMax: number | null;
  breakdown: { label: string; amount: number }[];
  validationErrors: { fieldId: string; message: string }[];
  visibleFieldIds: string[];
  visibleSectionIds: string[];
  derivedValues: Record<string, RuleValue>;
  decisions: EvaluatedDecision[];
}

function buildInitialScope(
  fields: RulesFieldDef[],
  inputs: Record<string, unknown>,
): Record<string, RuleValue> {
  const scope: Record<string, RuleValue> = {};
  for (const field of fields) {
    const raw =
      inputs[field.id] !== undefined ? inputs[field.id] : field.defaultValue;
    if (typeof raw === 'number' || typeof raw === 'boolean' || typeof raw === 'string') {
      scope[field.id] = raw;
    } else if (field.type === 'number' || field.type === 'range') {
      scope[field.id] = 0;
    } else if (field.type === 'boolean') {
      scope[field.id] = false;
    } else {
      scope[field.id] = '';
    }
  }
  for (const [k, v] of Object.entries(inputs)) {
    if (
      !Object.prototype.hasOwnProperty.call(scope, k) &&
      (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string')
    ) {
      scope[k] = v;
    }
  }
  return scope;
}

export function resolveDerivedVariablesOrder(
  vars: DerivedVariableDef[],
): { ordered: { def: DerivedVariableDef; ast: AstNode }[] } {
  const byId = new Map<string, { def: DerivedVariableDef; ast: AstNode; deps: Set<string> }>();
  for (const v of vars) {
    const ast = parseExpression(v.formula);
    const deps = extractIdentifiers(ast);
    byId.set(v.id, { def: v, ast, deps });
  }

  const state = new Map<string, 'visiting' | 'visited'>();
  const ordered: { def: DerivedVariableDef; ast: AstNode }[] = [];

  function visit(id: string) {
    const current = state.get(id);
    if (current === 'visiting') {
      throw new RulesEngineError(
        'CYCLE_DETECTED',
        `Cycle detected involving derived variable "${id}"`,
      );
    }
    if (current === 'visited') return;

    const entry = byId.get(id);
    if (!entry) return;

    state.set(id, 'visiting');
    for (const dep of entry.deps) {
      if (byId.has(dep)) {
        visit(dep);
      }
    }
    state.set(id, 'visited');
    ordered.push({ def: entry.def, ast: entry.ast });
  }

  for (const v of vars) {
    visit(v.id);
  }

  return { ordered };
}

export function evaluateLookupTable(
  table: LookupTableDef,
  scope: Record<string, RuleValue>,
): number {
  const keyVal = scope[table.keyFieldId];
  if (table.mode === 'exact') {
    for (const row of table.rows) {
      if (!row.match) continue;
      const matches = Object.entries(row.match).every(
        ([k, expected]) => scope[k] === expected,
      );
      if (matches) return row.value;
    }
  } else {
    const num = typeof keyVal === 'number' ? keyVal : Number(keyVal);
    if (Number.isFinite(num)) {
      for (const row of table.rows) {
        const minOk = row.min === undefined || num >= row.min;
        const maxOk = row.max === undefined || num <= row.max;
        if (minOk && maxOk) return row.value;
      }
    }
  }
  return table.defaultValue ?? 0;
}

export function validateWidgetRulesConfig(config: RulesWidgetConfig): {
  valid: boolean;
  errors: { code: string; message: string }[];
} {
  const errors: { code: string; message: string }[] = [];

  try {
    if (config.derivedVariables?.length) {
      resolveDerivedVariablesOrder(config.derivedVariables);
    }
  } catch (err) {
    if (err instanceof RulesEngineError) {
      errors.push({ code: err.code, message: err.message });
    } else {
      throw err;
    }
  }

  const expressions: string[] = [];
  if (config.pricing?.mode === 'formula' && config.pricing.formula) {
    expressions.push(config.pricing.formula);
  }
  for (const f of config.fields ?? []) {
    if (f.visibleWhen) expressions.push(f.visibleWhen);
  }
  for (const s of config.sections ?? []) {
    if (s.visibleWhen) expressions.push(s.visibleWhen);
  }
  for (const v of config.validationRules ?? []) {
    expressions.push(v.condition);
  }
  for (const d of config.decisionRules ?? []) {
    expressions.push(d.condition);
  }

  for (const expr of expressions) {
    try {
      parseExpression(expr);
    } catch (err) {
      if (err instanceof RulesEngineError) {
        errors.push({ code: err.code, message: err.message });
      } else {
        throw err;
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

export function evaluateWidgetRules(
  config: RulesWidgetConfig,
  inputs: Record<string, unknown>,
): RulesEvaluationResult {
  const fields = config.fields ?? [];
  const sections = config.sections ?? [];
  const pricing: RulesPricingDef = config.pricing ?? { mode: 'per_unit' };
  const roundingMode: RoundingMode = pricing.roundingMode ?? 'half_up';
  const decimals = pricing.decimals ?? 2;
  const currency = config.currency ?? 'USD';

  const scope = buildInitialScope(fields, inputs);

  // 1. Evaluate lookup tables into scope
  for (const table of config.lookupTables ?? []) {
    scope[table.id] = evaluateLookupTable(table, scope);
  }

  // 2. Evaluate derived variables in topological order (detects cycles)
  const derivedValues: Record<string, RuleValue> = {};
  if (config.derivedVariables?.length) {
    const { ordered } = resolveDerivedVariablesOrder(config.derivedVariables);
    for (const item of ordered) {
      const val = evaluateAst(item.ast, scope);
      scope[item.def.id] = val;
      derivedValues[item.def.id] = val;
    }
  }

  // 3. Evaluate section & field conditional visibility
  const visibleSectionIds: string[] = [];
  const hiddenSectionFieldIds = new Set<string>();
  for (const section of sections) {
    const isVisible = section.visibleWhen
      ? Boolean(evaluateAst(parseExpression(section.visibleWhen), scope))
      : true;
    if (isVisible) {
      visibleSectionIds.push(section.id);
    } else {
      for (const fid of section.fieldIds) {
        hiddenSectionFieldIds.add(fid);
      }
    }
  }

  const visibleFieldIds: string[] = [];
  const visibleFieldSet = new Set<string>();
  for (const field of fields) {
    if (hiddenSectionFieldIds.has(field.id)) continue;
    const isVisible = field.visibleWhen
      ? Boolean(evaluateAst(parseExpression(field.visibleWhen), scope))
      : true;
    if (isVisible) {
      visibleFieldIds.push(field.id);
      visibleFieldSet.add(field.id);
    }
  }

  // 4. Field & custom validation rules (only for visible fields)
  const validationErrors: { fieldId: string; message: string }[] = [];
  for (const field of fields) {
    if (!visibleFieldSet.has(field.id)) continue;
    const val = inputs[field.id] !== undefined ? inputs[field.id] : field.defaultValue;
    if (
      field.required &&
      (val === undefined || val === null || String(val).trim() === '')
    ) {
      validationErrors.push({
        fieldId: field.id,
        message: `${field.label} is required`,
      });
      continue;
    }
    if (
      (field.type === 'number' || field.type === 'range') &&
      val !== undefined &&
      val !== null
    ) {
      const num = Number(val);
      if (!Number.isFinite(num)) {
        validationErrors.push({
          fieldId: field.id,
          message: `${field.label} must be a valid number`,
        });
      } else {
        if (field.min !== undefined && num < field.min) {
          validationErrors.push({
            fieldId: field.id,
            message: `${field.label} must be at least ${field.min}`,
          });
        }
        if (field.max !== undefined && num > field.max) {
          validationErrors.push({
            fieldId: field.id,
            message: `${field.label} must be at most ${field.max}`,
          });
        }
      }
    }
  }

  for (const rule of config.validationRules ?? []) {
    if (rule.fieldId && !visibleFieldSet.has(rule.fieldId)) continue;
    const ok = Boolean(evaluateAst(parseExpression(rule.condition), scope));
    if (!ok) {
      validationErrors.push({
        fieldId: rule.fieldId ?? '_form',
        message: rule.message,
      });
    }
  }

  // 5. Deterministic pricing calculation
  let subtotal = 0;
  const breakdown: { label: string; amount: number }[] = [];

  const unitField =
    fields.find((f) => f.id === pricing.unitFieldId) ??
    fields.find((f) => f.type === 'number' || f.type === 'range');
  const rawQty = unitField
    ? inputs[unitField.id] ?? unitField.defaultValue ?? 0
    : 0;
  const qty = Number.isFinite(Number(rawQty)) ? Math.max(0, Number(rawQty)) : 0;

  if (pricing.mode === 'formula' && pricing.formula) {
    const raw = evaluateAst(parseExpression(pricing.formula), scope);
    if (typeof raw !== 'number' || !Number.isFinite(raw)) {
      throw new RulesEngineError(
        'TYPE_MISMATCH',
        'Pricing formula must evaluate to a finite number',
      );
    }
    const formulaAmount = roundDecimal(raw, decimals, roundingMode);
    subtotal = addMoney(subtotal, formulaAmount, decimals);
    breakdown.push({ label: 'Calculated price', amount: formulaAmount });
  } else if (pricing.mode === 'tiered' && pricing.tiers?.length) {
    if (pricing.tierMode === 'progressive') {
      let remaining = qty;
      let prevCap = 0;
      for (const tier of pricing.tiers) {
        if (remaining <= 0) break;
        const cap = tier.upTo === null ? Infinity : Math.max(0, tier.upTo - prevCap);
        const unitsInTier = Math.min(remaining, cap);
        if (unitsInTier > 0) {
          const lineAmount = multiplyMoney(
            unitsInTier,
            tier.unitRate,
            decimals,
            roundingMode,
          );
          subtotal = addMoney(subtotal, lineAmount, decimals);
          breakdown.push({
            label: `${unitsInTier} units @ ${tier.unitRate}`,
            amount: lineAmount,
          });
          remaining -= unitsInTier;
        }
        if (tier.upTo !== null) prevCap = tier.upTo;
      }
    } else {
      const tier =
        pricing.tiers.find((t) => t.upTo === null || qty <= t.upTo) ??
        pricing.tiers[pricing.tiers.length - 1];
      if (tier) {
        const lineAmount = multiplyMoney(qty, tier.unitRate, decimals, roundingMode);
        subtotal = addMoney(subtotal, lineAmount, decimals);
        breakdown.push({
          label: `${qty} units @ ${tier.unitRate}`,
          amount: lineAmount,
        });
      }
    }
  } else if ((pricing.unitRate ?? 0) > 0 && qty > 0) {
    const lineAmount = multiplyMoney(
      qty,
      pricing.unitRate ?? 0,
      decimals,
      roundingMode,
    );
    subtotal = addMoney(subtotal, lineAmount, decimals);
    breakdown.push({
      label: `${unitField?.label ?? 'Quantity'} (${qty})`,
      amount: lineAmount,
    });
  }

  if ((pricing.baseFee ?? 0) > 0) {
    const fee = roundDecimal(pricing.baseFee ?? 0, decimals, roundingMode);
    subtotal = addMoney(subtotal, fee, decimals);
    breakdown.push({ label: 'Base fee', amount: fee });
  }

  // Option price deltas (only for visible fields)
  for (const field of fields) {
    if (!visibleFieldSet.has(field.id) || !field.options?.length) continue;
    const selected =
      inputs[field.id] !== undefined ? inputs[field.id] : field.defaultValue;
    const selectedValues = Array.isArray(selected)
      ? selected.map(String)
      : selected !== undefined && selected !== null
        ? [String(selected)]
        : [];
    for (const opt of field.options) {
      if (selectedValues.includes(opt.value) && opt.priceDelta) {
        const delta = roundDecimal(opt.priceDelta, decimals, roundingMode);
        subtotal = addMoney(subtotal, delta, decimals);
        breakdown.push({ label: opt.label, amount: delta });
      }
    }
  }

  // 6. Evaluate recommendation / eligibility / add-on decision rules
  const decisions: EvaluatedDecision[] = [];
  for (const rule of config.decisionRules ?? []) {
    const matched = Boolean(evaluateAst(parseExpression(rule.condition), scope));
    if (matched) {
      const delta = rule.priceDelta
        ? roundDecimal(rule.priceDelta, decimals, roundingMode)
        : 0;
      if (delta !== 0) {
        subtotal = addMoney(subtotal, delta, decimals);
        breakdown.push({ label: rule.label, amount: delta });
      }
      decisions.push({
        id: rule.id,
        outcomeType: rule.outcomeType,
        label: rule.label,
        explanation: rule.explanation.replace(/\{\{(shortBy|nextPack)\}\}/g,(token,key:string)=>typeof derivedValues[key]==="number"?String(derivedValues[key]):token),
        priceDelta: delta,
      });
    }
  }

  const total = roundDecimal(subtotal, decimals, roundingMode);
  const spread = pricing.rangeSpreadPercent ?? 0;
  const rangeMin =
    config.results?.showRange && spread > 0
      ? roundDecimal(total * (1 - spread / 100), decimals, roundingMode)
      : null;
  const rangeMax =
    config.results?.showRange && spread > 0
      ? roundDecimal(total * (1 + spread / 100), decimals, roundingMode)
      : null;

  return {
    isSample: true,
    sideEffectsRecorded: false,
    currency,
    subtotal: total,
    total,
    rangeMin,
    rangeMax,
    breakdown,
    validationErrors,
    visibleFieldIds,
    visibleSectionIds,
    derivedValues,
    decisions,
  };
}
