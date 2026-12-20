import { useState } from "react";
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
  const count = !["hours", "kilograms", "metres"].includes(unit);
  const valid =
    !!price &&
    !!fee &&
    +price >= 0 &&
    +fee >= 0 &&
    +sample > 0 &&
    (!count || Number.isInteger(+sample));
  return (
    <form
      className="panel lib-card unit-starter"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid || busy) return;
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
                defaultValue: 1,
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
              mode: "per_unit",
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
        {valid
          ? sample +
            " × " +
            price +
            " + " +
            fee +
            " ≈ " +
            currency +
            " " +
            (+sample * +price + +fee).toFixed(2)
          : "Enter your prices and a valid quantity."}
      </output>
      <Button type="submit" disabled={busy || !valid}>
        Create private draft
      </Button>
    </form>
  );
}
