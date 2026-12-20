import { useState } from "react";
import { addMoney, multiplyMoney } from "../../../../../api/src/rules/decimal";
import { Button } from "../../controls";

export function UnitStarter({
  busy,
  save,
}: {
  busy: boolean;
  save: (name: string, config: Record<string, unknown>) => void;
}) {
  const [unit, setUnit] = useState("items"),
    [price, setPrice] = useState(""),
    [fee, setFee] = useState("0"),
    [currency, setCurrency] = useState("USD"),
    [sample, setSample] = useState("10");
  const [discount, changeDiscount] = useState(false);
  const [threshold, setThreshold] = useState("100");
  const [lower, setLower] = useState("");
  const [mode, setMode] = useState("");
  const count = !["hours", "kilograms", "metres"].includes(unit);
  const valid =
    !!price &&
    !!fee &&
    +price >= 0 &&
    +fee >= 0 &&
    [price, fee, sample].every(
      (v) => /^\d+(\.\d{1,2})?$/.test(v) && Number(v) <= 1000000,
    ) &&
    (!discount ||
      (Number.isInteger(+threshold) &&
        +threshold > 0 &&
        +threshold < 1000000 &&
        /^\d+(\.\d{1,2})?$/.test(lower) &&
        +lower < +price)) &&
    +sample > 0 &&
    (!count || Number.isInteger(+sample));
  const estimate = (all: boolean) => {
    const quantity = +sample;
    if (!discount || quantity <= +threshold)
      return addMoney(multiplyMoney(quantity, +price), +fee);
    return addMoney(
      +fee,
      all
        ? multiplyMoney(quantity, +lower)
        : addMoney(
            multiplyMoney(+threshold, +price),
            multiplyMoney(quantity - +threshold, +lower),
          ),
    );
  };
  const canSave = valid && (!discount || !!mode);
  return (
    <form
      className="panel lib-card unit-starter"
      onSubmit={(e) => {
        e.preventDefault();
        if (!canSave || busy) return;
        const name = String(new FormData(e.currentTarget).get("title")).trim();
        if (name)
          save(name, {
            schemaVersion: "1.0",
            currency,
            fields: [
              {
                id: "quantity",
                label: "How many " + unit + "?",
                type: "number",
                required: true,
                min: count ? 1 : 0.01,
                step: count ? 1 : 0.01,
                defaultValue: +sample,
                max: 1000000,
              },
            ],
            validationRules: count
              ? [
                  {
                    id: "wholeUnits",
                    condition: "quantity == floor(quantity)",
                    fieldId: "quantity",
                    message: "Enter a whole number.",
                  },
                ]
              : [],
            pricing: {
              mode: discount ? "tiered" : "per_unit",
              ...(discount
                ? {
                    tierMode: mode,
                    tiers: [
                      { upTo: +threshold, unitRate: +price },
                      { upTo: null, unitRate: +lower },
                    ],
                  }
                : {}),
              unitFieldId: "quantity",
              unitRate: +price,
              baseFee: +fee,
              decimals: 2,
            },
          });
      }}
    >
      <h2>Set a price per unit</h2>
      <label>
        Tool name
        <input
          name="title"
          placeholder="Weekend equipment hire"
          pattern=".*[^ ].*"
          maxLength={120}
          required
        />
      </label>
      <label>
        What do customers enter?
        <select value={unit} onChange={(e) => setUnit(e.target.value)}>
          {[
            "items",
            "guests",
            "days",
            "hours",
            "kilograms",
            "metres",
            "copies",
          ].map((u) => (
            <option key={u}>{u}</option>
          ))}
        </select>
      </label>
      <label>
        Currency
        <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
          {["USD", "PKR", "GBP", "EUR", "CAD", "AUD", "AED", "INR", "SAR"].map(
            (c) => (
              <option key={c}>{c}</option>
            ),
          )}
        </select>
        <small>Changing currency does not convert your rates.</small>
      </label>
      <label>
        Price per {unit === "copies" ? "copy" : unit.slice(0, -1)}
        <input
          required
          type="number"
          min="0"
          step="0.01"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
      </label>
      <label>
        One-time fee
        <input
          required
          type="number"
          min="0"
          step="0.01"
          value={fee}
          onChange={(e) => setFee(e.target.value)}
        />
      </label>
      <label>
        <input
          type="checkbox"
          checked={discount}
          onChange={(e) => {
            changeDiscount(e.target.checked);
            setMode("");
          }}
        />{" "}
        Offer a lower price for larger orders
      </label>
      {discount && (
        <fieldset>
          <legend>How should the discount work?</legend>
          <label>
            First units at the regular price
            <input
              required
              type="number"
              min={1}
              max={999999}
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
            />
          </label>
          <label>
            Lower unit price
            <input
              required
              type="number"
              min={0}
              step="0.01"
              value={lower}
              onChange={(e) => setLower(e.target.value)}
            />
          </label>
          <label>
            <input
              type="radio"
              name="discount"
              required
              checked={mode === "flat"}
              onChange={() => setMode("flat")}
            />{" "}
            Discount all units above the order threshold{" "}
            {valid && " · " + currency + " " + estimate(true).toFixed(2)}
          </label>
          <label>
            <input
              type="radio"
              name="discount"
              required
              checked={mode === "progressive"}
              onChange={() => setMode("progressive")}
            />{" "}
            Discount only the extra units{" "}
            {valid && " · " + currency + " " + estimate(false).toFixed(2)}
          </label>
          {valid && +sample <= +threshold && (
            <small>
              Try a quantity above {threshold} to compare both totals.
            </small>
          )}
        </fieldset>
      )}
      <label>
        Try a quantity
        <input
          required
          type="number"
          min={count ? 1 : 0.01}
          step={count ? 1 : 0.01}
          value={sample}
          onChange={(e) => setSample(e.target.value)}
        />
      </label>
      <output aria-live="polite">
        {canSave
          ? sample +
            " " +
            unit +
            " including the one-time fee · " +
            currency +
            " " +
            estimate(mode === "flat").toFixed(2)
          : "Check the prices, quantity and discount choice."}
      </output>
      <Button type="submit" disabled={busy || !canSave}>
        Create private draft
      </Button>
    </form>
  );
}
