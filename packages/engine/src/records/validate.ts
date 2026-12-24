import type { RecordFieldConfig, RecordFieldType, RecordSelectOption, RecordTransition } from "@agenteschat/db";
import { ValidationError } from "../errors";

/** Limits of the record store (ADR B005). They protect the model's context and the instance, not the schema. */
export const RECORD_LIMITS = {
  queryRows: 200,
  queryBytes: 64_000,
  rowBytes: 16_000,
  textChars: 4_000,
  longTextChars: 16_000,
  fieldsPerTable: 64,
  tablesPerOrg: 100,
  optionsPerField: 100,
  transitionsPerField: 200,
  csvRows: 10_000,
  historyPage: 100,
} as const;

export const RECORD_FIELD_TYPES = [
  "text",
  "long_text",
  "number",
  "date",
  "boolean",
  "select",
  "multi_select",
  "reference",
  "attachment",
] as const satisfies readonly RecordFieldType[];

export const RECORD_NAME_RE = /^[a-z][a-z0-9_]{1,48}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export const isRecordFieldType = (value: unknown): value is RecordFieldType =>
  typeof value === "string" && (RECORD_FIELD_TYPES as readonly string[]).includes(value);

/** Deterministic ASCII snake_case derived from a human label (Spanish accented labels included). */
export function suggestRecordName(label: string): string {
  let s = label
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/_+/g, "_");
  if (!/^[a-z]/.test(s)) s = s.length > 0 ? `r_${s}` : "registro";
  s = s.slice(0, 48).replace(/_+$/g, "");
  if (s.length < 2) s = `${s}_`;
  return s;
}

/** The next free name on a taken set: `base`, `base_2`, `base_3`… within 48 characters. */
export function uniqueRecordName(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; n < 10_000; n++) {
    const suffix = `_${n}`;
    const candidate = `${base.slice(0, 48 - suffix.length).replace(/_+$/g, "")}${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
  throw new ValidationError("No free name available", "records.name_exhausted");
}

/** A given name must conform; otherwise the message names the canonical form it suggests. */
export function checkRecordName(given: unknown, what: "table" | "field" | "option"): string {
  const name = typeof given === "string" ? given.trim() : "";
  if (RECORD_NAME_RE.test(name)) return name;
  const suggestion = suggestRecordName(typeof given === "string" ? given : what);
  throw new ValidationError(
    `Invalid ${what} name ${JSON.stringify(name)}: use ASCII snake_case starting with a letter, 2 to 49 characters (for example "${suggestion}")`,
    "records.invalid_name",
    { name, suggestion },
  );
}

const asStrings = (value: unknown): string[] | null =>
  Array.isArray(value) && value.every((v) => typeof v === "string") ? (value as string[]) : null;

function normalizeOptions(raw: unknown): RecordSelectOption[] {
  if (!Array.isArray(raw) || raw.length === 0)
    throw new ValidationError("A select field needs config.options (at least one)", "records.options_missing");
  if (raw.length > RECORD_LIMITS.optionsPerField)
    throw new ValidationError(`At most ${RECORD_LIMITS.optionsPerField} options`, "records.options_limit");
  const taken = new Set<string>();
  const out: RecordSelectOption[] = [];
  for (const item of raw) {
    const entry = typeof item === "string" ? { label: item } : (item as Record<string, unknown>);
    const label = typeof entry?.label === "string" ? entry.label.trim() : "";
    if (!label) throw new ValidationError("Every option needs a label", "records.option_label");
    if (label.length > 120) throw new ValidationError("Option label is too long", "records.option_label");
    const id =
      typeof entry?.id === "string" && entry.id.trim() !== ""
        ? checkRecordName(entry.id, "option")
        : uniqueRecordName(suggestRecordName(label), taken);
    if (taken.has(id)) throw new ValidationError(`Duplicate option id ${id}`, "records.option_duplicate");
    taken.add(id);
    out.push({ id, label });
  }
  return out;
}

function normalizeTransitions(raw: unknown, optionIds: Set<string>): RecordTransition[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) throw new ValidationError("config.transitions must be a list", "records.transitions_shape");
  if (raw.length > RECORD_LIMITS.transitionsPerField)
    throw new ValidationError(`At most ${RECORD_LIMITS.transitionsPerField} transitions`, "records.transitions_limit");
  const out: RecordTransition[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const entry = (item ?? {}) as Record<string, unknown>;
    const from = typeof entry.from === "string" ? entry.from.trim() : "";
    const to = typeof entry.to === "string" ? entry.to.trim() : "";
    if (!optionIds.has(from) || !optionIds.has(to))
      throw new ValidationError(
        `Transition ${JSON.stringify(from)} → ${JSON.stringify(to)} names an option the field lacks`,
        "records.transition_unknown_option",
      );
    if (from === to) throw new ValidationError(`Transition ${from} → ${to} changes nothing`, "records.transition_noop");
    const key = `${from}>${to}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ from, to, ...(entry.sensitive === true ? { sensitive: true } : {}) });
  }
  return out;
}

/** Normalizes and checks a field's config against its type (options, transitions, default, reference target). */
export function normalizeFieldConfig(type: RecordFieldType, raw: unknown): RecordFieldConfig {
  const input = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  switch (type) {
    case "select":
    case "multi_select": {
      const options = normalizeOptions(input.options);
      const ids = new Set(options.map((o) => o.id));
      const config: RecordFieldConfig = { options };
      if (type === "select") {
        const transitions = normalizeTransitions(input.transitions, ids);
        if (transitions.length > 0) config.transitions = transitions;
      } else if (input.transitions !== undefined) {
        throw new ValidationError("Only a select field carries transitions", "records.transitions_not_select");
      }
      if (input.default !== undefined && input.default !== null) {
        if (type === "select") {
          if (typeof input.default !== "string" || !ids.has(input.default))
            throw new ValidationError("config.default must be one of the field's options", "records.default_invalid");
          config.default = input.default;
        } else {
          const def = asStrings(input.default);
          if (!def || def.some((v) => !ids.has(v)))
            throw new ValidationError(
              "config.default must be a list of the field's options",
              "records.default_invalid",
            );
          config.default = def;
        }
      }
      return config;
    }
    case "reference": {
      const tableId = typeof input.table_id === "string" ? input.table_id.trim() : "";
      if (!UUID_RE.test(tableId))
        throw new ValidationError(
          "A reference field needs config.table_id (the target table's id)",
          "records.reference_target",
        );
      return { table_id: tableId, ...(input.multiple === true ? { multiple: true } : {}) };
    }
    case "attachment":
      return input.multiple === true ? { multiple: true } : {};
    case "text":
    case "long_text":
    case "number":
    case "date":
    case "boolean": {
      const config: RecordFieldConfig = {};
      if (input.default !== undefined && input.default !== null) {
        validateScalar(type, input.default, true);
        config.default = input.default as RecordFieldConfig["default"];
      }
      return config;
    }
  }
}

function validateDate(value: string): boolean {
  const match = DATE_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

function validateScalar(type: RecordFieldType, value: unknown, forDefault = false): void {
  const fail = (expected: string) =>
    new ValidationError(
      `Value for a ${type} field must be ${expected}${forDefault ? " (it is the field's default)" : ""}`,
      "records.invalid_value",
    );
  switch (type) {
    case "text":
      if (typeof value !== "string") throw fail("text");
      if (value.length > RECORD_LIMITS.textChars)
        throw new ValidationError(
          `Text is longer than ${RECORD_LIMITS.textChars} characters`,
          "records.value_too_long",
        );
      return;
    case "long_text":
      if (typeof value !== "string") throw fail("text");
      if (value.length > RECORD_LIMITS.longTextChars)
        throw new ValidationError(
          `Long text is longer than ${RECORD_LIMITS.longTextChars} characters`,
          "records.value_too_long",
        );
      return;
    case "number":
      if (typeof value !== "number" || !Number.isFinite(value)) throw fail("a finite number");
      return;
    case "date":
      if (typeof value !== "string" || !validateDate(value)) throw fail("an ISO date (YYYY-MM-DD)");
      return;
    case "boolean":
      if (typeof value !== "boolean") throw fail("true or false");
      return;
    case "attachment": {
      const list = Array.isArray(value) ? value : [value];
      if (list.length === 0 || !list.every((v) => typeof v === "string" && UUID_RE.test(v)))
        throw fail("a Drive file id");
      return;
    }
    default:
      return;
  }
}

export interface RecordFieldDef {
  id: string;
  name: string;
  label: string;
  type: RecordFieldType;
  required: boolean;
  unique: boolean;
  position: number;
  config: RecordFieldConfig;
  archivedAt: Date | null;
}

const isEmpty = (value: unknown) =>
  value === undefined ||
  value === null ||
  (typeof value === "string" && value.trim() === "") ||
  (Array.isArray(value) && value.length === 0);

/** Checks one field's value by type (select/options, reference shape, attachments, scalar limits). */
export function validateFieldValue(field: RecordFieldDef, value: unknown, forDefault = false): void {
  if (value === undefined || value === null) return;
  switch (field.type) {
    case "select": {
      const ids = new Set((field.config.options ?? []).map((o) => o.id));
      if (typeof value !== "string" || !ids.has(value))
        throw new ValidationError(
          `Field "${field.label}" (${field.name}) must be one of: ${[...ids].join(", ")}`,
          "records.invalid_option",
        );
      return;
    }
    case "multi_select": {
      const ids = new Set((field.config.options ?? []).map((o) => o.id));
      const list = asStrings(value);
      if (!list || list.some((v) => !ids.has(v)))
        throw new ValidationError(
          `Field "${field.label}" (${field.name}) must be a list of: ${[...ids].join(", ")}`,
          "records.invalid_option",
        );
      if (new Set(list).size !== list.length)
        throw new ValidationError(`Field "${field.name}" repeats an option`, "records.invalid_option");
      return;
    }
    case "reference": {
      const multiple = field.config.multiple === true;
      const list = multiple ? asStrings(value) : value === undefined || value === null ? [] : [value];
      if (!list || list.length === 0 || !list.every((v) => typeof v === "string" && UUID_RE.test(v)))
        throw new ValidationError(
          `Field "${field.label}" (${field.name}) must be ${multiple ? "a list of row ids" : "a row id"} of the referenced table`,
          "records.invalid_reference",
        );
      return;
    }
    default:
      validateScalar(field.type, value, forDefault);
  }
}

/** Checks a required field is present and not empty. */
function requirePresent(field: RecordFieldDef, value: unknown) {
  if (!field.required) return;
  if (isEmpty(value))
    throw new ValidationError(`Field "${field.label}" (${field.name}) is required`, "records.required", {
      field: field.name,
    });
}

/** Validates a complete new row: known live fields, types, required, defaults; returns the cleaned data. */
export function validateInsertData(
  liveFields: RecordFieldDef[],
  archivedFieldNames: ReadonlySet<string>,
  raw: unknown,
): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw new ValidationError("data must be an object of field values", "records.data_shape");
  const input = raw as Record<string, unknown>;
  const known = new Map(liveFields.map((f) => [f.name, f]));
  for (const key of Object.keys(input)) {
    if (!known.has(key)) {
      if (archivedFieldNames.has(key))
        throw new ValidationError(`Field "${key}" is archived and accepts no new values`, "records.field_archived");
      throw new ValidationError(`Unknown field "${key}"`, "records.unknown_field", { field: key });
    }
  }
  const data: Record<string, unknown> = {};
  for (const field of liveFields) {
    let value = input[field.name];
    if (value === undefined && field.config.default !== undefined && field.config.default !== null)
      value = field.config.default;
    requirePresent(field, value);
    validateFieldValue(field, value);
    if (value !== undefined && value !== null) data[field.name] = value;
  }
  const bytes = new TextEncoder().encode(JSON.stringify(data)).byteLength;
  if (bytes > RECORD_LIMITS.rowBytes)
    throw new ValidationError(`Row payload exceeds ${RECORD_LIMITS.rowBytes} bytes`, "records.row_too_large");
  return data;
}

export interface CrossedTransition {
  field: RecordFieldDef;
  from: string;
  to: string;
  sensitive: boolean;
}

/**
 * Validates a patch update over a live row: known live fields, types, required kept, transitions along declared edges.
 * Returns the merged data and the transitions crossed (with whether they are sensitive).
 */
export function validateUpdateData(
  liveFields: RecordFieldDef[],
  archivedFieldNames: ReadonlySet<string>,
  before: Record<string, unknown>,
  raw: unknown,
): { data: Record<string, unknown>; crossed: CrossedTransition[] } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw new ValidationError("values must be an object of field values to change", "records.data_shape");
  const input = raw as Record<string, unknown>;
  if (Object.keys(input).length === 0)
    throw new ValidationError("values is empty: nothing to change", "records.no_changes");
  const known = new Map(liveFields.map((f) => [f.name, f]));
  for (const key of Object.keys(input)) {
    if (!known.has(key)) {
      if (archivedFieldNames.has(key))
        throw new ValidationError(`Field "${key}" is archived and accepts no new values`, "records.field_archived");
      throw new ValidationError(`Unknown field "${key}"`, "records.unknown_field", { field: key });
    }
  }
  const data: Record<string, unknown> = { ...before };
  for (const [key, value] of Object.entries(input)) {
    if (value === null) delete data[key];
    else data[key] = value;
  }
  const crossed: CrossedTransition[] = [];
  for (const field of liveFields) {
    const value = data[field.name];
    requirePresent(field, value);
    if (!(field.name in input)) continue;
    validateFieldValue(field, value);
    const old = before[field.name];
    const changed = JSON.stringify(old ?? null) !== JSON.stringify(value ?? null);
    if (!changed) continue;
    const transitions = field.config.transitions ?? [];
    if (field.type === "select" && transitions.length > 0 && old !== undefined && old !== null) {
      const next = typeof value === "string" ? value : "";
      const edge = transitions.find((t) => t.from === old && t.to === next);
      if (!edge)
        throw new ValidationError(
          `Transition ${String(old)} → ${next || "(empty)"} is not declared for "${field.name}" (${field.label}); allowed: ${transitions
            .map((t) => `${t.from}→${t.to}`)
            .join(", ")}`,
          "records.invalid_transition",
          { field: field.name },
        );
      if (edge.sensitive) crossed.push({ field, from: String(old), to: next, sensitive: true });
    }
  }
  const bytes = new TextEncoder().encode(JSON.stringify(data)).byteLength;
  if (bytes > RECORD_LIMITS.rowBytes)
    throw new ValidationError(`Row payload exceeds ${RECORD_LIMITS.rowBytes} bytes`, "records.row_too_large");
  return { data, crossed };
}
