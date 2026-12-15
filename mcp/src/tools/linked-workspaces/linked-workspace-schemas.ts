import { z } from "zod";

export const orgIdArg = z
  .string()
  .optional()
  .describe("The ID of the organization. Defaults to config.ORGID if not provided");

export const SCOPES = ["ALL", "SELECTED"] as const;

// ---- Request schemas ----

/** Secondary (client) workspaces to link or check, grouped by the organization that owns them. */
export const ClientsInputSchema = z
  .array(
    z.object({
      orgId: z.string().describe("ID of the organization that owns the secondary workspaces. The caller must be an Account Admin or Organization Admin of that organization"),
      workspaceIds: z.array(z.string()).min(1).max(100).describe("IDs of the secondary workspaces (1 to 100). Each must belong to orgId. Duplicates are removed by the server"),
    })
  )
  .min(1)
  .max(100)
  .describe("Secondary (client) workspaces grouped by owning organization (1 to 100 groups)");

/** Converts the string org ids to the JSON numbers the API requires. Returns an error text when an id is not numeric. */
export function toApiClients(
  clients: { orgId: string; workspaceIds: string[] }[]
): { ok: true; value: { orgId: number; workspaceIds: string[] }[] } | { ok: false; message: string; path: string } {
  const value: { orgId: number; workspaceIds: string[] }[] = [];
  for (let i = 0; i < clients.length; i++) {
    const n = Number(clients[i].orgId);
    if (!/^\d+$/.test(clients[i].orgId.trim()) || !Number.isSafeInteger(n)) {
      return { ok: false, message: `clients[${i}].orgId '${clients[i].orgId}' is not a valid numeric organization ID.`, path: `clients[${i}].orgId` };
    }
    value.push({ orgId: n, workspaceIds: clients[i].workspaceIds });
  }
  return { ok: true, value };
}

export const SyncClientSchema = z.object({
  sandboxId: z.string().describe("Link ID (sandboxId) of a secondary workspace, from getMasterLinkedWorkspaces. NOT the workspaceId"),
  scope: z.enum(SCOPES).describe("ALL = sync all eligible views to this secondary workspace; SELECTED = sync only masterViewIds"),
  masterViewIds: z.array(z.string()).min(1).max(1000).optional().describe("View IDs of the primary workspace to sync (1 to 1000). Required when scope is SELECTED; must not be given when scope is ALL"),
});

// ---- Response DTOs ----

const LastSyncDto = z
  .looseObject({
    syncTime: z.string().nullish().describe('Time of the last sync in epoch milliseconds, as a string. "0" while the first sync is in progress'),
    syncStatus: z.string().nullish().describe('Values seen in the documentation: "success", "partialSuccess", "inProgress"'),
    syncedBy: z.string().nullish().describe("Email of the user who ran the sync"),
    syncedByName: z.string().nullish(),
    syncedByZuId: z.string().nullish(),
  })
  .meta({ id: "LinkedWorkspaceLastSync", description: "Result summary of the last sync of a secondary workspace" });

const SecondaryWorkspaceDto = z
  .looseObject({
    workspaceId: z.string(),
    workspaceName: z.string().nullish(),
    sandboxId: z.string().nullish().describe("Link ID of this secondary workspace; use it as sandboxId in syncLinkedWorkspaces, getLinkedWorkspaceSyncDetails and unlinkWorkspaces"),
    lastSync: LastSyncDto.nullish(),
    hasPendingEntities: z.boolean().nullish().describe("true when the primary workspace has changes that are not yet synced to this workspace"),
  })
  .meta({ id: "SecondaryWorkspace", description: "A secondary (client) workspace linked to a primary workspace" });

const WorkspaceRefDto = z.looseObject({
  workspaceId: z.string(),
  workspaceName: z.string().nullish(),
  orgId: z.string().nullish(),
  orgName: z.string().nullish(),
});

export const LinkedWorkspaceGroupDto = z
  .looseObject({
    master: WorkspaceRefDto.nullish().describe("The primary (master) workspace"),
    clients: z
      .array(
        z.looseObject({
          orgId: z.string().nullish(),
          orgName: z.string().nullish(),
          workspaces: z.array(SecondaryWorkspaceDto).nullish(),
        })
      )
      .nullish()
      .describe("Secondary (client) workspaces grouped by organization"),
  })
  .meta({ id: "LinkedWorkspaceGroup", description: "A primary workspace with its secondary workspaces" });

const EntityResultDto = z.looseObject({
  datasourceId: z.string().nullish(),
  datasourceName: z.string().nullish(),
  viewId: z.string().nullish(),
  viewName: z.string().nullish(),
  viewType: z.string().nullish().describe('e.g. "Table", "Chart View"'),
  viewTypeId: z.number().nullish(),
  status: z.string().nullish().describe('Values seen in the documentation: "success", "failure", "warning"'),
  message: z.string().nullish(),
});

const EntitiesDto = z.looseObject({
  dataSources: z.array(EntityResultDto).nullish(),
  tables: z.array(EntityResultDto).nullish(),
  views: z.array(EntityResultDto).nullish(),
});

export const CompatibilityDto = z
  .looseObject({
    clients: z
      .array(
        z.looseObject({
          orgId: z.string().nullish(),
          orgName: z.string().nullish(),
          workspaces: z
            .array(
              z.looseObject({
                workspaceId: z.string(),
                workspaceName: z.string().nullish(),
                isCompatible: z.boolean().nullish().describe("true when the workspace can be linked"),
                error: z.string().nullish().describe('Summary when not compatible, e.g. "Some entities have conflicts"'),
                entities: EntitiesDto.nullish().describe("Per data source / table / view compatibility results"),
              })
            )
            .nullish(),
        })
      )
      .nullish(),
  })
  .meta({ id: "LinkingCompatibility", description: "Linking compatibility of the checked workspaces, per organization" });

const PendingEntityDto = z.looseObject({
  viewId: z.string().nullish(),
  viewName: z.string().nullish(),
  viewType: z.string().nullish(),
  viewTypeId: z.number().nullish(),
  modifiedStatus: z.string().nullish().describe('"created" or "updated" (values seen in the documentation)'),
});

export const SyncDetailsWorkspaceDto = z
  .looseObject({
    sandboxId: z.string(),
    workspaceId: z.string().nullish(),
    workspaceName: z.string().nullish(),
    lastSync: LastSyncDto.extend({ entities: EntitiesDto.nullish().describe("Per-entity results of the last sync") }).nullish(),
    hasPendingEntities: z.boolean().nullish(),
    pendingEntities: z
      .looseObject({
        dataSources: z.array(z.looseObject({})).nullish(),
        tables: z.array(PendingEntityDto).nullish(),
        views: z.array(PendingEntityDto).nullish(),
      })
      .nullish()
      .describe("Changes of the primary workspace that a sync would push to this secondary workspace"),
  })
  .meta({ id: "LinkedWorkspaceSyncDetails", description: "Last sync result and pending changes of one secondary workspace" });
