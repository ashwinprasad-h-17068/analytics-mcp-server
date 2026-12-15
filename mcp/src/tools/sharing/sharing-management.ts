import { z } from "zod";
import { defineTool } from "../../tool-registry";
import { getAnalyticsClient, config } from "../../utils/apiUtil";
import { retryWithFallback } from "../../utils/common";
import { ok, fail, failFromError } from "../../response";
import { NoData, listResult } from "../../dtos";
import { orgIdArg, accessArgs, checkAccess, definedOnly, SharedDetailDto, MyPermissionsDto } from "./sharing-schemas";

defineTool({
  name: "shareViews",
  description: `
    Use Case:
    1) Shares views (tables, reports, dashboards) with users, and optionally with groups or a white-label domain, giving them the permissions you choose, optionally limited to some rows and columns.

    Important Notes:
    1) This GRANTS REAL ACCESS to real people, possibly outside the organization, and can send them an email. Before calling, confirm with the user: who (emailIds), which views, which permissions, and whether to send an invitation email.
    2) inviteMail: the documentation does not state its default. Always set it explicitly (true to send an invitation, false for none). mailSubject, mailMessage and inviteMailCCMe only apply when an invitation is sent.
    3) permissions.read must be true. Every other permission defaults to false. Powerful ones: share (the user can re-share), deleteAllRows, importDeleteAllAdd (replaces all rows), importAddOrUpdate, importAppend, addRow / updateRow / deleteRow, export, vud (underlying data). Grant the minimum needed.
    4) criteria limits the rows the users see (filter-criteria syntax; variables such as \${Regional Managers} can be used); inheritParentFilterCriteria applies to reports only. columns limits the shared columns; vudColumns only with permissions.vud; drillColumns only with permissions.drillDown (checked before the call).
    5) The documentation does not say whether sharing again adds to or replaces existing shares of the same users. Check getSharedDetails afterwards.
    6) When System Tags are enabled, validateSystemTags (default true) rejects the whole request if any view has an Outdated tag.
    7) Find view IDs with searchViews. Find user emails with getOrgUsers / getWorkspaceUsers and groupIds with getWorkspaceGroups. The call returns no data.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - viewIds (list[str]): Views to share.
    - emailIds (list[str]): Users to share with.
    - permissions (object): { read: true, export, vud, drillDown, addRow, updateRow, deleteRow, deleteAllRows, importAppend, importAddOrUpdate, importDeleteAllAdd, share, discussion }.
    - inviteMail (bool | optional), inviteMailCCMe (bool | optional), mailSubject (str | optional), mailMessage (str | optional).
    - groupIds, criteria, inheritParentFilterCriteria, domainName, columns, vudColumns, drillColumns, includeAllColsForVUD, validateSystemTags (optional).
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - null on success.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace that contains the views"),
    viewIds: z.array(z.string()).min(1).describe("IDs of the views to share (from searchViews)"),
    ...accessArgs,
    inviteMail: z.boolean().optional().describe("Optional but set it explicitly: send an invitation email to the users (the documented default is not stated). Ask the user"),
    inviteMailCCMe: z.boolean().optional().describe("Optional. Copy the invitation email to the caller. Only with inviteMail"),
    mailSubject: z.string().optional().describe("Optional. Subject of the invitation email"),
    mailMessage: z.string().optional().describe("Optional. Message of the invitation email"),
    orgId: orgIdArg,
  },
  returns: NoData,
  handler: async (a) => {
    try {
      const bad = checkAccess(a);
      if (bad) return fail(bad);
      const orgId = a.orgId || config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        a.workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const extra = definedOnly({
            groupIds: a.groupIds,
            criteria: a.criteria,
            inheritParentFilterCriteria: a.inheritParentFilterCriteria,
            inviteMail: a.inviteMail,
            inviteMailCCMe: a.inviteMailCCMe,
            mailSubject: a.mailSubject,
            mailMessage: a.mailMessage,
            domainName: a.domainName,
            columns: a.columns,
            vudColumns: a.vudColumns,
            drillColumns: a.drillColumns,
            includeAllColsForVUD: a.includeAllColsForVUD,
            validateSystemTags: a.validateSystemTags,
          });
          await workspaceInst.shareViews(a.viewIds, a.emailIds, definedOnly(a.permissions), extra);
          return ok(null, `Shared ${a.viewIds.length} view(s) with ${a.emailIds.length} user(s). Verify with getSharedDetails.`);
        },
        a.workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while sharing the views");
    }
  },
});

defineTool({
  name: "updateSharedDetails",
  description: `
    Use Case:
    1) Changes how ONE view is already shared: the permissions, row criteria and column limits for the given users (and groups).

    Important Notes:
    1) This changes real access. Confirm with the user which users, which view and which permissions.
    2) The documentation does not say whether the users you pass replace or are added to the existing shares, or what happens to users you leave out. Read the current state with getSharedDetails first and send the complete intended settings for the users you change.
    3) permissions.read must be true. See shareViews for the meaning of each permission; vudColumns only with permissions.vud, drillColumns only with permissions.drillDown (checked before the call).
    4) The documentation marks groupIds as required, but its own sample leaves it out, so it is optional here. If the API asks for it, pass groupIds: [] (not confirmed) or the real group IDs.
    5) No invitation email options exist for this call. One view per call: loop over views for several.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - viewId (str): The view whose sharing is changed.
    - emailIds (list[str]): Users whose sharing is updated.
    - permissions (object): As in shareViews.
    - groupIds, criteria, inheritParentFilterCriteria, domainName, columns, vudColumns, drillColumns, includeAllColsForVUD, validateSystemTags (optional).
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - null on success.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace that contains the view"),
    viewId: z.string().describe("The ID of the view whose sharing is updated (from searchViews)"),
    ...accessArgs,
    orgId: orgIdArg,
  },
  returns: NoData,
  handler: async (a) => {
    try {
      const bad = checkAccess(a);
      if (bad) return fail(bad);
      const orgId = a.orgId || config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        a.workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const viewInst = ac.getViewInstance(org_id, workspace, a.viewId);
          const update = definedOnly({
            emailIds: a.emailIds,
            permissions: definedOnly(a.permissions),
            groupIds: a.groupIds,
            criteria: a.criteria,
            inheritParentFilterCriteria: a.inheritParentFilterCriteria,
            domainName: a.domainName,
            columns: a.columns,
            vudColumns: a.vudColumns,
            drillColumns: a.drillColumns,
            includeAllColsForVUD: a.includeAllColsForVUD,
            validateSystemTags: a.validateSystemTags,
          });
          await viewInst.updateSharedDetails(update);
          return ok(null, `Sharing of view '${a.viewId}' updated. Verify with getSharedDetails.`);
        },
        a.workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while updating the shared details");
    }
  },
});

defineTool({
  name: "removeShare",
  description: `
    Use Case:
    1) Stops sharing views with the given users (and groups), so they lose access to those views.

    Important Notes:
    1) This REVOKES real access. Confirm with the user which users and which views. The documentation does not say whether it can be undone; re-sharing with shareViews restores access, but row criteria and column limits would have to be given again.
    2) Give exactly one of: viewIds (remove sharing of those views) or removeAllViews true (remove ALL views shared with those users: broad, use with care). The documentation does not say what happens with neither or both, so the tool requires exactly one.
    3) emailIds are the users to remove. groupIds removes group shares; domainName removes shares of a white-label domain. Check current shares with getSharedDetails.
    4) No notification option is documented. The call returns no data.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - emailIds (list[str]): Users whose sharing is removed.
    - viewIds (list[str] | optional): Views whose sharing is removed.
    - removeAllViews (bool | optional): true to remove all shared views of these users.
    - groupIds (list[str] | optional), domainName (str | optional).
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - null on success.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    emailIds: z.array(z.string()).min(1).describe("Email addresses of the users whose sharing is removed"),
    viewIds: z.array(z.string()).min(1).optional().describe("Optional. Views whose sharing is removed. Give this or removeAllViews: true, not both"),
    removeAllViews: z.boolean().optional().describe("Optional. true removes ALL views shared with these users. Give this or viewIds, not both"),
    groupIds: z.array(z.string()).optional().describe("Optional. IDs of groups whose sharing is removed"),
    domainName: z.string().optional().describe("Optional. White-label domain name whose shares are removed"),
    orgId: orgIdArg,
  },
  returns: NoData,
  handler: async (a) => {
    try {
      const all = a.removeAllViews === true;
      if (all && a.viewIds) {
        return fail({ message: "Give either viewIds or removeAllViews: true, not both.", path: "removeAllViews" });
      }
      if (!all && !a.viewIds) {
        return fail({ message: "Give viewIds, or set removeAllViews to true to remove every shared view of these users.", path: "viewIds" });
      }
      const orgId = a.orgId || config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        a.workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const extra = definedOnly({ removeAllViews: all ? true : undefined, groupIds: a.groupIds, domainName: a.domainName });
          await workspaceInst.removeShare(a.viewIds ?? null, a.emailIds, extra);
          return ok(null, all ? "Removed all shared views of the given users." : `Removed sharing of ${a.viewIds!.length} view(s) for the given users.`);
        },
        a.workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while removing the share");
    }
  },
});

defineTool({
  name: "getSharedDetails",
  description: `
    Use Case:
    1) Shows who each given view is shared with and with which permissions, row criteria and column limits.
    2) Use this to audit access, before updateSharedDetails (to read the current state), and to verify shareViews / removeShare.

    Important Notes:
    1) Each data.sharedDetails[] item is one view with shareInfo[]: sharedTo (user email; "Public Visitor" and "Private Link" entries appear for public and private-link shares), sharedBy, permissions flags, permissionString, criteria, inheritParentFilterCriteria (a "true"/"false" string), sharedColumns / vudColumns / drillColumns, isGroupShare.
    2) The response flags include importDeleteUpdateAdd and insight, which shareViews does not accept; the meaning of publicPermLevel and isROUser is not explained in the documentation.
    3) Read-only. Find view IDs with searchViews.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - viewIds (list[str]): Views to inspect.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.sharedDetails: array of { viewId, shareInfo[] }; data.count.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    viewIds: z.array(z.string()).min(1).describe("IDs of the views whose sharing details are returned (from searchViews)"),
    orgId: orgIdArg,
  },
  returns: listResult("sharedDetails", SharedDetailDto),
  handler: async ({ workspaceId, viewIds, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const sharedDetails = (await workspaceInst.getSharedDetailsForViews(viewIds)) as any[] | null | undefined;
          if (!sharedDetails || sharedDetails.length === 0) {
            return ok({ sharedDetails: [], count: 0 }, "No sharing details returned for these views.");
          }
          return ok({ sharedDetails, count: sharedDetails.length }, `Sharing details for ${sharedDetails.length} view(s).`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the shared details");
    }
  },
});

defineTool({
  name: "getMyViewPermissions",
  description: `
    Use Case:
    1) Returns what the current user (the connected account) is allowed to do with a view: read, export, view underlying data, add / update / delete rows, import, drill down, share, comment.
    2) Use this to check whether an action will be allowed before attempting it (for example whether the user can share or export the view).

    Important Notes:
    1) It describes the calling user's own permissions, not those of other users. For who else has access use getSharedDetails.
    2) Read-only.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - viewId (str): The ID of the view.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data: { viewId, permissions: { read, export, vud, addRow, updateRow, deleteRow, deleteAllRows, importAppend, importAddOrUpdate, importDeleteAllAdd, importDeleteUpdateAdd, drillDown, share, discussion } }.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    viewId: z.string().describe("The ID of the view (from searchViews)"),
    orgId: orgIdArg,
  },
  returns: MyPermissionsDto,
  handler: async ({ workspaceId, viewId, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const viewInst = ac.getViewInstance(org_id, workspace, viewId);
          const permissions = await viewInst.getMyPermissions();
          return ok({ viewId, permissions: permissions ?? {} }, "These are the calling user's permissions on the view.");
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the view permissions");
    }
  },
});
