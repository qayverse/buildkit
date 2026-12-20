import { questionLabel } from "../public-runtime/option-price";
import "./quote-options.css";
export function QuoteOptions({
  f,
  value,
  update,
  price,
  wedding,
  disabled,
}: {
  f: {
    id: string;
    type: string;
    label: string;
    required?: boolean;
    options?: {
      value: string;
      label: string;
      description?: string;
      priceDelta?: number;
    }[];
  };
  value: string;
  update: (value: string) => void;
  price: (amount?: number) => string;
  wedding: boolean;
  disabled: boolean;
}) {
  const multi = f.type === "multi_select";
  const chosen = value.split(",").filter(Boolean);
  return (
    <fieldset disabled={disabled} className="quote-options">
      <legend>
        {questionLabel(f.label, wedding)}
        {f.required ? " *" : ""}
      </legend>
      {f.options?.map((o) => (
        <label key={o.value} className="check">
          <input
            type={multi ? "checkbox" : "radio"}
            name={f.id}
            required={!multi && f.required}
            checked={multi ? chosen.includes(o.value) : value === o.value}
            onChange={(e) =>
              update(
                !multi
                  ? o.value
                  : e.target.checked
                    ? [...chosen, o.value].join(",")
                    : chosen.filter((v) => v !== o.value).join(","),
              )
            }
          />
          <span className="quote-option-name">
            {o.label}
            {o.description && <small>{o.description}</small>}
          </span>
          {!!o.priceDelta && (
            <strong className="quote-option-price">
              {price(o.priceDelta)}
            </strong>
          )}
        </label>
      ))}
    </fieldset>
  );
}
