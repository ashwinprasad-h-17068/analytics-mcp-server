# Linked Workspaces — Inspect and Sync

List linked workspaces and their sync state, preview what a sync would push, and push the primary workspace's changes. In `getMasterLinkedWorkspaces`, `getLinkedWorkspaceSyncDetails` and `syncLinkedWorkspaces`, `workspaceId` is the **primary** workspace. `orgId` is optional on every tool (defaults to the configured organization).

Remember: a secondary workspace has a `workspaceId` and a **`sandboxId`** (link id). Sync details, sync and unlink use the `sandboxId`.

---

## 1. List Linked Workspaces of the Organization

Lists every primary workspace in the organization with its secondary workspaces.

**Arguments:** none (optional `orgId`).

**Returns (`data`):** `{ linkedWorkspaces: [{ master, clients }], count }`. `master` is `{ workspaceId, workspaceName, orgId, orgName }`. `clients` is a list per organization: `{ orgId, orgName, workspaces: [{ workspaceId, workspaceName, sandboxId, lastSync, hasPendingEntities }] }`.

`lastSync` is `{ syncTime, syncStatus, syncedBy, syncedByName, syncedByZuId }`. `syncTime` is epoch milliseconds as a string (`"0"` while the first sync is running). `syncStatus` values seen in the docs: `success`, `partialSuccess`, `inProgress`. `hasPendingEntities: true` means the primary workspace has changes not yet synced.

```js
return await tools.getOrgLinkedWorkspaces({})
```

---

## 2. List Secondary Workspaces of a Primary Workspace

Same information for one primary workspace. Use it to get the `sandboxId` values and to check sync state.

**Arguments:** `workspaceId` (required): the primary workspace.

**Returns (`data`):** same shape as above; `linkedWorkspaces` has one item.

```js
return await tools.getMasterLinkedWorkspaces({
    "workspaceId": "<primary_workspace_id>"
})
```

Sample `data.linkedWorkspaces[0].clients[0].workspaces[0]`:
```json
{
    "workspaceId": "466206000000071000",
    "workspaceName": "Northwind Sandbox",
    "sandboxId": "137687000012345001",
    "lastSync": { "syncTime": "1779226560981", "syncStatus": "partialSuccess", "syncedBy": "jane.doe@example.com", "syncedByName": "Jane Doe", "syncedByZuId": "60002000000000123" },
    "hasPendingEntities": true
}
```

---

## 3. Get Sync Details (preview and results)

Per secondary workspace: the per-entity result of the last sync and the changes still pending. Use it **before** a sync to preview what will be pushed, and **after** to see what failed. Read-only.

**Arguments:**
- `workspaceId` (required): the primary workspace.
- `sandboxIds` (optional, list of 1-100): link ids. Omit for all linked workspaces (an empty list is not supported).

**Returns (`data`):** `{ workspaces: [...], count }`. Each workspace: `{ sandboxId, workspaceId, workspaceName, lastSync, hasPendingEntities, pendingEntities }`.
- `lastSync.entities.dataSources / tables / views[]`: results with `status` (`success`, `failure`) and `message` (e.g. "Formula column missing in client workspace"); views also have `viewId`, `viewName`, `viewType`.
- `pendingEntities.tables / views[]`: primary-workspace views created or updated since the last sync: `{ viewId, viewName, viewType, modifiedStatus }` with `modifiedStatus` `created` or `updated`.

```js
return await tools.getLinkedWorkspaceSyncDetails({
    "workspaceId": "<primary_workspace_id>",
    "sandboxIds": ["<sandbox_id>"]
})
```

---

## 4. Sync Linked Workspaces

Pushes the primary workspace's modelling changes to its secondary workspaces.

**Arguments:**
- `workspaceId` (required): the primary workspace.
- `scope` (required): `ALL` (every linked secondary workspace) or `SELECTED` (only those in `clients`). Upper case.
- `clients` (list of 1-100): **required with `SELECTED`, must not be given with `ALL`**. Each item:
  - `sandboxId` (required): link id of the secondary workspace.
  - `scope` (required): `ALL` (all eligible views) or `SELECTED` (only `masterViewIds`).
  - `masterViewIds` (list of 1-1000): primary-workspace view ids. **Required when the item's scope is `SELECTED`; not allowed when `ALL`.**
  - One request can mix `ALL` and `SELECTED` items.

**Important Notes:**
- **Writes to the secondary workspaces**, possibly in other organizations. The docs do not say whether existing content there is overwritten. Preview with `getLinkedWorkspaceSyncDetails` and confirm with the user first.
- Per the docs, `SELECTED`-scope workspaces are synced during the request, while `ALL`-scope workspaces are scheduled and synced afterwards. The call returning does not mean every sync is done: check `lastSync.syncStatus` and `hasPendingEntities` (`getMasterLinkedWorkspaces`) and per-view results (`getLinkedWorkspaceSyncDetails`).

**Returns (`data`):** `null`.

```js
return await tools.syncLinkedWorkspaces({
    "workspaceId": "<primary_workspace_id>",
    "scope": "ALL"
})
```

**Example** — push two views to one secondary workspace and everything to another:

```js
return await tools.syncLinkedWorkspaces({
    "workspaceId": "137687000271334001",
    "scope": "SELECTED",
    "clients": [
        { "sandboxId": "137687000012345001", "scope": "SELECTED", "masterViewIds": ["466206000000105001", "137687000006991601"] },
        { "sandboxId": "137687000012345002", "scope": "ALL" }
    ]
})
```

---

## Common Workflow: Preview, sync, verify

```js
const workspaceId = "137687000271334001";
const { data: { workspaces } } = await tools.getLinkedWorkspaceSyncDetails({ workspaceId });
const pending = workspaces.filter(w => w.hasPendingEntities);
// Show `pending` (their pendingEntities) to the user and get a go-ahead before syncing.
if (pending.length === 0) return { message: "Nothing pending" };
await tools.syncLinkedWorkspaces({
    workspaceId,
    scope: "SELECTED",
    clients: pending.map(w => ({ sandboxId: w.sandboxId, scope: "ALL" }))
});
return await tools.getLinkedWorkspaceSyncDetails({ workspaceId, sandboxIds: pending.map(w => w.sandboxId) });
```
