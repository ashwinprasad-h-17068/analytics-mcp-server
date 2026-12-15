import { z } from "zod";
import { defineTool } from "../../tool-registry";
import { getAnalyticsClient, config } from "../../utils/apiUtil";
import { retryWithFallback } from "../../utils/common";
import { ok, fail, failFromError } from "../../response";
import { NoData, listResult } from "../../dtos";
import { orgIdArg, SCOPES, SyncClientSchema, SyncDetailsWorkspaceDto } from "./linked-workspace-schemas";

defineTool({
  name: "syncLinkedWorkspaces",
  description: `
    Use Case:
    1) Pushes (syncs) the primary (master) workspace's modelling changes (new and updated views) to its linked secondary (client) workspaces.
    2) Use this after changing the primary workspace to roll the changes out to all or some secondary workspaces, or to push only chosen views.

    Important Notes:
    1) WRITES to the secondary workspaces, which may belong to other organizations. The documentation does not say whether existing content of a secondary workspace is overwritten. Before syncing, call getLinkedWorkspaceSyncDetails: pendingEntities lists what would be pushed (created / updated views). Confirm with the user first.
    2) scope ALL syncs all linked workspaces and must NOT be combined with clients. scope SELECTED syncs only the workspaces in clients (required then).
    3) Each clients item is { sandboxId, scope, masterViewIds }: sandboxId is the link ID of a secondary workspace (from getMasterLinkedWorkspaces; NOT its workspaceId). Item scope ALL syncs all eligible views; item scope SELECTED syncs only masterViewIds (primary-workspace view IDs, 1-1000; required then, not allowed with ALL). One request can mix ALL and SELECTED items.
    4) Per the documentation, workspaces with SELECTED scope are synced during the request, while workspaces with ALL scope are scheduled and synced afterwards, so the call returning does not mean every sync has finished. Check lastSync.syncStatus ("success", "partialSuccess", "inProgress") and hasPendingEntities with getMasterLinkedWorkspaces, and per-view results with getLinkedWorkspaceSyncDetails.
    5) The call returns no data. Views that fail to sync are reported with status "failure" and a message in getLinkedWorkspaceSyncDetails.

    Arguments:
    - workspaceId (str): The ID of the primary workspace.
    - scope (str): ALL or SELECTED (upper case).
    - clients (list | optional): 1-100 items of { sandboxId (str), scope (ALL | SELECTED), masterViewIds (list[str] | optional) }. Required with scope SELECTED.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - null on success.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the primary (master) workspace"),
    scope: z.enum(SCOPES).describe("ALL = sync every linked secondary workspace; SELECTED = sync only the workspaces listed in clients"),
    clients: z.array(SyncClientSchema).min(1).max(100).optional().describe("Secondary workspaces to sync (1 to 100), each with its own scope. Required when scope is SELECTED; must not be given when scope is ALL"),
    orgId: orgIdArg,
  },
  returns: NoData,
  handler: async ({ workspaceId, scope, clients, orgId }) => {
    try {
      if (scope === "ALL" && clients !== undefined) {
        return fail({ message: "clients must not be specified when scope is ALL.", path: "clients" });
      }
      if (scope === "SELECTED") {
        if (!clients || clients.length === 0) {
          return fail({ message: "clients is required when scope is SELECTED.", path: "clients" });
        }
        for (let i = 0; i < clients.length; i++) {
          const c = clients[i];
          if (c.scope === "SELECTED" && (!c.masterViewIds || c.masterViewIds.length === 0)) {
            return fail({ message: `clients[${i}].masterViewIds is required when that client's scope is SELECTED.`, path: `clients[${i}].masterViewIds` });
          }
          if (c.scope === "ALL" && c.masterViewIds !== undefined) {
            return fail({ message: `clients[${i}].masterViewIds must not be specified when that client's scope is ALL.`, path: `clients[${i}].masterViewIds` });
          }
        }
      }
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          await workspaceInst.syncLinkedWorkspaces(scope, clients);
          return ok(null, "Sync requested. Workspaces with ALL scope are synced afterwards in the background. Check getMasterLinkedWorkspaces (lastSync.syncStatus, hasPendingEntities) and getLinkedWorkspaceSyncDetails for results.");
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while syncing the linked workspaces");
    }
  },
});

defineTool({
  name: "getLinkedWorkspaceSyncDetails",
  description: `
    Use Case:
    1) Shows, for linked secondary (client) workspaces of a primary (master) workspace, the detailed result of the last sync and the changes still pending.
    2) Use this BEFORE syncLinkedWorkspaces to preview what would be pushed (pendingEntities), and AFTER it to see which data sources, tables and views synced or failed.

    Important Notes:
    1) workspaceId is the PRIMARY workspace. sandboxIds are link IDs of secondary workspaces (from getMasterLinkedWorkspaces; NOT workspaceIds). Omit sandboxIds to get all linked workspaces. An empty list is not supported.
    2) lastSync.entities.{dataSources, tables, views}[] carry status ("success" and "failure" are the values shown in the documentation) and a message. viewType / viewTypeId identify the kind of view (for example "Table" = 0, "Chart View" = 2 in the documentation's samples).
    3) pendingEntities.{tables, views}[] list primary-workspace views that were created or updated since the last sync (modifiedStatus "created" / "updated"); hasPendingEntities says whether there are any.
    4) Read-only.

    Arguments:
    - workspaceId (str): The ID of the primary workspace.
    - sandboxIds (list[str] | optional): 1-100 link IDs. Omit for all linked workspaces.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.workspaces: array of { sandboxId, workspaceId, workspaceName, lastSync, hasPendingEntities, pendingEntities }; data.count.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the primary (master) workspace"),
    sandboxIds: z.array(z.string()).min(1).max(100).optional().describe("Optional. Link IDs (sandboxId, not workspaceId) of the secondary workspaces, 1 to 100. Omit to get all linked workspaces (an empty list is not supported)"),
    orgId: orgIdArg,
  },
  returns: listResult("workspaces", SyncDetailsWorkspaceDto),
  handler: async ({ workspaceId, sandboxIds, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const result = await workspaceInst.getLinkedWorkspaceSyncDetails(sandboxIds);
          const workspaces: any[] = Array.isArray(result?.workspaces) ? result.workspaces : [];
          if (workspaces.length === 0) {
            return ok({ workspaces: [], count: 0 }, "No sync details found (no linked workspaces, or none matching sandboxIds).");
          }
          return ok({ workspaces, count: workspaces.length }, "Check hasPendingEntities / pendingEntities for changes waiting to be synced, and lastSync.entities for the last sync's per-view results.");
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the linked workspace sync details");
    }
  },
});
