import { z } from "zod";

export const orgIdArg = z
  .string()
  .optional()
  .describe("The ID of the organization. Defaults to config.ORGID if not provided");

/** Names accepted by the tools, mapped to the integers the API documents. */
export const VARIABLE_TYPES = { LIST: 0, RANGE: 1, ALL_VALUES: 3 } as const;
export const VARIABLE_DATA_TYPES = {
  PLAIN: 1,
  NUMBER: 4,
  POSITIVE_NUMBER: 5,
  DECIMAL_NUMBER: 6,
  CURRENCY: 7,
  PERCENT: 8,
} as const;
const THOUSAND_SEPARATORS = { NONE: 0, COMMA: 1, DOT: 2, SPACE: 3, SINGLE_QUOTE: 4 } as const;
const DECIMAL_SEPARATORS = { DOT: 0, COMMA: 1 } as const;

export const VariableTypeSchema = z
  .enum(Object.keys(VARIABLE_TYPES) as [keyof typeof VARIABLE_TYPES, ...(keyof typeof VARIABLE_TYPES)[]])
  .describe(
    "LIST = a fixed list of allowed values (defaultData.values required); RANGE = a numeric range with min/max/step (defaultValue, minValue, maxValue, stepSize required in defaultData and in every userSpecificData entry); ALL_VALUES = no restriction on the value"
  );

export const VariableDataTypeSchema = z
  .enum(Object.keys(VARIABLE_DATA_TYPES) as [keyof typeof VARIABLE_DATA_TYPES, ...(keyof typeof VARIABLE_DATA_TYPES)[]])
  .describe("Data type of the variable's values: PLAIN (text), NUMBER, POSITIVE_NUMBER, DECIMAL_NUMBER, CURRENCY or PERCENT");

const value = z.union([z.string(), z.number()]);

export const VariableFormatSchema = z
  .object({
    alignment: z.enum(["Left", "Center", "Right"]).optional().describe("Optional. Alignment of the values"),
    decimalPlaces: z.number().int().min(-1).max(10).optional().describe("Optional. Decimal places, -1 to 10"),
    currencySymbol: z.string().optional().describe('Optional. Currency symbol in the documented format, e.g. "en;US;"'),
    showNegativeSign: z.boolean().optional().describe("Optional. Show the negative sign"),
    userLocale: z.boolean().optional().describe("Optional. Use the user's locale for formatting"),
    thousandSeparator: z.enum(["NONE", "COMMA", "DOT", "SPACE", "SINGLE_QUOTE"]).optional().describe("Optional. Thousand separator"),
    decimalSeparator: z.enum(["DOT", "COMMA"]).optional().describe("Optional. Decimal separator"),
    showPercent: z.boolean().optional().describe("Optional. Show the percent sign. Only valid when variableDataType is PERCENT"),
  })
  .describe("Optional display format of the variable's values");

export const UserSpecificDataSchema = z
  .object({
    emailIds: z.array(z.string()).optional().describe("Email IDs of the users these values apply to"),
    values: z.array(value).optional().describe("Values for these users (LIST / ALL_VALUES). Numbers are sent as strings"),
    defaultValue: value.optional().describe("Default value for these users. Mandatory for RANGE"),
    minValue: value.optional().describe("Minimum value. Mandatory for RANGE"),
    maxValue: value.optional().describe("Maximum value. Mandatory for RANGE"),
    stepSize: value.optional().describe("Incremental step. Mandatory for RANGE"),
    domainName: z.string().optional().describe("Domain name; used to add values for white-label domain users"),
  })
  .describe("Values for specific users; a user that is not listed gets the variable's default data");

export const DefaultDataSchema = z
  .object({
    values: z.array(value).optional().describe("Default values. Mandatory for LIST. Numbers are sent as strings"),
    defaultValue: value.optional().describe("Default value. Mandatory for RANGE"),
    minValue: value.optional().describe("Minimum value. Mandatory for RANGE"),
    maxValue: value.optional().describe("Maximum value. Mandatory for RANGE"),
    stepSize: value.optional().describe("Incremental step. Mandatory for RANGE"),
  })
  .describe("Default data used for users that have no user-specific data. Mandatory for LIST and RANGE");

type Json = Record<string, unknown>;

const stringify = (obj: Json): Json => {
  const out: Json = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) out[k] = v.map((x) => String(x));
    else if (typeof v === "number" && ["defaultValue", "minValue", "maxValue", "stepSize"].includes(k)) out[k] = String(v);
    else out[k] = v;
  }
  return out;
};

export interface VariableInput {
  variableName: string;
  variableType: keyof typeof VARIABLE_TYPES;
  variableDataType: keyof typeof VARIABLE_DATA_TYPES;
  format?: z.infer<typeof VariableFormatSchema>;
  userSpecificData?: z.infer<typeof UserSpecificDataSchema>[];
  defaultData?: z.infer<typeof DefaultDataSchema>;
}

/** Validates the documented cross-field rules and maps names to the API's integers. */
export function buildVariableConfig(
  input: VariableInput
): { ok: true; typeId: number; dataTypeId: number; config: Json } | { ok: false; message: string; path: string } {
  const { variableType, variableDataType, format, userSpecificData, defaultData } = input;
  const needRange = ["defaultValue", "minValue", "maxValue", "stepSize"] as const;

  if (variableType === "LIST" || variableType === "RANGE") {
    if (!defaultData) return { ok: false, message: `defaultData is required when variableType is ${variableType}.`, path: "defaultData" };
  }
  if (variableType === "LIST" && (!defaultData?.values || defaultData.values.length === 0)) {
    return { ok: false, message: "defaultData.values is required when variableType is LIST.", path: "defaultData.values" };
  }
  if (variableType === "RANGE") {
    for (const k of needRange) {
      if (defaultData?.[k] === undefined) return { ok: false, message: `defaultData.${k} is required when variableType is RANGE.`, path: `defaultData.${k}` };
    }
    for (let i = 0; i < (userSpecificData?.length ?? 0); i++) {
      for (const k of needRange) {
        if (userSpecificData![i][k] === undefined) {
          return { ok: false, message: `userSpecificData[${i}].${k} is required when variableType is RANGE.`, path: `userSpecificData[${i}].${k}` };
        }
      }
    }
  }
  if (format?.showPercent !== undefined && variableDataType !== "PERCENT") {
    return { ok: false, message: "format.showPercent is only valid when variableDataType is PERCENT.", path: "format.showPercent" };
  }

  const config: Json = {};
  if (format) {
    const f: Json = { ...format };
    if (format.thousandSeparator) f.thousandSeparator = THOUSAND_SEPARATORS[format.thousandSeparator];
    if (format.decimalSeparator) f.decimalSeparator = DECIMAL_SEPARATORS[format.decimalSeparator];
    config.format = stringifyKeepTypes(f);
  }
  if (userSpecificData) config.userSpecificData = userSpecificData.map((u) => stringify(u as Json));
  if (defaultData) config.defaultData = stringify(defaultData as Json);
  return { ok: true, typeId: VARIABLE_TYPES[variableType], dataTypeId: VARIABLE_DATA_TYPES[variableDataType], config };
}

const stringifyKeepTypes = (obj: Json): Json => {
  const out: Json = {};
  for (const [k, v] of Object.entries(obj)) if (v !== undefined) out[k] = v;
  return out;
};

const nameOf = <T extends Record<string, number>>(map: T, v: unknown): string | undefined =>
  Object.entries(map).find(([, n]) => n === Number(v))?.[0];

export const typeName = (v: unknown) => (v === undefined || v === null ? undefined : nameOf(VARIABLE_TYPES, v));
export const dataTypeName = (v: unknown) => (v === undefined || v === null ? undefined : nameOf(VARIABLE_DATA_TYPES, v));

// ---- Response DTOs ----

export const VariableSummaryDto = z
  .looseObject({
    variableId: z.string(),
    variableName: z.string(),
    variableType: z.union([z.string(), z.number()]).nullish().describe('Raw API value: "0" LIST, "1" RANGE, "3" ALL_VALUES'),
    variableTypeName: z.string().nullish().describe("LIST, RANGE or ALL_VALUES"),
    variableDataType: z.union([z.string(), z.number()]).nullish().describe('Raw API value: 1 PLAIN, 4 NUMBER, 5 POSITIVE_NUMBER, 6 DECIMAL_NUMBER, 7 CURRENCY, 8 PERCENT'),
    variableDataTypeName: z.string().nullish(),
  })
  .meta({ id: "VariableSummary", description: "A custom variable of a workspace (list entry)" });

export const VariableDetailsDto = z
  .looseObject({
    variableId: z.string().nullish(),
    variableName: z.string(),
    variableType: z.union([z.string(), z.number()]).nullish().describe("Raw API value: 0 LIST, 1 RANGE, 3 ALL_VALUES"),
    variableTypeName: z.string().nullish(),
    variableDataType: z.union([z.string(), z.number()]).nullish().describe("Raw API value: 1 PLAIN, 4 NUMBER, 5 POSITIVE_NUMBER, 6 DECIMAL_NUMBER, 7 CURRENCY, 8 PERCENT"),
    variableDataTypeName: z.string().nullish(),
    userSpecificData: z
      .array(z.looseObject({ values: z.array(z.string()).nullish(), defaultValue: z.string().nullish(), emailIds: z.array(z.string()).nullish() }))
      .nullish()
      .describe("Values for specific users"),
    defaultData: z.looseObject({ values: z.array(z.string()).nullish(), defaultValue: z.string().nullish() }).nullish().describe("Default data for users without user-specific data"),
    format: z.looseObject({ alignment: z.string().nullish() }).nullish().describe("Display format (the API shows only alignment)"),
  })
  .meta({ id: "VariableDetails", description: "Full configuration of a custom variable" });
