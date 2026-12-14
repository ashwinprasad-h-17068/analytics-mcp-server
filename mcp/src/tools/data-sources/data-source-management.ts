import { z } from "zod";
import { defineTool } from "../../tool-registry";
import { getAnalyticsClient, config } from "../../utils/apiUtil";
import { retryWithFallback } from "../../utils/common";
import { ok, failFromError } from "../../response";
import { NoData } from "../../dtos";

// ---- DTOs ----

const DatasourceTableDto = z.looseObject({
  viewName: z.string().nullish(),
  viewId: z.string().nullish(),
  sourceName: z.string().nullish().describe("Name of the source table in the external database (database sources only)"),
  lastSyncTime: z.string().nullish(),
  syncStatus: z.string().nullish().describe("e.g. Success, Partial Success"),
});

const SyncIntervalDto = z.looseObject({
  syncIntervalId: z.string().nullish(),
  lastDataSyncStatus: z.string().nullish(),
  lastDataSyncTime: z.string().nullish(),
  schedule: z.string().nullish(),
  nextScheduleTime: z.string().nullish(),
  syncUsed: z.string().nullish(),
  tableDetails: z.array(DatasourceTableDto).optional(),
});

const DatasourceDto = z
  .looseObject({
    datasourceName: z.string().nullish(),
    datasourceId: z.string().nullish().describe("Absent for some file / web sources, which cannot be synced with syncData"),
    source: z.string().nullish().describe("Source type, e.g. a database or cloud service name"),
    fileType: z.string().nullish().describe("File / web sources only"),
    lastDataSyncStatus: z.string().nullish(),
    lastDataSyncTime: z.string().nullish(),
    schedule: z.string().nullish(),
    nextScheduleTime: z.string().nullish(),
    syncUsed: z.string().nullish(),
    totalSyncAllowed: z.string().nullish(),
    syncIntervalId: z.string().nullish().describe("Single-schedule datasources"),
    tableDetails: z.array(DatasourceTableDto).optional().describe("Tables imported from this datasource (single-schedule sources)"),
    syncIntervals: z
      .array(SyncIntervalDto)
      .optional()
      .describe("Multi-interval datasources only; pass one syncIntervalId to syncData"),
  })
  .meta({ id: "Datasource", description: "A datasource of a workspace; numeric values are returned as strings" });

const ImportCountDto = z.looseObject({
  total: z.string().nullish(),
  success: z.string().nullish(),
  warning: z.string().nullish(),
  failed: z.string().nullish(),
});

const LastImportDetailsDto = z
  .looseObject({
    viewName: z.string().nullish(),
    lastImportTime: z.string().nullish(),
    lastImportStatus: z.string().nullish(),
    columns: ImportCountDto.optional(),
    rows: ImportCountDto.optional(),
    importErrors: z.string().nullish(),
  })
  .meta({ id: "LastImportDetails", description: "Details of the most recent import into a view; counts are strings" });

const SERVICE_NAMES = [
  "AMAZON RDS",
  "AMAZON REDSHIFT",
  "MICROSOFT AZURE",
  "GOOGLE CLOUD SQL",
  "HEROKU POSTGRESQL",
  "LOCAL DATABASE",
  "SNOWFLAKE",
  "AMAZON ATHENA",
  "GOOGLE BIG QUERY",
  "PANOPLY",
  "RACKSPACE CLOUD",
  "IBM CLOUD",
  "ORACLE CLOUD",
  "OTHER CLOUD SERVICES",
] as const;

const DATABASE_TYPES = [
  "MYSQL",
  "SQLSERVER",
  "ORACLE",
  "POSTGRESQL",
  "MARIADB",
  "AMAZON AURORA MYSQL",
  "PERVASIVE",
  "SYBASE",
  "AMAZON ATHENA",
  "SQL DATABASE",
  "SYNAPSE ANALYTICS",
  "MEMSQL",
  "DB2",
  "AMAZON AURORA POSTGRESQL",
  "EXASOL",
  "VERTICA",
  "AMAZON VECTOR",
  "GREENPLUM",
  "DENODO",
  "JDBC CONNECTION",
  "SQL MANAGED INSTANCE",
] as const;

/** Copies only the keys that were actually provided, so undefined values never reach the API. */
function pick(source: Record<string, any>, keys: string[]): Record<string, any> {
  const out: Record<string, any> = {};
  for (const k of keys) {
    if (source[k] !== undefined && source[k] !== null) out[k] = source[k];
  }
  return out;
}

// ---- Tool Registrations ----

defineTool({
  name: "getDatasources",
  description: `
    Use Case:
    1) Lists the datasources of a workspace (databases, cloud services, files, web/cloud-drive sources) together with their sync status, schedule and the tables imported from them.
    2) Use this to obtain datasourceId (and syncIntervalId) before calling syncData or updateDatasourceConnection, and to check when/if data was last synced.

    Important Notes:
    1) Three shapes can be returned: single-schedule sources (datasourceId, syncIntervalId, tableDetails), file/web sources (may have no datasourceId) and multi-interval sources (syncIntervals[], each with its own syncIntervalId and tableDetails).
    2) Numeric values (syncUsed, totalSyncAllowed) and times are returned as strings.
    3) tableDetails[].viewId can be passed to refetchData or getLastImportDetails.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.dataSources (array of datasources) and data.count.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace whose datasources are listed"),
    orgId: z.string().optional().describe("The ID of the organization. Defaults to config.ORGID if not provided"),
  },
  returns: z.object({
    dataSources: z.array(DatasourceDto),
    count: z.number().describe("Number of datasources returned"),
  }),
  handler: async ({ workspaceId, orgId }) => {
    try {
      if (!orgId) {
        orgId = config.ORGID || "";
      }
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const dataSources = (await workspaceInst.getDatasources()) || [];
          if (dataSources.length === 0) {
            return ok({ dataSources: [], count: 0 }, "No datasources found in this workspace.");
          }
          return ok(
            { dataSources, count: dataSources.length },
            `Found ${dataSources.length} datasource(s). Use data.dataSources[].datasourceId with syncData or updateDatasourceConnection.`
          );
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching datasources");
    }
  },
});

defineTool({
  name: "syncData",
  description: `
    Use Case:
    1) Triggers an immediate data sync for a datasource, re-importing data from the external source into all the tables built from it.
    2) Use refetchData instead when only one specific table/view should be re-synced.

    Important Notes:
    1) Use getDatasources to obtain datasourceId (and syncIntervalId).
    2) The sync is started in the background; use getDatasources (lastDataSyncStatus) or getLastImportDetails to check the outcome.
    3) userName and password are only needed when the datasource requires the credentials to be re-supplied for the sync.
    4) syncIntervalId is required only for datasources that have multiple sync intervals (getDatasources returns syncIntervals[]); it selects which interval to sync.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - datasourceId (str): The ID of the datasource to sync.
    - userName (str | optional): Datasource login username.
    - password (str | optional): Datasource login password.
    - syncIntervalId (str | optional): Sync interval to sync, for multi-interval datasources.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - A success message once the sync has been initiated (data is null).
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace containing the datasource"),
    datasourceId: z.string().describe("The ID of the datasource to sync (from getDatasources)"),
    userName: z.string().optional().describe("Optional. Datasource login username, if the sync needs it"),
    password: z.string().optional().describe("Optional. Datasource login password, if the sync needs it"),
    syncIntervalId: z
      .string()
      .optional()
      .describe("Optional. Required only for datasources with multiple sync intervals; the interval to sync"),
    orgId: z.string().optional().describe("The ID of the organization. Defaults to config.ORGID if not provided"),
  },
  returns: NoData,
  handler: async ({ workspaceId, datasourceId, userName, password, syncIntervalId, orgId }) => {
    try {
      if (!orgId) {
        orgId = config.ORGID || "";
      }
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const syncConfig = pick({ userName, password, syncIntervalId }, ["userName", "password", "syncIntervalId"]);
          await workspaceInst.syncData(datasourceId, syncConfig);
          return ok(null, `Data sync initiated for datasource '${datasourceId}'. Use getDatasources to check lastDataSyncStatus.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while syncing the datasource");
    }
  },
});

defineTool({
  name: "refetchData",
  description: `
    Use Case:
    1) Re-fetches (syncs) data from the datasource for one specific table/view, instead of the whole datasource.
    2) Use syncData to sync every table of a datasource.

    Important Notes:
    1) viewId is the table that was imported from the datasource (getDatasources returns it as tableDetails[].viewId).
    2) The refetch is started in the background; use getLastImportDetails to check the outcome.
    3) userName and password are only needed when the datasource requires the credentials to be re-supplied.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - viewId (str): The ID of the table/view to re-fetch.
    - userName (str | optional): Datasource login username.
    - password (str | optional): Datasource login password.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - A success message once the refetch has been initiated (data is null).
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace containing the view"),
    viewId: z.string().describe("The ID of the table/view to re-fetch from its datasource"),
    userName: z.string().optional().describe("Optional. Datasource login username, if the refetch needs it"),
    password: z.string().optional().describe("Optional. Datasource login password, if the refetch needs it"),
    orgId: z.string().optional().describe("The ID of the organization. Defaults to config.ORGID if not provided"),
  },
  returns: NoData,
  handler: async ({ workspaceId, viewId, userName, password, orgId }) => {
    try {
      if (!orgId) {
        orgId = config.ORGID || "";
      }
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const viewInst = ac.getViewInstance(org_id, workspace, viewId);
          await viewInst.refetchData(pick({ userName, password }, ["userName", "password"]));
          return ok(null, `Data refetch initiated for view '${viewId}'. Use getLastImportDetails to check the outcome.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while refetching data for the view");
    }
  },
});

defineTool({
  name: "updateDatasourceConnection",
  description: `
    Use Case:
    1) Updates the connection details (host, credentials, database, ...) of an existing database / cloud-service datasource.
    2) Use this when the source credentials or endpoint changed and syncs are failing.

    Important Notes:
    1) The whole connection is submitted, so always provide serviceName, hostName and userName; supply password and the service-specific fields too.
    2) hostName: the endpoint/hostname; for AMAZON ATHENA it is the AWS region; for SNOWFLAKE it is the full account name.
    3) Service-specific fields: instanceName (SQLSERVER), s3OutputLocation (AMAZON ATHENA, must start with s3://), warehouseName (SNOWFLAKE), sId (ORACLE service name), projectId + refreshToken + accessToken (GOOGLE BIG QUERY).
    4) useSSL defaults to false; set true to connect over SSL.
    5) Use getDatasources to obtain datasourceId. Run syncData afterwards to verify the connection.
    6) Never repeat credentials back to the user.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - datasourceId (str): The ID of the datasource to update.
    - serviceName (enum): Cloud service name.
    - hostName (str): Endpoint / hostname (see note 2).
    - userName (str): Login username.
    - databaseType (enum | optional), port (int | optional), password (str | optional), cloudDatabaseName (str | optional),
      instanceName, s3OutputLocation, warehouseName, sId, projectId, refreshToken, accessToken (str | optional), useSSL (boolean | optional).
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - A success message (data is null).
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace containing the datasource"),
    datasourceId: z.string().describe("The ID of the datasource to update (from getDatasources)"),
    serviceName: z.enum(SERVICE_NAMES).describe("Cloud service name, e.g. AMAZON RDS, SNOWFLAKE, GOOGLE BIG QUERY, LOCAL DATABASE"),
    databaseType: z.enum(DATABASE_TYPES).optional().describe("Optional. Database type, e.g. MYSQL, POSTGRESQL, SQLSERVER"),
    hostName: z
      .string()
      .describe("Endpoint / hostname. For AMAZON ATHENA the AWS region; for SNOWFLAKE the full account name"),
    port: z.number().int().optional().describe("Optional. Database port"),
    userName: z.string().describe("Login username for the service"),
    password: z.string().optional().describe("Optional. Login password for the service"),
    cloudDatabaseName: z.string().optional().describe("Optional. Database name in the cloud service"),
    instanceName: z.string().optional().describe("Optional. SQLSERVER only: instance name (default instance if omitted)"),
    s3OutputLocation: z.string().optional().describe("Optional. AMAZON ATHENA only: output location, must start with s3://"),
    warehouseName: z.string().optional().describe("Optional. SNOWFLAKE only: active warehouse the user can access"),
    sId: z.string().optional().describe("Optional. ORACLE only: the Oracle service name"),
    projectId: z.string().optional().describe("Optional. GOOGLE BIG QUERY only: GCP project ID"),
    refreshToken: z.string().optional().describe("Optional. GOOGLE BIG QUERY only: refresh token"),
    accessToken: z.string().optional().describe("Optional. GOOGLE BIG QUERY only: access token"),
    useSSL: z.boolean().optional().describe("Optional. Connect over SSL. Defaults to false"),
    orgId: z.string().optional().describe("The ID of the organization. Defaults to config.ORGID if not provided"),
  },
  returns: NoData,
  handler: async ({ workspaceId, datasourceId, orgId, ...connection }) => {
    try {
      if (!orgId) {
        orgId = config.ORGID || "";
      }
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const connectionConfig = pick(connection, Object.keys(connection));
          await workspaceInst.updateDatasourceConnection(datasourceId, connectionConfig);
          return ok(null, `Connection of datasource '${datasourceId}' updated successfully. Run syncData to verify it.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while updating the datasource connection");
    }
  },
});

defineTool({
  name: "getLastImportDetails",
  description: `
    Use Case:
    1) Returns the details of the most recent data import into a table/view: when it ran, its status, and column/row counts (success, warning, failed).
    2) Use this to check the outcome of importData, syncData or refetchData, or to find why rows failed to import.

    Important Notes:
    1) importErrors is empty when there were no errors.
    2) Counts are returned as strings.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - viewId (str): The ID of the table/view.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - viewName, lastImportTime, lastImportStatus, columns {total, success}, rows {total, success, warning, failed}, importErrors.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace containing the view"),
    viewId: z.string().describe("The ID of the table/view whose last import is inspected"),
    orgId: z.string().optional().describe("The ID of the organization. Defaults to config.ORGID if not provided"),
  },
  returns: LastImportDetailsDto,
  handler: async ({ workspaceId, viewId, orgId }) => {
    try {
      if (!orgId) {
        orgId = config.ORGID || "";
      }
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const viewInst = ac.getViewInstance(org_id, workspace, viewId);
          const details = await viewInst.getLastImportDetails();
          return ok(details as z.infer<typeof LastImportDetailsDto>, `Last import details for view '${viewId}'.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the last import details");
    }
  },
});
