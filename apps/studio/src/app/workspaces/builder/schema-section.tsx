"use client";
import { useEffect, useState } from "react";
import { Button } from "../../controls";
import { ArrowUp, Plus, Trash2 } from "lucide-react";
import { useFeedback } from "../../feedback";
import { Dropdown } from "../../dropdown";
type Schema = {
  type?: string | string[];
  title?: string;
  description?: string;
  properties?: Record<string, Schema>;
  additionalProperties?: Schema | boolean;
  items?: Schema;
  anyOf?: Schema[];
  enum?: unknown[];
  default?: unknown;
  minimum?: number;
  maximum?: number;
  minItems?: number;
  maxItems?: number;
  maxLength?: number;
  format?: string;
  $ref?: string;
  $defs?: Record<string, Schema>;
};
function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
function resolve(schema: Schema, root: Schema): Schema {
  if (schema.$ref?.startsWith("#/$defs/"))
    return root.$defs?.[schema.$ref.slice(8)] ?? schema;
  return schema.anyOf
    ? resolve(
        schema.anyOf.find((item) => item.type !== "null") ?? schema.anyOf[0],
        root,
      )
    : schema;
}
function initial(raw: Schema, root: Schema): unknown {
  const schema = resolve(raw, root);
  if (schema.default !== undefined) return structuredClone(schema.default);
  if (schema.enum) return schema.enum[0];
  if (schema.type === "object")
    return Object.fromEntries(
      Object.entries(schema.properties ?? {})
        .filter(([, value]) => value.default !== undefined)
        .map(([key, value]) => [key, initial(value, root)]),
    );
  if (schema.type === "array") return [];
  if (schema.type === "boolean") return false;
  if (schema.type === "number" || schema.type === "integer")
    return schema.minimum ?? 0;
  return "";
}
const human = (name: string) =>
  name
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/^./, (letter) => letter.toUpperCase());
let schemaRequest: Promise<Schema> | undefined;
function loadSchema() {
  return (schemaRequest ??= fetch("/api/schemas", { cache: "no-store" })
    .then(async (response) => {
      if (!response.ok) throw Error();
      return response.json() as Promise<Schema>;
    })
    .catch((error) => {
      schemaRequest = undefined;
      throw error;
    }));
}
export function SchemaSection({
  label,
  name,
  value,
  change,
  disabled = false,
}: {
  disabled?: boolean;
  label: string;
  name: string;
  value: unknown;
  change: (value: unknown) => void;
}) {
  const [root, set] = useState<Schema>();
  const [error, warn] = useState("");
  useEffect(() => {
    let active = true;
    loadSchema()
      .then((schema) => {
        if (active) set(schema);
      })
      .catch(() => {
        if (active) warn("Settings could not load. Reload the page to retry.");
      });
    return () => {
      active = false;
    };
  }, []);
  const schema =
    name === "options"
      ? root?.properties?.fields?.items?.properties?.options
      : root?.properties?.[name];
  return (
    <details className="schema-section">
      <summary>{label}</summary>
      {error && <p role="alert">{error}</p>}
      {root && schema ? (
        <fieldset
          disabled={disabled}
          aria-label={label}
          style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
        >
          <Editor
            label={label}
            schema={schema}
            root={root}
            value={value}
            change={change}
          />
        </fieldset>
      ) : (
        !error && <p role="status">Loading settings…</p>
      )}
    </details>
  );
}
function Editor({
  label,
  schema: raw,
  root,
  value,
  change,
  depth = 0,
}: {
  label: string;
  schema: Schema;
  root: Schema;
  value: unknown;
  change: (value: unknown) => void;
  depth?: number;
}) {
  const { confirm } = useFeedback();
  const schema = resolve(raw, root);
  if (raw.anyOf?.some((choice) => choice.type === "null"))
    return (
      <fieldset>
        <legend>{label}</legend>
        <label>
          <input
            type="checkbox"
            checked={value === null}
            onChange={(event) =>
              change(event.target.checked ? null : initial(schema, root))
            }
          />
          No upper limit or value
        </label>
        {value !== null && (
          <Editor
            label={label}
            schema={schema}
            root={root}
            value={value}
            change={change}
            depth={depth}
          />
        )}
      </fieldset>
    );
  if (raw.anyOf && raw.anyOf.length > 1) {
    const choices = raw.anyOf.filter(
      (choice) => typeof choice.type === "string",
    );
    const selected =
      choices.find((choice) => choice.type === typeof value) ?? choices[0];
    if (selected)
      return (
        <fieldset>
          <legend>{label}</legend>
          <Dropdown
            label={label + " value type"}
            value={String(selected.type)}
            options={choices.map((choice) => String(choice.type))}
            onChange={(type) =>
              change(
                initial(
                  choices.find((choice) => choice.type === type) ?? selected,
                  root,
                ),
              )
            }
          />
          <Editor
            label={label}
            schema={selected}
            root={root}
            value={value}
            change={change}
            depth={depth}
          />
        </fieldset>
      );
  }
  if (depth > 8)
    return <p>Review nested settings in the saved configuration.</p>;
  if (schema.type === "object") {
    const record = object(value);
    if (typeof schema.additionalProperties === "object")
      return (
        <fieldset>
          <legend>{label}</legend>
          {Object.entries(record).map(([key, entry], index) => (
            <div key={index}>
              <label>
                {label} field ID
                <input
                  value={key}
                  maxLength={64}
                  onChange={(event) => {
                    const name = event.target.value;
                    if (name in record && name !== key) return;
                    const next = { ...record };
                    delete next[key];
                    next[name] = entry;
                    change(next);
                  }}
                />
              </label>
              <Editor
                label={key + " value"}
                schema={
                  typeof schema.additionalProperties === "object"
                    ? schema.additionalProperties
                    : {}
                }
                root={root}
                value={entry}
                change={(next) => change({ ...record, [key]: next })}
                depth={depth + 1}
              />
              <Button
                variant="danger"
                onClick={async () => {
                  if (
                    !(await confirm({
                      title: "Remove field?",
                      description: "Remove " + key + " from this draft?",
                      label: "Remove field",
                      danger: true,
                    }))
                  )
                    return;
                  const next = { ...record };
                  delete next[key];
                  change(next);
                }}
              >
                <Trash2 size={15} /> Remove {key}
              </Button>
            </div>
          ))}
          <Button
            variant="outline"
            disabled={Object.keys(record).length >= 100}
            onClick={() => {
              const key = "field_" + crypto.randomUUID().slice(0, 8);
              change({
                ...record,
                [key]: initial(
                  typeof schema.additionalProperties === "object"
                    ? schema.additionalProperties
                    : {},
                  root,
                ),
              });
            }}
          >
            <Plus size={15} /> Add match field
          </Button>
        </fieldset>
      );
    return (
      <fieldset>
        <legend>{label}</legend>
        {Object.entries(schema.properties ?? {}).map(([key, property]) => (
          <Editor
            key={key}
            label={human(key)}
            schema={property}
            root={root}
            value={record[key] ?? property.default}
            change={(next) => change({ ...record, [key]: next })}
            depth={depth + 1}
          />
        ))}
      </fieldset>
    );
  }
  if (schema.type === "array") {
    const list = Array.isArray(value) ? value : [];
    const item = schema.items ?? {};
    const noun =
      label === "Steps and question order"
        ? "Step"
        : label === "Field Ids"
          ? "Question ID"
          : label;
    return (
      <fieldset>
        <legend>{label}</legend>
        {list.map((entry, index) => (
          <div className="schema-item" key={index}>
            <Editor
              label={noun + " " + (index + 1)}
              schema={item}
              root={root}
              value={entry}
              change={(next) =>
                change(
                  list.map((previous, i) => (i === index ? next : previous)),
                )
              }
              depth={depth + 1}
            />
            <div className="lib-actions">
              <Button
                variant="outline"
                disabled={index === 0}
                aria-label={"Move " + noun + " " + (index + 1) + " up"}
                onClick={() => {
                  const next = [...list];
                  [next[index - 1], next[index]] = [
                    next[index],
                    next[index - 1],
                  ];
                  change(next);
                }}
              >
                <ArrowUp size={15} /> Move up
              </Button>
              <Button
                variant="danger"
                disabled={list.length <= (schema.minItems ?? 0)}
                aria-label={"Remove " + noun + " " + (index + 1)}
                onClick={async () => {
                  if (
                    await confirm({
                      title: "Remove item?",
                      description:
                        "Remove " +
                        noun +
                        " " +
                        (index + 1) +
                        " from this draft?",
                      label: "Remove",
                      danger: true,
                    })
                  )
                    change(list.filter((_, i) => i !== index));
                }}
              >
                <Trash2 size={15} /> Remove
              </Button>
            </div>
          </div>
        ))}
        <Button
          variant="outline"
          disabled={list.length >= (schema.maxItems ?? 100)}
          onClick={() => change([...list, initial(item, root)])}
        >
          <Plus size={15} /> Add {noun}
        </Button>
      </fieldset>
    );
  }
  if (schema.enum)
    return (
      <Dropdown
        label={label}
        value={String(value ?? schema.enum[0])}
        options={schema.enum.map(String)}
        onChange={change}
      />
    );
  if (schema.type === "boolean")
    return (
      <label>
        <input
          type="checkbox"
          checked={value === true}
          onChange={(e) => change(e.target.checked)}
        />
        {label}
      </label>
    );
  if (schema.type === "number" || schema.type === "integer")
    return (
      <label>
        {label}
        <input
          type="number"
          step={schema.type === "integer" ? 1 : "any"}
          min={schema.minimum}
          max={schema.maximum}
          value={typeof value === "number" ? value : ""}
          onChange={(e) =>
            change(e.target.value === "" ? undefined : Number(e.target.value))
          }
        />
      </label>
    );
  return (
    <label>
      {label}
      <input
        maxLength={schema.maxLength ?? 1000}
        value={typeof value === "string" ? value : ""}
        onChange={(e) => change(e.target.value)}
      />
      {schema.description && <small>{schema.description}</small>}
    </label>
  );
}
