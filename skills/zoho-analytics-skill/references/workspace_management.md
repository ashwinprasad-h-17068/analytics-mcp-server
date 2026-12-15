# Workspace Management

Workspaces are the top-level containers in Zoho Analytics, similar to databases. They hold all related tables, query tables, charts, dashboards, and other objects. Use these operations to manage the workspace lifecycle and the views/objects within a workspace.

**Terminology note:** In Zoho Analytics, an ordinary Table *is* a type of View (view type 0). The operations below use "view" broadly - it covers tables, query tables, charts, pivots, dashboards, and so on. When an operation targets a specific table, pass its ID as the `viewId`.

> **Looking for folder operations?** Organizing views into folders within a workspace is covered separately — see [Folder Management](./folder_management.md).


## 1. Create a Workspace

Creates a new workspace.

Arguments:
- workspaceName (required): The display name of the new workspace.

**Returns (`data`):** `{ "workspaceId": string }`

```js
return await tools.createWorkspace({
    "workspaceName": "<workspace_name>"
})
```

Example:

```js
return await tools.createWorkspace({
    "workspaceName": "Sales Analytics"
})
```


## 2. List Workspaces

Returns a list of workspaces accessible to the authenticated user.

Arguments:
- includeSharedWorkspaces (optional): When `true`, includes workspaces shared with the user in addition to workspaces the user owns. Defaults to `false`. Only enable when shared workspaces are relevant to the task - enabling it unnecessarily increases response time when many shared workspaces exist.
- containsStr (optional): Case-insensitive filter; returns only workspaces whose names contain the specified string (e.g. `"sales"` matches `"Sales Analytics"` and `"Global Sales Data"`).

**Returns (`data`):** `{ workspaces: Workspace[], count: number }` (at most 20). Each `Workspace` has `workspaceId`, `workspaceName` and `owned`.

```js
return await tools.getWorkspaceList({
    "includeSharedWorkspaces": <true/false>,
    "containsStr": "<string_to_filter_workspaces_based_on_name>"
})
```

Example:

```js
return await tools.getWorkspaceList({
    "includeSharedWorkspaces": true,
    "containsStr": "Sales"
})
```


## 3. List Views/Objects in a Workspace

Returns up to 20 views/objects within a workspace. Use the optional filters to narrow results to the types or names that are relevant to the current task.

Arguments:
- workspaceId (required): The unique identifier of the workspace. Obtain this from `getWorkspaceList`.
- allowedViewTypesIds (optional): Array of numeric view type IDs to restrict which kinds of objects are returned. Supported values:
  - `0` - Table
  - `2` - Chart
  - `3` - Pivot Table
  - `4` - Summary View
  - `6` - Query Table
  - `7` - Dashboard

  Defaults to `[0, 6]` (tables and query tables) if omitted.
- viewContainsStr (optional): Case-insensitive string filter on view names.

**Returns (`data`):** `{ views: ViewSummary[], count: number }`. Each `ViewSummary` has `viewId`, `viewName` and `viewDesc`.

Important Notes:
- At most 20 views are returned per call. When a workspace has many views and only some are relevant, use paginated calls and write intermediate results to a temp file; return the top relevant matches once identified.

```js
return await tools.searchViews({
    "workspaceId": "<workspace_id>",
    "allowedViewTypesIds": [0, 6],
    "viewContainsStr": "<name_filter>"
})
```

Example:

```js
return await tools.searchViews({
    "workspaceId": "123456789",
    "allowedViewTypesIds": [0, 2],
    "viewContainsStr": "sales"
})
```


## 4. Delete a View

Deletes a view (table, report, dashboard, or any other object) from a workspace. Confirm you have the correct `viewId` before calling it. Deleted views can be listed and restored through the trash (see section 6).

Arguments:
- workspaceId (required): The ID of the workspace that contains the view to delete.
- viewId (required): The ID of the view to delete. Use `searchViews` to look up the ID if you don't already have it.
- orgId (optional): The ID of the organization to which the workspace belongs. Defaults to the configured `ORGID` if not provided. Required when working with views in a shared/org workspace that differs from the default org.

**Returns (`data`):** `null`; the confirmation is in `messages`.

```js
return await tools.deleteView({
    "workspaceId": "<workspace_id>",
    "viewId": "<view_id>",
    "orgId": "<org_id>"
})
```

Example:

```js
return await tools.deleteView({
    "workspaceId": "123456789",
    "viewId": "987654321"
})
```


## 5. Find Dependents of a View or Column

Finds what depends on a view or on a column, so you can judge the impact of changing or deleting it. **Run it before `deleteView`, before deleting a column (`deleteColumn` with `deleteDependentViews`, which also deletes the dependents), and before editing a table or query table that other objects are built on.** Read-only.

Arguments:
- `workspaceId` (required): The workspace that contains the object.
- `objectType` (required): `"view"` or `"column"`.
- `objectId` (required): The view id (for `"view"`) or the column id (for `"column"`). Use `searchViews` / `getViewDetails` to find them.
- `viewId` (required when `objectType` is `"column"`): The id of the view that owns the column. Column ids are scoped to a view, so the lookup cannot work without it. Ignored for `"view"`.

Important Notes:
- For a **view**, the API returns dependent **views only**: `customFormulas` and `aggregateFormulas` are always empty, which does not mean no formulas use the view.
- For a **column**, you get dependent views, custom formula columns and aggregate formulas.
- The docs do not say whether dependents are direct only or also indirect, or whether results are limited. The two lookups write the view type differently (`"Query Table"` for views, `"QueryTable"` for columns); the value is returned as the API sends it.

**Returns (`data`):** `{ objectType, objectId, views: { viewId, viewName, viewTypeId, viewType }[], customFormulas: { columnId, columnName }[], aggregateFormulas: { formulaId, formulaName, parentViewName, parentViewId }[], count }`.

```js
return await tools.getDependents({
    "workspaceId": "<workspace_id>",
    "objectType": "view",
    "objectId": "<view_id>"
})
```

```js
return await tools.getDependents({
    "workspaceId": "<workspace_id>",
    "objectType": "column",
    "objectId": "<column_id>",
    "viewId": "<id_of_the_view_that_owns_the_column>"
})
```

Example — what uses the `Region` column of a table:

```js
return await tools.getDependents({
    "workspaceId": "1767024000008793001",
    "objectType": "column",
    "objectId": "1767024000009066002",
    "viewId": "1767024000008793002"
})
```

Sample `data`:
```json
{
    "objectType": "column",
    "objectId": "1767024000009066002",
    "views": [{ "viewId": "1767024000009120004", "viewName": "Go_QT", "viewTypeId": 6, "viewType": "QueryTable", "reportType": "QueryTable" }],
    "customFormulas": [{ "columnId": "1767024000009066006", "columnName": "C1" }],
    "aggregateFormulas": [{ "formulaId": "1767024000009137005", "formulaName": "F2", "parentViewName": "CS_1", "parentViewId": "1767024000008793002" }],
    "count": 3
}
```

Example — check before deleting a view:

```js
const { data } = await tools.getDependents({ workspaceId: "123456789", objectType: "view", objectId: "987654321" });
if (data.count > 0) return { blocked: "Other views depend on it. Confirm with the user.", dependents: data.views };
return await tools.deleteView({ workspaceId: "123456789", viewId: "987654321" });
```


## 6. Trash: List and Restore Deleted Views

Views removed with `deleteView` can be listed with `getTrashViews` and brought back with `restoreTrashView`. Deleted tables, charts and pivots all go to the trash and can be restored (`withDependents: true` also works). Restoring a view twice fails with a clear `7929 already restored` error. The documentation does not say how long a view stays in the trash or who can see it.

### 6.1 List the trash (`getTrashViews`)

Read-only. Arguments: `workspaceId` (required), `orgId` (optional).

**Returns (`data`):** `{ "views": [{ "viewId", "viewName", "viewType", "deletedTime", "deletedBy" }], "count": number }`. `deletedTime` is a string exactly as the API sends it (the sample looks like epoch milliseconds; the unit is not documented). `deletedBy` is an email address. The documented sample shows tables only.

```js
return await tools.getTrashViews({ workspaceId: "123456789" });
```

### 6.2 Restore a view (`restoreTrashView`)

Puts a deleted view back in the workspace. **This changes the workspace: confirm the view with the user first.** One view per call.

Arguments:
- workspaceId (required): The ID of the workspace.
- viewId (required): The `viewId` from `getTrashViews`.
- withDependents (optional, default false): Also restore the view's dependent views. The documentation does not define "dependent views", and `true` has not been confirmed against the live API.
- orgId (optional): Defaults to the configured `ORGID`.

**Returns (`data`):** `null`. Not documented: name conflicts, where the view lands (folder, sharing, permissions), partial failure with dependents, and whether the restore is finished when the call returns, so check the result afterwards.

```js
const trash = await tools.getTrashViews({ workspaceId: "123456789" });
const view = trash.data.views.find(v => v.viewName === "SalesTable");
if (!view) return { notFound: "SalesTable is not in the trash" };
await tools.restoreTrashView({ workspaceId: "123456789", viewId: view.viewId });
return await tools.getViewDetails({ workspaceId: "123456789", viewId: view.viewId });
```
