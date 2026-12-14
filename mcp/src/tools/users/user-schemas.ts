import { z } from "zod";

export const orgIdArg = z
  .string()
  .optional()
  .describe("The ID of the organization. Defaults to config.ORGID if not provided");

export const UserDto = z
  .looseObject({
    emailId: z.string().describe("Email address of the user"),
    status: z.boolean().nullish().describe("Status flag as returned by the API (true in all documented samples; its exact meaning is not explained)"),
    role: z.string().nullish().describe('Role as returned by the API, e.g. "Organization Admin", "User" (organization level) or "Account Admin", "Workspace Admin" (workspace level). The documentation gives no full list'),
  })
  .meta({ id: "AnalyticsUser", description: "A user of an organization or workspace" });

export const GroupDto = z
  .looseObject({
    groupId: z.string().describe("Group ID (use in shareViews / updateSharedDetails / removeShare groupIds)"),
    groupName: z.string(),
    groupDesc: z.string().nullish().describe("Description (may be empty)"),
    groupMembers: z.array(z.string()).nullish().describe("Email addresses of the members"),
  })
  .meta({ id: "AnalyticsGroup", description: "A user group of a workspace" });

const flags = (keys: string[]) => z.looseObject(Object.fromEntries(keys.map((k) => [k, z.boolean().nullish()])));

export const CustomRoleDto = z
  .looseObject({
    roleId: z.string(),
    roleName: z.string(),
    accessType: z.string().nullish().describe('Which views the role can access, e.g. "ALL_REPORTS_AND_DASHBOARDS" (the documentation shows only this value)'),
    permissions: z
      .looseObject({
        createPermissions: flags(["createFolder", "createTable", "createQueryTable", "createFormula"]).nullish(),
        dataPermissions: flags(["addRow", "modifyRow", "deleteRow", "importAppend", "importAddOrUpdate", "importDeleteAllAdd", "importDeleteUpdateAdd", "dataArchives"]).nullish(),
        designPermissions: flags(["designModify"]).nullish(),
        interactionPermissions: flags(["read", "vud", "drillDown", "drillThrough", "drillActions", "insight"]).nullish(),
        sharePermissions: flags(["share", "discussion", "privateLinks", "accessAdminPresets", "createPreset"]).nullish(),
        publishPermissions: flags(["export", "manageEmailSchedules", "allEmailSchedulesAccess", "manageDataAlerts", "allDataAlertsAccess", "createSlideshow", "publicViews"]).nullish(),
      })
      .nullish()
      .describe("Permissions grouped by area; every value is a boolean"),
  })
  .meta({ id: "CustomRole", description: "A custom role defined in the organization" });
