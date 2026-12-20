type Quantity = { id: string; label: string };
export function optionPrice(
  amount: number | undefined,
  currency: string | undefined,
  by: string | undefined,
  fields: Quantity[],
  perGuest = false,
) {
  if (!amount || !Number.isFinite(amount)) return "";
  const code = currency && /^[A-Z]{3}$/.test(currency) ? currency : "USD";
  const formatted =
    (code === "PKR" ? "Rs. " : code + " ") +
    Math.abs(amount).toLocaleString("en-US", { maximumFractionDigits: 6 });
  const quantity = fields.find((f) => f.id === by)?.label.trim();
  const unit = perGuest
    ? "guest"
    : quantity
        ?.replace(/^how many\s+/i, "")
        .replace(/\?$/, "")
        .trim();
  const singular = unit?.replace(
    /^(guests|people|persons|hours|items|days|copies|units|nights|seats)$/i,
    (word) =>
      word.toLowerCase() === "people"
        ? "person"
        : word.toLowerCase() === "copies"
          ? "copy"
          : word.slice(0, -1).toLowerCase(),
  );
  return (
    (amount < 0 ? "− " : unit ? "" : "+ ") +
    formatted +
    (unit ? " per " + singular : "")
  );
}
export const questionLabel = (label: string, wedding: boolean) =>
  wedding ? label.replace(/^\d+\s*·\s*/, "") : label;
