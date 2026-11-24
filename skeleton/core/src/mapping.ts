import { z } from "zod";
import { KEY_RE, AppSchema } from "./city";
import { isHttpsUrl, PlaceKindSchema, RecordKindSchema, SeveritySchema, StatusSchema } from "./model";
import { fail, ok, problemsFromZod, type Problem, type Result } from "./result";
import { fold } from "./status";
import type { FieldRef } from "./values";

const Column = z.string().min(1, { message: "column names must not be empty" });

export const FieldRefSchema = z.union([
  Column,
  z.strictObject({ join: z.array(Column).min(2, { message: "a join needs at least two columns" }), separator: z.string() }),
  z.strictObject({ first: z.array(Column).min(2, { message: "a first-of list needs at least two columns" }) }),
]);

const Key = z.string().regex(KEY_RE, { message: "must be lower-case letters and digits, separated by single hyphens" });

const FIELD_NAMES = [
  "sourceId", "eventDate", "description", "address", "locality", "postcode", "lat", "lon",
  "status", "closedDate", "category", "result", "grade", "score", "tradeName", "unitCount",
] as const;
type FieldName = (typeof FIELD_NAMES)[number];

const FieldsSchema = z.strictObject({
  sourceId: FieldRefSchema,
  eventDate: FieldRefSchema,
  description: FieldRefSchema.optional(),
  address: FieldRefSchema.optional(),
  locality: FieldRefSchema.optional(),
  postcode: FieldRefSchema.optional(),
  lat: FieldRefSchema.optional(),
  lon: FieldRefSchema.optional(),
  status: FieldRefSchema.optional(),
  closedDate: FieldRefSchema.optional(),
  category: FieldRefSchema.optional(),
  result: FieldRefSchema.optional(),
  grade: FieldRefSchema.optional(),
  score: FieldRefSchema.optional(),
  tradeName: FieldRefSchema.optional(),
  unitCount: FieldRefSchema.optional(),
});

const SeverityRuleSchema = z.discriminatedUnion("rule", [
  z.strictObject({ rule: z.literal("none"), labelField: Column.optional() }),
  z.strictObject({
    rule: z.literal("map"),
    field: Column,
    map: z.record(z.string(), SeveritySchema),
    default: SeveritySchema.optional(),
  }),
]);

const PLACEHOLDER_RE = /\{([^{}]*)\}/g;

/** The column names used as `{column}` placeholders in a record URL template. */
export function templateColumns(template: string): string[] {
  return [...template.matchAll(PLACEHOLDER_RE)].map((m) => m[1] as string);
}

const BaseMappingSchema = z.strictObject({
  schemaVersion: z.literal(1),
  city: Key,
  datasetKey: Key,
  kind: RecordKindSchema,
  app: AppSchema,
  placeKind: PlaceKindSchema,
  source: z.strictObject({
    portal: z.literal("socrata"),
    domain: z.string().regex(/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/, { message: "must be a bare host name" }),
    id: z.string().regex(/^[a-z0-9]{4}-[a-z0-9]{4}$/, { message: "must be a Socrata dataset ID such as abcd-1234" }),
    landingUrl: z.string().refine(isHttpsUrl, { message: "must be an absolute https URL" }),
  }),
  place: z.strictObject({
    idScheme: Key.refine((s) => s !== "addr", { message: '"addr" is kept for address-based place IDs' }),
    idField: Column,
    officialIds: z.record(z.string().min(1), Column).optional(),
  }),
  fields: FieldsSchema,
  status: z.strictObject({
    open: z.array(z.string()),
    closed: z.array(z.string()),
    other: z.array(z.string()).optional(),
    default: StatusSchema,
  }),
  severity: SeverityRuleSchema,
  blockedFields: z.array(Column),
  privacyReview: z.array(z.strictObject({ column: Column, reason: z.string().trim().min(1) })).optional(),
  recordUrlTemplate: z.string().optional(),
  firstYear: z.int().min(1800, { message: "must be 1800 or later" }),
  notice: z.string().trim().min(1).optional(),
  freshness: z.strictObject({
    expectedUpdate: z.enum(["daily", "weekly", "monthly", "quarterly", "yearly", "irregular"]),
    staleAfterDays: z.int().positive(),
  }),
});

export type Mapping = z.infer<typeof BaseMappingSchema>;

/** Every place in a mapping that names a column, with its path. */
export function columnReferences(m: Mapping): Array<{ path: string; column: string }> {
  const refs: Array<{ path: string; column: string }> = [];
  const addRef = (path: string, ref: FieldRef): void => {
    if (typeof ref === "string") refs.push({ path, column: ref });
    else if ("join" in ref) ref.join.forEach((column, i) => refs.push({ path: `${path}.join[${i}]`, column }));
    else ref.first.forEach((column, i) => refs.push({ path: `${path}.first[${i}]`, column }));
  };
  for (const name of FIELD_NAMES) {
    const ref = m.fields[name as FieldName];
    if (ref !== undefined) addRef(`fields.${name}`, ref);
  }
  refs.push({ path: "place.idField", column: m.place.idField });
  for (const [name, column] of Object.entries(m.place.officialIds ?? {})) refs.push({ path: `place.officialIds.${name}`, column });
  if (m.severity.rule === "map") refs.push({ path: "severity.field", column: m.severity.field });
  else if (m.severity.labelField !== undefined) refs.push({ path: "severity.labelField", column: m.severity.labelField });
  if (m.recordUrlTemplate !== undefined) {
    for (const column of templateColumns(m.recordUrlTemplate)) refs.push({ path: "recordUrlTemplate", column });
  }
  return refs;
}

/** The only columns an adapter may request for this mapping. Sorted, unique, never a blocked field. */
export function requestedColumns(m: Mapping): string[] {
  const blocked = new Set(m.blockedFields);
  return [...new Set(columnReferences(m).map((r) => r.column))].filter((c) => !blocked.has(c)).sort();
}

export const MappingSchema = BaseMappingSchema.superRefine((m, ctx) => {
  const lists = [["open", m.status.open], ["closed", m.status.closed], ["other", m.status.other ?? []]] as const;
  const owner = new Map<string, string>();
  for (const [listName, values] of lists) {
    for (const value of values) {
      const folded = fold(value);
      const first = owner.get(folded);
      if (first !== undefined && first !== listName) {
        ctx.addIssue({ code: "custom", path: ["status", listName], message: `status value "${value}" is in both "${first}" and "${listName}"` });
      } else {
        owner.set(folded, listName);
      }
    }
  }

  if (m.severity.rule === "map") {
    const keys = new Map<string, string>();
    for (const key of Object.keys(m.severity.map)) {
      const folded = fold(key);
      const first = keys.get(folded);
      if (first !== undefined) ctx.addIssue({ code: "custom", path: ["severity", "map"], message: `keys "${first}" and "${key}" are the same value` });
      else keys.set(folded, key);
    }
  }

  if (m.recordUrlTemplate !== undefined) {
    const columns = templateColumns(m.recordUrlTemplate);
    if (columns.some((c) => c === "")) ctx.addIssue({ code: "custom", path: ["recordUrlTemplate"], message: "has an empty {} placeholder" });
    const filled = m.recordUrlTemplate.replace(PLACEHOLDER_RE, "x");
    if (!isHttpsUrl(filled)) ctx.addIssue({ code: "custom", path: ["recordUrlTemplate"], message: "must be an absolute https URL once its placeholders are filled" });
  }

  if (m.fields.description === undefined && m.fields.category === undefined) {
    ctx.addIssue({
      code: "custom",
      path: ["fields", "description"],
      message: "a mapping without description must map category, so the reviewed glossary can give the city's standard wording",
    });
  }

  if (m.placeKind === "building" && m.fields.tradeName !== undefined) {
    ctx.addIssue({ code: "custom", path: ["fields", "tradeName"], message: "a building mapping must not name tradeName" });
  }
  if (m.placeKind === "business" && m.fields.unitCount !== undefined) {
    ctx.addIssue({ code: "custom", path: ["fields", "unitCount"], message: "a business mapping must not name unitCount" });
  }

  const blocked = new Set(m.blockedFields);
  for (const ref of columnReferences(m)) {
    if (blocked.has(ref.column)) {
      const path = ref.path
        .split(/[.[\]]+/)
        .filter(Boolean)
        .map((part) => (/^\d+$/.test(part) ? Number(part) : part));
      ctx.addIssue({ code: "custom", path, message: `uses blocked field "${ref.column}"` });
    }
  }
});

export function parseMapping(json: unknown, file?: string): Result<Mapping> {
  const parsed = MappingSchema.safeParse(json);
  return parsed.success ? ok(parsed.data) : fail(problemsFromZod(parsed.error, file));
}

export interface Column {
  fieldName: string;
  name: string;
  dataTypeName: string;
}

/** Names every column the mapping refers to, blocks or reviews that is not in the dataset's column list. */
export function checkColumns(m: Mapping, columns: Column[]): Problem[] {
  const known = new Set(columns.map((c) => c.fieldName));
  const problems: Problem[] = [];
  const check = (path: string, column: string): void => {
    if (!known.has(column)) problems.push({ path, message: `column "${column}" is not in the dataset's column list` });
  };
  for (const ref of columnReferences(m)) check(ref.path, ref.column);
  m.blockedFields.forEach((column, i) => check(`blockedFields[${i}]`, column));
  (m.privacyReview ?? []).forEach((r, i) => check(`privacyReview[${i}].column`, r.column));
  return problems;
}
