import { z } from "zod";

export const orgIdArg = z
  .string()
  .optional()
  .describe("The ID of the organization. Defaults to config.ORGID if not provided");

const flag = (d: string) => z.boolean().optional().describe(d);

/** Permissions of a share. Unknown flags are passed through so values read from getSharedDetails round-trip. */
export const SharePermissionsSchema = z
  .looseObject({
    read: z.boolean().describe("Access the view. Must be true"),
    export: flag("Export the view's data. Default false"),
    vud: flag("View underlying data. Default false"),
    drillDown: flag("Drill down in charts. Default false"),
    addRow: flag("Add rows to a table. Default false"),
    updateRow: flag("Update rows of a table. Default false"),
    deleteRow: flag("Delete rows of a table. Default false"),
    deleteAllRows: flag("Delete all rows of a table. Default false"),
    importAppend: flag("Import data with the APPEND option. Default false"),
    importAddOrUpdate: flag("Import data with the UPDATEADD option. Default false"),
    importDeleteAllAdd: flag("Import data with the TRUNCATEADD option (replaces all rows). Default false"),
    share: flag("Allow the user to share the view with others. Default false"),
    discussion: flag("Allow commenting on the view. Default false"),
  })
  .describe("Permissions given to the users: { read: true, export: true, ... }. read must be true; every other flag defaults to false");

export const ColumnLimitSchema = z
  .array(
    z.object({
      tableName: z.string().describe("Name of the table"),
      columnNames: z.array(z.string()).min(1).describe("Names of the columns of that table that are allowed"),
    })
  )
  .describe("Limits to the listed columns per table: [{ tableName, columnNames }]");

/** Shared by shareViews and updateSharedDetails (the data-access part of a share). */
export const accessArgs = {
  emailIds: z.array(z.string()).min(1).describe("Email addresses of the users"),
  permissions: SharePermissionsSchema,
  groupIds: z.array(z.string()).optional().describe("Optional. IDs of user groups to share with (from getWorkspaceGroups)"),
  criteria: z
    .string()
    .optional()
    .describe('Optional. Row filter for the shared data, in Zoho Analytics filter-criteria syntax, e.g. "Sales"."Region" = \'East\'. Variables can be used: "Sales"."Region" = ${Regional Managers}'),
  inheritParentFilterCriteria: z.boolean().optional().describe("Optional. Reports only (not tables): also apply the parent tables' filter criteria"),
  domainName: z.string().optional().describe("Optional. White-label domain name to share with"),
  columns: ColumnLimitSchema.optional().describe("Optional. Limit the shared columns: [{ tableName, columnNames }]"),
  vudColumns: ColumnLimitSchema.optional().describe("Optional. Limit the columns visible in underlying data. Only valid when permissions.vud is true"),
  drillColumns: ColumnLimitSchema.optional().describe("Optional. Limit the drill-down columns. Only valid when permissions.drillDown is true"),
  includeAllColsForVUD: z.boolean().optional().describe("Optional. Default false. Include all table columns in the underlying data"),
  validateSystemTags: z
    .boolean()
    .optional()
    .describe("Optional. Default true. Only relevant when System Tags are enabled: when true, the request is rejected (and nothing is shared) if any view has an Outdated tag, directly or inherited. false skips the check"),
};

type AccessInput = {
  permissions: { read: boolean; vud?: boolean; drillDown?: boolean };
  vudColumns?: unknown;
  drillColumns?: unknown;
};

/** Cross-field rules from the documentation. Returns an error or null. */
export function checkAccess(a: AccessInput): { message: string; path: string } | null {
  if (a.permissions.read !== true) return { message: "permissions.read must be true.", path: "permissions.read" };
  if (a.vudColumns !== undefined && a.permissions.vud !== true) {
    return { message: "vudColumns is only valid when permissions.vud is true.", path: "vudColumns" };
  }
  if (a.drillColumns !== undefined && a.permissions.drillDown !== true) {
    return { message: "drillColumns is only valid when permissions.drillDown is true.", path: "drillColumns" };
  }
  return null;
}

/** Copies only defined values so `undefined` never reaches the API. */
export function definedOnly(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) if (v !== undefined) out[k] = v;
  return out;
}

// ---- Response DTOs ----

export const ShareEntryDto = z
  .looseObject({
    sharedTo: z.string().nullish().describe('Email of the user, or "Public Visitor" / "Private Link" for public and private-link shares (as seen in the documentation sample)'),
    sharedBy: z.string().nullish().describe("Email of the user who shared"),
    sharedToZuId: z.string().nullish().describe("Zoho user id; negative values (e.g. -20, -30) appear for the public and private-link entries in the sample"),
    permissionString: z.string().nullish().describe('Readable permissions, e.g. "Read Access, Allow Commenting"'),
    permissions: z
      .looseObject({
        read: z.boolean().nullish(),
        export: z.boolean().nullish(),
        vud: z.boolean().nullish(),
        addRow: z.boolean().nullish(),
        updateRow: z.boolean().nullish(),
        deleteRow: z.boolean().nullish(),
        deleteAllRows: z.boolean().nullish(),
        importAppend: z.boolean().nullish(),
        importAddOrUpdate: z.boolean().nullish(),
        importDeleteAllAdd: z.boolean().nullish(),
        importDeleteUpdateAdd: z.boolean().nullish(),
        share: z.boolean().nullish(),
        drillDown: z.boolean().nullish(),
        discussion: z.boolean().nullish(),
        insight: z.boolean().nullish(),
      })
      .nullish(),
    criteria: z.string().nullish().describe("Row filter applied to this share (empty when none)"),
    inheritParentFilterCriteria: z.union([z.string(), z.boolean()]).nullish().describe('Returned as the string "true" / "false"'),
    isInvalidCriteria: z.boolean().nullish(),
    sharedColumns: z.array(z.unknown()).nullish(),
    vudColumns: z.array(z.unknown()).nullish(),
    drillColumns: z.array(z.unknown()).nullish(),
    isGroupShare: z.boolean().nullish().describe("true when shared to a group"),
    publicPermLevel: z.number().nullish().describe("Meaning not explained in the documentation (samples show 0 and 1)"),
    isROUser: z.boolean().nullish().describe("Meaning not explained in the documentation"),
  })
  .meta({ id: "ShareEntry", description: "One share (user, group, public or private link) of a view" });

export const SharedDetailDto = z
  .looseObject({
    viewId: z.string(),
    shareInfo: z.array(ShareEntryDto).nullish().describe("Everyone/everything the view is shared with"),
  })
  .meta({ id: "SharedDetail", description: "Sharing details of one view" });

export const MyPermissionsDto = z
  .object({
    viewId: z.string(),
    permissions: z
      .looseObject({
        read: z.boolean().nullish(),
        export: z.boolean().nullish(),
        vud: z.boolean().nullish(),
        addRow: z.boolean().nullish(),
        updateRow: z.boolean().nullish(),
        deleteRow: z.boolean().nullish(),
        deleteAllRows: z.boolean().nullish(),
        importAppend: z.boolean().nullish(),
        importAddOrUpdate: z.boolean().nullish(),
        importDeleteAllAdd: z.boolean().nullish(),
        importDeleteUpdateAdd: z.boolean().nullish(),
        drillDown: z.boolean().nullish(),
        share: z.boolean().nullish(),
        discussion: z.boolean().nullish(),
      })
      .describe("The calling user's permissions on the view"),
  })
  .meta({ id: "MyViewPermissions", description: "The calling user's permissions on a view" });
