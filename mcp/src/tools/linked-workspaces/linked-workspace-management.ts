import { z } from "zod";
import { defineTool } from "../../tool-registry";
import { getAnalyticsClient, config } from "../../utils/apiUtil";
import { retryWithFallback } from "../../utils/common";
import { ok, fail, failFromError } from "../../response";
import { NoData, listResult } from "../../dtos";
import {
  orgIdArg,
  SCOPES,
  ClientsInputSchema,
  toApiClients,
  CompatibilityDto,
  LinkedWorkspaceGroupDto,
} from "./linked-workspace-schemas";

defineTool({
  name: "getLinkingCompatibility",
  description: `
    Use Case:
    1) Checks whether workspaces can be linked as secondary (client) workspaces of a primary (master) workspace, without linking anything.
    2) Run this before linkWorkspaces to see which data sources, tables and views of the candidates conflict with the primary workspace.

    Important Notes:
    1) workspaceId is the PRIMARY workspace. The candidate secondary workspaces go in clients, grouped by the organization that owns them (orgId + workspaceIds).
    2) You must be an Account Admin or Organization Admin of every organization in clients.
    3) For each candidate the result has isCompatible, an error summary (e.g. "Some entities have conflicts") and entities.dataSources / tables / views with a status ("success", "failure", "warning" are the values shown in the documentation) and a message explaining it.
    4) This is read-only. Candidate workspace IDs come from the user or getWorkspaceList (same organization); there is no tool that lists the workspaces of another organization.

    Arguments:
    - workspaceId (str): The ID of the primary workspace.
    - clients (list): 1-100 items of { orgId (str), workspaceIds (list[str], 1-100) }.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.clients[]: per organization { orgId, orgName, workspaces[] { workspaceId, workspaceName, isCompatible, error, entities } }.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the primary (master) workspace"),
    clients: ClientsInputSchema,
    orgId: orgIdArg,
  },
  returns: CompatibilityDto,
  handler: async ({ workspaceId, clients, orgId }) => {
    try {
      const converted = toApiClients(clients);
      if (!converted.ok) return fail({ message: converted.message, path: converted.path });
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const result = await workspaceInst.getLinkingCompatibility(converted.value);
          return ok(result, "Check data.clients[].workspaces[].isCompatible and entities before calling linkWorkspaces.");
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while checking the linking compatibility");
    }
  },
});

defineTool({
  name: "linkWorkspaces",
  description: `
    Use Case:
    1) Links workspaces as secondary (client) workspaces of a primary (master) workspace, so that the primary workspace's modelling changes can be pushed to them with syncLinkedWorkspaces.
    2) Use this to roll out one template workspace (tables, reports, dashboards) to several workspaces with the same kind of data.

    Important Notes:
    1) workspaceId is the PRIMARY workspace. The workspaces to link go in clients, grouped by owning organization (orgId + workspaceIds).
    2) You must be an Account Admin or Organization Admin of every organization in clients.
    3) This changes the relationship of real workspaces, possibly in other organizations. Run getLinkingCompatibility first and confirm the list of workspaces with the user.
    4) Workspaces that are already linked to this primary workspace are skipped. If none remain, the call still succeeds and links nothing.
    5) The documentation does not describe what linking does to the views or data of the secondary workspaces, whether it is asynchronous, or whether it is reversible beyond unlinkWorkspaces. Linking does not push anything by itself: use syncLinkedWorkspaces for that.
    6) The call returns no data. Afterwards use getMasterLinkedWorkspaces to see the links and each workspace's sandboxId (needed by sync and unlink).

    Arguments:
    - workspaceId (str): The ID of the primary workspace.
    - clients (list): 1-100 items of { orgId (str), workspaceIds (list[str], 1-100) }.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - null on success.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the primary (master) workspace"),
    clients: ClientsInputSchema,
    orgId: orgIdArg,
  },
  returns: NoData,
  handler: async ({ workspaceId, clients, orgId }) => {
    try {
      const converted = toApiClients(clients);
      if (!converted.ok) return fail({ message: converted.message, path: converted.path });
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          await workspaceInst.linkWorkspaces(converted.value);
          return ok(null, "Link request accepted. Use getMasterLinkedWorkspaces to see the linked workspaces and their sandboxId values, and syncLinkedWorkspaces to push the primary workspace's design.");
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while linking the workspaces");
    }
  },
});

defineTool({
  name: "unlinkWorkspaces",
  description: `
    Use Case:
    1) Removes the link between a primary (master) workspace and some or all of its secondary (client) workspaces.

    Important Notes:
    1) Only the link is removed; the secondary workspaces are not deleted. The documentation does not say what happens to views that were already pushed to them, or whether the unlink can be undone other than by linking again. Confirm with the user first.
    2) scope ALL unlinks every secondary workspace of the primary workspace and must NOT be combined with sandboxIds. scope SELECTED unlinks only the workspaces in sandboxIds (required then).
    3) sandboxIds are the link IDs of the secondary workspaces (NOT their workspaceId): get them from getMasterLinkedWorkspaces (clients[].workspaces[].sandboxId). Each must be currently linked to the primary workspace.

    Arguments:
    - workspaceId (str): The ID of the primary workspace.
    - scope (str): ALL or SELECTED (upper case).
    - sandboxIds (list[str] | optional): 1-100 link IDs. Required with SELECTED, not allowed with ALL.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - null on success.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the primary (master) workspace"),
    scope: z.enum(SCOPES).describe("ALL = unlink every secondary workspace; SELECTED = unlink only the workspaces in sandboxIds"),
    sandboxIds: z.array(z.string()).min(1).max(100).optional().describe("Link IDs (sandboxId, not workspaceId) of the secondary workspaces to unlink (1 to 100). Required when scope is SELECTED; must not be given when scope is ALL"),
    orgId: orgIdArg,
  },
  returns: NoData,
  handler: async ({ workspaceId, scope, sandboxIds, orgId }) => {
    try {
      if (scope === "ALL" && sandboxIds !== undefined) {
        return fail({ message: "sandboxIds must not be specified when scope is ALL.", path: "sandboxIds" });
      }
      if (scope === "SELECTED" && (!sandboxIds || sandboxIds.length === 0)) {
        return fail({ message: "sandboxIds is required when scope is SELECTED.", path: "sandboxIds" });
      }
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          await workspaceInst.unlinkWorkspaces(scope, sandboxIds);
          return ok(null, scope === "ALL" ? "All secondary workspaces were unlinked." : `${sandboxIds!.length} secondary workspace(s) unlinked.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while unlinking the workspaces");
    }
  },
});

defineTool({
  name: "getOrgLinkedWorkspaces",
  description: `
    Use Case:
    1) Lists every linked-workspace setup in an organization: each primary (master) workspace with its secondary (client) workspaces, grouped by organization.
    2) Use this to discover which workspaces are primary, which are secondary, when they last synced and whether changes are waiting.

    Important Notes:
    1) Each secondary workspace has workspaceId (the workspace) and sandboxId (the link ID). Sync, sync details and unlink need the sandboxId.
    2) lastSync.syncStatus values seen in the documentation: "success", "partialSuccess", "inProgress"; lastSync.syncTime is epoch milliseconds as a string ("0" while the first sync runs). hasPendingEntities true means the primary workspace has changes not yet synced.
    3) For the secondary workspaces of one specific primary workspace use getMasterLinkedWorkspaces. For per-view results and the pending views use getLinkedWorkspaceSyncDetails.

    Arguments:
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.linkedWorkspaces: array of { master, clients[] }; data.count.
  `,
  args: {
    orgId: orgIdArg,
  },
  returns: listResult("linkedWorkspaces", LinkedWorkspaceGroupDto),
  handler: async ({ orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      const ac = getAnalyticsClient();
      const orgInst = ac.getOrgInstance(orgId);
      const raw = await orgInst.getLinkedWorkspaces();
      const linkedWorkspaces: any[] = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? [raw] : [];
      if (linkedWorkspaces.length === 0) {
        return ok({ linkedWorkspaces: [], count: 0 }, "No linked workspaces found in this organization.");
      }
      return ok({ linkedWorkspaces, count: linkedWorkspaces.length }, `Found ${linkedWorkspaces.length} primary workspace(s) with linked workspaces. Use clients[].workspaces[].sandboxId with syncLinkedWorkspaces / unlinkWorkspaces.`);
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the linked workspaces");
    }
  },
});

defineTool({
  name: "getMasterLinkedWorkspaces",
  description: `
    Use Case:
    1) Lists the secondary (client) workspaces linked to one primary (master) workspace, with each one's sandboxId (link ID), last sync result and pending-changes flag.
    2) Use this to get the sandboxId values needed by syncLinkedWorkspaces, getLinkedWorkspaceSyncDetails and unlinkWorkspaces, and to confirm a link after linkWorkspaces.

    Important Notes:
    1) workspaceId is the PRIMARY workspace. The result has the same shape as getOrgLinkedWorkspaces; here it always has one item (this primary workspace).
    2) sandboxId is the link ID of a secondary workspace and is different from its workspaceId.
    3) lastSync.syncStatus values seen in the documentation: "success", "partialSuccess", "inProgress"; hasPendingEntities true means changes are waiting to be synced.

    Arguments:
    - workspaceId (str): The ID of the primary workspace.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.linkedWorkspaces: array with one { master, clients[] } item; data.count.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the primary (master) workspace"),
    orgId: orgIdArg,
  },
  returns: listResult("linkedWorkspaces", LinkedWorkspaceGroupDto),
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
          const raw = await workspaceInst.getLinkedWorkspaces();
          // The documentation shows an object here (an array at organization level); always return a list.
          const linkedWorkspaces: any[] = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? [raw] : [];
          if (linkedWorkspaces.length === 0) {
            return ok({ linkedWorkspaces: [], count: 0 }, "No linked workspaces found for this primary workspace. Use linkWorkspaces to link some.");
          }
          return ok({ linkedWorkspaces, count: linkedWorkspaces.length }, "Use data.linkedWorkspaces[].clients[].workspaces[].sandboxId with syncLinkedWorkspaces / getLinkedWorkspaceSyncDetails / unlinkWorkspaces.");
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the linked workspaces of the primary workspace");
    }
  },
});
