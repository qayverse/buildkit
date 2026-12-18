export const kinds = ["Quantity", "Short text", "Choice", "Number"] as const;
export type Kind = (typeof kinds)[number];
export type Field = {
  id: string;
  kind: Kind;
  label: string;
  required: boolean;
  choices: string;
  step: number;
};
export type Document = {
  version: 1;
  revision: number;
  fields: Field[];
  steps: number;
  title: string;
  resultTitle: string;
  color: string;
  progress: boolean;
};
export function newField(kind: Kind, step: number): Field {
  return {
    id: crypto.randomUUID(),
    kind,
    label: kind,
    required: true,
    choices: "Standard, Premium",
    step,
  };
}
export function initialDocument(name: string): Document {
  return {
    version: 1,
    revision: 0,
    fields: [
      {
        id: "quantity",
        kind: "Quantity",
        label: "Quantity",
        required: true,
        choices: "",
        step: 1,
      },
    ],
    steps: 1,
    title: name,
    resultTitle: "Your result",
    color: "#563cb8",
    progress: true,
  };
}
export function validDocument(d: Document) {
  return (
    d?.version === 1 &&
    Number.isSafeInteger(d.revision) &&
    d.revision >= 0 &&
    Number.isInteger(d.steps) &&
    d.steps >= 1 &&
    d.steps <= 8 &&
    Array.isArray(d.fields) &&
    d.fields.length <= 40 &&
    d.fields.filter((f) => f?.kind === "Quantity").length === 1 &&
    d.fields.every((f) => !!f && typeof f === "object") &&
    new Set(d.fields.map((f) => f.id)).size === d.fields.length &&
    d.fields.every(
      (f) =>
        typeof f.id === "string" &&
        kinds.includes(f.kind) &&
        typeof f.label === "string" &&
        f.label.length <= 64 &&
        typeof f.required === "boolean" &&
        typeof f.choices === "string" &&
        f.choices.length <= 200 &&
        Number.isInteger(f.step) &&
        f.step >= 1 &&
        f.step <= d.steps,
    ) &&
    [d.title, d.resultTitle].every(
      (v) => typeof v === "string" && v.length <= 80,
    ) &&
    /^#[0-9a-f]{6}$/i.test(d.color) &&
    typeof d.progress === "boolean"
  );
}
