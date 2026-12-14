# Data Sources — Sync, Refetch, Connection & Import Details

A **datasource** is an external source (database, cloud service, file or web/cloud-drive source) that tables in a workspace were imported from. These operations let you inspect datasources, trigger a re-sync, fix a broken connection, and check how the last import went.

Every operation takes an optional `orgId` (defaults to the configured organization); it is omitted below.

**Typical workflow:**
1. `getDatasources` — find the datasource, its `datasourceId`, `syncIntervalId` and the `viewId` of its tables.
2. `syncData` (whole datasource) or `refetchData` (one table) — start the sync.
3. `getLastImportDetails` (one table) or `getDatasources` (`lastDataSyncStatus`) — check the outcome. Syncs run in the background, so a successful call only means the sync was *started*.
4. If syncs fail because credentials or the endpoint changed, `updateDatasourceConnection`, then sync again.

---

## 1. Get Datasources

Lists the datasources of a workspace with their sync status, schedule and the tables imported from them.

**Arguments:**
- `workspaceId` (required): The ID of the workspace.

**Important Notes:**
- Three shapes can come back:
  - **Single-schedule sources** (e.g. databases): `datasourceId`, `syncIntervalId`, `schedule`, `tableDetails[]`.
  - **File / web sources**: may have **no** `datasourceId`; they cannot be synced with `syncData`.
  - **Multi-interval sources**: `syncIntervals[]`, each with its own `syncIntervalId`, `schedule` and `tableDetails[]`.
- Numeric values (`syncUsed`, `totalSyncAllowed`) and times are **strings**.
- `tableDetails[].viewId` is the table's ID for `refetchData` / `getLastImportDetails`.

**Returns (`data`):** `{ dataSources: Datasource[], count: number }`

```js
return await tools.getDatasources({
    "workspaceId": "<workspace_id>"
})
```

**Example response (`data.dataSources[0]`):**

```json
{
    "datasourceName": "Sales DB",
    "datasourceId": "35130000002001001",
    "source": "MYSQL",
    "lastDataSyncStatus": "Success",
    "lastDataSyncTime": "03 August, 2024 03:39:16 PM IST",
    "schedule": "Every day at 03:00 AM",
    "nextScheduleTime": "04 August, 2024 03:00:00 AM IST",
    "syncUsed": "1",
    "syncIntervalId": "35130000002001003",
    "totalSyncAllowed": "10",
    "tableDetails": [
        { "viewName": "Orders", "viewId": "35130000002001011", "sourceName": "orders", "lastSyncTime": "03 August, 2024 03:39:16 PM IST", "syncStatus": "Success" }
    ]
}
```

---

## 2. Sync Data

Starts an immediate sync of a datasource, re-importing data into **all** the tables built from it. To sync a single table, use `refetchData`.

**Arguments:**
- `workspaceId` (required): The ID of the workspace.
- `datasourceId` (required): The datasource to sync (from `getDatasources`).
- `userName` (optional): Datasource login username, if the sync needs the credentials re-supplied.
- `password` (optional): Datasource login password, same condition.
- `syncIntervalId` (optional): **Required only for multi-interval datasources** (those that return `syncIntervals[]`); selects which interval to sync.

**Important Notes:**
- Do not guess `syncIntervalId`; read it from `getDatasources`.
- Never echo `password` back to the user.
- The call returns once the sync is started. Check `getDatasources` (`lastDataSyncStatus`) or `getLastImportDetails` for the result.

**Returns (`data`):** `null`.

```js
return await tools.syncData({
    "workspaceId": "<workspace_id>",
    "datasourceId": "<datasource_id>"
})
```

**Example** — sync one interval of a multi-interval datasource:

```js
return await tools.syncData({
    "workspaceId": "35130000001055707",
    "datasourceId": "35130000002001001",
    "syncIntervalId": "35130000002001003"
})
```

---

## 3. Refetch Data

Re-fetches data from the datasource for **one table/view** only (instead of the whole datasource).

**Arguments:**
- `workspaceId` (required): The ID of the workspace.
- `viewId` (required): The table to re-fetch (`tableDetails[].viewId` from `getDatasources`).
- `userName` (optional): Datasource login username, if the refetch needs the credentials re-supplied.
- `password` (optional): Datasource login password, same condition.

**Important Notes:**
- Only works for tables that were imported from a datasource; use `getDatasources` to confirm.
- The call returns once the refetch is started; use `getLastImportDetails` to check the outcome.

**Returns (`data`):** `null`.

```js
return await tools.refetchData({
    "workspaceId": "<workspace_id>",
    "viewId": "<view_id>"
})
```

**Example:**

```js
return await tools.refetchData({
    "workspaceId": "35130000001055707",
    "viewId": "35130000002001011"
})
```

---

## 4. Update Datasource Connection

Updates the connection details (host, credentials, database, ...) of an existing database / cloud-service datasource.

**Arguments:**
- `workspaceId` (required): The ID of the workspace.
- `datasourceId` (required): The datasource to update (from `getDatasources`).
- `serviceName` (required): One of `AMAZON RDS`, `AMAZON REDSHIFT`, `MICROSOFT AZURE`, `GOOGLE CLOUD SQL`, `HEROKU POSTGRESQL`, `LOCAL DATABASE`, `SNOWFLAKE`, `AMAZON ATHENA`, `GOOGLE BIG QUERY`, `PANOPLY`, `RACKSPACE CLOUD`, `IBM CLOUD`, `ORACLE CLOUD`, `OTHER CLOUD SERVICES`.
- `hostName` (required): Endpoint/hostname. For `AMAZON ATHENA` it is the AWS **region**; for `SNOWFLAKE` the full **account name**.
- `userName` (required): Login username.
- `databaseType` (optional): One of `MYSQL`, `SQLSERVER`, `ORACLE`, `POSTGRESQL`, `MARIADB`, `AMAZON AURORA MYSQL`, `AMAZON AURORA POSTGRESQL`, `PERVASIVE`, `SYBASE`, `AMAZON ATHENA`, `SQL DATABASE`, `SYNAPSE ANALYTICS`, `MEMSQL`, `DB2`, `EXASOL`, `VERTICA`, `AMAZON VECTOR`, `GREENPLUM`, `DENODO`, `JDBC CONNECTION`, `SQL MANAGED INSTANCE`.
- `port` (optional, integer): Database port.
- `password` (optional): Login password.
- `cloudDatabaseName` (optional): Database name in the cloud service.
- `useSSL` (optional, boolean): Connect over SSL. Default `false`.
- Service-specific (optional):
  - `instanceName` — `SQLSERVER`: instance name (default instance if omitted).
  - `s3OutputLocation` — `AMAZON ATHENA`: must start with `s3://`.
  - `warehouseName` — `SNOWFLAKE`: an active warehouse the user can access.
  - `sId` — `ORACLE`: the Oracle service name.
  - `projectId`, `refreshToken`, `accessToken` — `GOOGLE BIG QUERY`.

**Important Notes:**
- The full connection is submitted, so always send `serviceName`, `hostName`, `userName` plus the password and any service-specific fields; do not send only the one thing that changed.
- Ask the user for credentials; never invent them and never repeat them in your reply.
- Run `syncData` afterwards to verify the new connection works.

**Returns (`data`):** `null`.

```js
return await tools.updateDatasourceConnection({
    "workspaceId": "<workspace_id>",
    "datasourceId": "<datasource_id>",
    "serviceName": "<service_name>",
    "databaseType": "<database_type>",
    "hostName": "<host>",
    "port": 5432,
    "userName": "<user>",
    "password": "<password>",
    "cloudDatabaseName": "<database>"
})
```

**Example** — repoint an Amazon RDS PostgreSQL datasource, then verify:

```js
await tools.updateDatasourceConnection({
    "workspaceId": "35130000001055707",
    "datasourceId": "35130000002001001",
    "serviceName": "AMAZON RDS",
    "databaseType": "POSTGRESQL",
    "hostName": "mydb.abc123.us-east-1.rds.amazonaws.com",
    "port": 5432,
    "userName": "analytics_ro",
    "password": "<password supplied by the user>",
    "cloudDatabaseName": "sampledb",
    "useSSL": true
})
return await tools.syncData({
    "workspaceId": "35130000001055707",
    "datasourceId": "35130000002001001"
})
```

---

## 5. Get Last Import Details

Returns the most recent import into a table/view: when it ran, its status, and column/row counts. Use it to check the result of `importData`, `syncData` or `refetchData`, or to see why rows failed.

**Arguments:**
- `workspaceId` (required): The ID of the workspace.
- `viewId` (required): The table/view.

**Important Notes:**
- Counts are **strings**. `importErrors` is empty when there were no errors.
- `rows.failed` > `0` or a non-`Success` `lastImportStatus` means some data did not load; read `importErrors`.

**Returns (`data`):** `{ viewName, lastImportTime, lastImportStatus, columns: { total, success }, rows: { total, success, warning, failed }, importErrors }`

```js
return await tools.getLastImportDetails({
    "workspaceId": "<workspace_id>",
    "viewId": "<view_id>"
})
```

**Example response (`data`):**

```json
{
    "viewName": "SampleSales",
    "lastImportTime": "18 October, 2021 11:02:41 AM GMT",
    "lastImportStatus": "Success",
    "columns": { "total": "7", "success": "7" },
    "rows": { "total": "755", "success": "755", "warning": "0", "failed": "0" },
    "importErrors": ""
}
```
