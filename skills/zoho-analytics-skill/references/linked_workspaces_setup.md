# Linked Workspaces — Check, Link and Unlink

Check candidates, link them to a primary workspace, and remove links. In all three tools `workspaceId` is the **primary** workspace; the secondary workspaces are passed separately. `orgId` is optional on every tool (defaults to the configured organization).

---

## 1. Check Linking Compatibility

Checks whether workspaces can be linked as secondary workspaces, without linking anything. Run it before `linkWorkspaces`.

**Arguments:**
- `workspaceId` (required): The primary workspace.
- `clients` (required, list of 1-100): each `{ "orgId": "<org_id>", "workspaceIds": ["<workspace_id>", ...] }`, grouping candidate workspaces (1-100 per group) by the organization that owns them. You must be an Account Admin or Organization Admin of each `orgId`.

**Returns (`data`):** `{ clients: [{ orgId, orgName, workspaces: [{ workspaceId, workspaceName, isCompatible, error, entities }] }] }`. `entities` holds `dataSources`, `tables` and `views` arrays with `status` (`success`, `failure`, `warning` appear in the docs' samples) and a `message`.

```js
return await tools.getLinkingCompatibility({
    "workspaceId": "<primary_workspace_id>",
    "clients": [{ "orgId": "<org_id>", "workspaceIds": ["<workspace_id>"] }]
})
```

Sample `data.clients[0].workspaces[0]` for a workspace that cannot be linked as is:
```json
{
    "workspaceId": "466206000000071010",
    "workspaceName": "Northwind EU Sandbox",
    "isCompatible": false,
    "error": "Some entities have conflicts",
    "entities": {
        "dataSources": [{ "datasourceId": "466206000000095001", "datasourceName": "Books Connection", "status": "failure", "message": "Connection configuration differs" }],
        "tables": [{ "viewId": "137687000006991601", "viewName": "Sales_Fact", "status": "warning", "message": "Column structure differs" }],
        "views": [{ "viewId": "466206000000105001", "viewName": "Revenue by Region", "status": "failure", "message": "Formula column missing in client workspace" }]
    }
}
```

---

## 2. Link Workspaces

Links the given workspaces as secondary workspaces of the primary workspace. Nothing is pushed yet.

**Arguments:** `workspaceId` (primary) and `clients`, exactly as in the compatibility check.

**Important Notes:**
- Changes real workspaces, possibly in other organizations. Check compatibility first and confirm the list with the user.
- Workspaces already linked to this primary workspace are skipped; if none remain the call still succeeds.
- The docs do not say what linking does to the secondary workspaces' views or data, or whether it is asynchronous.
- Afterwards call `getMasterLinkedWorkspaces` to get each secondary workspace's `sandboxId`.

**Returns (`data`):** `null`.

```js
return await tools.linkWorkspaces({
    "workspaceId": "<primary_workspace_id>",
    "clients": [{ "orgId": "<org_id>", "workspaceIds": ["<workspace_id_1>", "<workspace_id_2>"] }]
})
```

**Example** — link two workspaces of another organization:

```js
return await tools.linkWorkspaces({
    "workspaceId": "137687000271334001",
    "clients": [{ "orgId": "700000654321", "workspaceIds": ["466206000000071000", "466206000000071010"] }]
})
```

---

## 3. Unlink Workspaces

Removes the link between the primary workspace and some or all of its secondary workspaces. The secondary workspaces themselves are not deleted.

**Arguments:**
- `workspaceId` (required): The primary workspace.
- `scope` (required): `ALL` (every secondary workspace) or `SELECTED` (upper case).
- `sandboxIds` (list, 1-100): the **link ids** (not workspace ids) of the workspaces to unlink, from `getMasterLinkedWorkspaces`. Required with `SELECTED`; **must not** be given with `ALL`.

**Important Notes:**
- The docs do not say what happens to views already pushed to the secondary workspaces, or whether it can be undone other than by linking again. Confirm with the user first, especially for `ALL`.

**Returns (`data`):** `null`.

```js
return await tools.unlinkWorkspaces({
    "workspaceId": "<primary_workspace_id>",
    "scope": "SELECTED",
    "sandboxIds": ["<sandbox_id_1>", "<sandbox_id_2>"]
})
```

**Example** — unlink everything:

```js
return await tools.unlinkWorkspaces({
    "workspaceId": "137687000271334001",
    "scope": "ALL"
})
```
