import { z } from "zod";
import { defineTool } from "../../tool-registry";
import { getAnalyticsClient, config } from "../../utils/apiUtil";
import { retryWithFallback } from "../../utils/common";
import { ok, failFromError } from "../../response";
import { listResult } from "../../dtos";
import { orgIdArg, UserDto, GroupDto, CustomRoleDto } from "./user-schemas";

defineTool({
  name: "getOrgUsers",
  description: `
    Use Case:
    1) Lists the users of the organization with their email address, status and organization role.
    2) Use this to find the emailIds to share views with (shareViews, updateSharedDetails, removeShare), or to see who is an organization admin.

    Important Notes:
    1) role is returned as text, e.g. "Organization Admin" or "User". The documentation gives no complete list of roles and does not say whether custom roles appear here (see getCustomRoles).
    2) status is a boolean; its exact meaning is not explained in the documentation.
    3) No pagination or filter is documented. For the users of one workspace and their workspace roles use getWorkspaceUsers.
    4) The result contains people's email addresses: show the user only what they need. Listing users may require admin rights (the documentation does not say).

    Arguments:
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.users: array of { emailId, status, role }; data.count.
  `,
  args: {
    orgId: orgIdArg,
  },
  returns: listResult("users", UserDto),
  handler: async ({ orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      const ac = getAnalyticsClient();
      const orgInst = ac.getOrgInstance(orgId);
      const users = (await orgInst.getUsers()) as any[] | null | undefined;
      if (!users || users.length === 0) {
        return ok({ users: [], count: 0 }, "No users found in this organization.");
      }
      return ok({ users, count: users.length }, `Found ${users.length} user(s). Use data.users[].emailId as emailIds in the sharing tools.`);
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the organization users");
    }
  },
});

defineTool({
  name: "getWorkspaceUsers",
  description: `
    Use Case:
    1) Lists the users who have access to a workspace, with their email address, status and workspace role.
    2) Use this to see who works in a workspace and who administers it, or to pick users to share views with.

    Important Notes:
    1) role is returned as text, e.g. "Account Admin" or "Workspace Admin" in the documentation's sample. The documentation gives no complete list of roles.
    2) status is a boolean; its exact meaning is not explained in the documentation.
    3) No pagination or filter is documented. For all users of the organization use getOrgUsers.
    4) The result contains people's email addresses: show the user only what they need.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.users: array of { emailId, status, role }; data.count.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace (from getWorkspaceList)"),
    orgId: orgIdArg,
  },
  returns: listResult("users", UserDto),
  handler: async ({ workspaceId, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const users = (await workspaceInst.getWorkspaceUsers()) as any[] | null | undefined;
          if (!users || users.length === 0) {
            return ok({ users: [], count: 0 }, "No users found in this workspace.");
          }
          return ok({ users, count: users.length }, `Found ${users.length} user(s) in the workspace.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the workspace users");
    }
  },
});

defineTool({
  name: "getWorkspaceGroups",
  description: `
    Use Case:
    1) Lists the user groups of a workspace with their IDs, names, descriptions and member emails.
    2) Use this to find the groupIds for shareViews, updateSharedDetails and removeShare, and to see who is in a group.

    Important Notes:
    1) Members are returned as email addresses only (data.groups[].groupMembers).
    2) No pagination or filter is documented. This tool only reads groups; it cannot create or change them.
    3) The result contains people's email addresses: show the user only what they need.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.groups: array of { groupId, groupName, groupDesc, groupMembers }; data.count.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace (from getWorkspaceList)"),
    orgId: orgIdArg,
  },
  returns: listResult("groups", GroupDto),
  handler: async ({ workspaceId, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const groups = (await workspaceInst.getGroups()) as any[] | null | undefined;
          if (!groups || groups.length === 0) {
            return ok({ groups: [], count: 0 }, "No groups found in this workspace.");
          }
          return ok({ groups, count: groups.length }, `Found ${groups.length} group(s). Use data.groups[].groupId as groupIds in the sharing tools.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the workspace groups");
    }
  },
});

defineTool({
  name: "getCustomRoles",
  description: `
    Use Case:
    1) Lists the custom roles defined in the organization, with each role's access type and its permissions.
    2) Use this to see what a custom role allows (for example whether it can create tables, import data, share or export).

    Important Notes:
    1) permissions are grouped: createPermissions (createFolder, createTable, createQueryTable, createFormula), dataPermissions (addRow, modifyRow, deleteRow, importAppend, importAddOrUpdate, importDeleteAllAdd, importDeleteUpdateAdd, dataArchives), designPermissions (designModify), interactionPermissions (read, vud, drillDown, drillThrough, drillActions, insight), sharePermissions (share, discussion, privateLinks, accessAdminPresets, createPreset), publishPermissions (export, manageEmailSchedules, allEmailSchedulesAccess, manageDataAlerts, allDataAlertsAccess, createSlideshow, publicViews). Every value is a boolean.
    2) accessType is text such as "ALL_REPORTS_AND_DASHBOARDS"; the documentation shows only that value.
    3) Roles are organization-wide. The documentation does not say how a role is assigned to a user or whether custom roles show up in the role field of getOrgUsers / getWorkspaceUsers, and no tool assigns roles.
    4) No pagination is documented.

    Arguments:
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.roles: array of { roleId, roleName, accessType, permissions }; data.count.
  `,
  args: {
    orgId: orgIdArg,
  },
  returns: listResult("roles", CustomRoleDto),
  handler: async ({ orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      const ac = getAnalyticsClient();
      const orgInst = ac.getOrgInstance(orgId);
      const roles = (await orgInst.getCustomRoles()) as any[] | null | undefined;
      if (!roles || roles.length === 0) {
        return ok({ roles: [], count: 0 }, "No custom roles are defined in this organization.");
      }
      return ok({ roles, count: roles.length }, `Found ${roles.length} custom role(s).`);
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the custom roles");
    }
  },
});
