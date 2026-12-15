# Sharing and Permissions

Share views (tables, reports, dashboards) with users, change or revoke that access, see who has access, and check your own permissions on a view. `orgId` is optional on every tool (defaults to the configured organization).

> **Sharing grants or revokes real access for real people, possibly outside the organization, and can send them email.** Confirm with the user who gets access, to which views, with which permissions, and whether to send an invitation, before `shareViews`, `updateSharedDetails` or `removeShare`.

## Permissions

`permissions` is an object of booleans. `read` is required and must be `true`; every other flag defaults to `false`. Grant the minimum needed.

| Flag | Allows |
|---|---|
| `read` | Access the view (must be `true`) |
| `export` | Export the view's data |
| `vud` | View underlying data |
| `drillDown` | Drill down in charts |
| `addRow` / `updateRow` / `deleteRow` | Add / update / delete rows of a table |
| `deleteAllRows` | Delete all rows of a table |
| `importAppend` | Import with APPEND |
| `importAddOrUpdate` | Import with UPDATEADD |
| `importDeleteAllAdd` | Import with TRUNCATEADD (replaces all rows) |
| `share` | The user can share the view with others |
| `discussion` | Comment on the view |

---

## 1. Share Views

Gives users (and optionally groups or a white-label domain) access to views.

**Arguments:**
- `workspaceId`, `viewIds` (list), `emailIds` (list), `permissions` (required).
- `inviteMail` (boolean): send an invitation email. **Its default is not documented: always set it explicitly after asking the user.** `mailSubject`, `mailMessage` and `inviteMailCCMe` (copy to you) apply only when an invitation is sent.
- `criteria` (string): row filter for the shared data in filter-criteria syntax, e.g. `"Sales"."Region" = 'East'`; variables work too: `"Sales"."Region" = ${Regional Managers}`. `inheritParentFilterCriteria` (boolean, reports only) also applies the parent tables' criteria.
- `columns` (list of `{ tableName, columnNames }`): limit the shared columns. `vudColumns`: limit the underlying-data columns, only with `permissions.vud`. `drillColumns`: limit the drill-down columns, only with `permissions.drillDown`. `includeAllColsForVUD` (default `false`).
- `groupIds` (list): groups to share with. Find them with `getWorkspaceGroups`; find user emails with `getOrgUsers` / `getWorkspaceUsers`. `domainName`: white-label domain.
- `validateSystemTags` (boolean, default `true`): when System Tags are enabled, the whole request is rejected if any view has an *Outdated* tag.

**Important Notes:**
- The docs do not say whether sharing again adds to or replaces existing shares. Verify with `getSharedDetails`.

**Returns (`data`):** `null`.

```js
return await tools.shareViews({
    "workspaceId": "<workspace_id>",
    "viewIds": ["<view_id_1>", "<view_id_2>"],
    "emailIds": ["<user_email>"],
    "permissions": { "read": true, "export": true },
    "inviteMail": false
})
```

**Example** — read-only access to a region's rows, with an invitation:

```js
return await tools.shareViews({
    "workspaceId": "1669024000008741001",
    "viewIds": ["1669024000008741002"],
    "emailIds": ["asha@example.com"],
    "permissions": { "read": true, "discussion": true },
    "criteria": "\"Sales\".\"Region\" = 'East'",
    "inviteMail": true,
    "mailSubject": "Sales dashboard",
    "mailMessage": "You now have access to the East region dashboard."
})
```

---

## 2. Get Shared Details

Shows who each view is shared with. Read-only; use it to audit access, before an update, and to verify changes.

**Arguments:** `workspaceId`, `viewIds` (list, required).

**Returns (`data`):** `{ sharedDetails: [{ viewId, shareInfo: [...] }], count }`. Each `shareInfo` entry: `sharedTo` (user email; `"Public Visitor"` and `"Private Link"` entries appear in the docs' sample for public and private-link shares), `sharedBy`, `permissions` (flags; the response may also show `importDeleteUpdateAdd` and `insight`), `permissionString` (e.g. `"Read Access, Allow Commenting"`), `criteria`, `inheritParentFilterCriteria` (`"true"`/`"false"` string), `sharedColumns`, `vudColumns`, `drillColumns`, `isGroupShare`. The docs do not explain `publicPermLevel`, `isROUser` or the negative `sharedToZuId` values.

```js
return await tools.getSharedDetails({
    "workspaceId": "<workspace_id>",
    "viewIds": ["<view_id_1>", "<view_id_2>"]
})
```

---

## 3. Update Shared Details

Changes how **one view** is shared with the given users (permissions, criteria, column limits).

**Arguments:** `workspaceId`, `viewId`, `emailIds`, `permissions` (required); optional `groupIds`, `criteria`, `inheritParentFilterCriteria`, `domainName`, `columns`, `vudColumns`, `drillColumns`, `includeAllColsForVUD`, `validateSystemTags` (same meaning as in share). There are no invitation-mail options here.

**Important Notes:**
- The docs do not say whether the users you pass replace or extend the existing shares, or what happens to users you leave out. **Read first with `getSharedDetails`**, then send the complete intended settings for the users you change.
- The docs mark `groupIds` required but their sample omits it, so it is optional here. If the API complains, try `groupIds: []`.
- One view per call; loop for several views.

**Returns (`data`):** `null`.

```js
return await tools.updateSharedDetails({
    "workspaceId": "<workspace_id>",
    "viewId": "<view_id>",
    "emailIds": ["<user_email>"],
    "permissions": { "read": true, "export": true, "vud": true }
})
```

---

## 4. Remove Share

Revokes access of the given users.

**Arguments:**
- `workspaceId`, `emailIds` (list, required).
- Exactly one of `viewIds` (list: views to unshare) or `removeAllViews: true` (**every** view shared with those users). The docs do not say what happens with neither or both, so the tool requires exactly one.
- `groupIds` (list) and `domainName` (string): remove group or white-label-domain shares.

**Important Notes:**
- The docs do not say whether removal can be undone. Sharing again restores access, but criteria and column limits must be given again. Confirm with the user first, especially for `removeAllViews`.

**Returns (`data`):** `null`.

```js
return await tools.removeShare({
    "workspaceId": "<workspace_id>",
    "emailIds": ["<user_email>"],
    "viewIds": ["<view_id>"]
})
```

**Example** — remove a leaving user from everything:

```js
return await tools.removeShare({
    "workspaceId": "1669024000008741001",
    "emailIds": ["leaver@example.com"],
    "removeAllViews": true
})
```

---

## 5. Get My Permissions on a View

Returns what the connected account itself may do with a view. Read-only. For other users' access use `getSharedDetails`.

**Arguments:** `workspaceId`, `viewId` (both required).

**Returns (`data`):** `{ viewId, permissions: { read, export, vud, addRow, updateRow, deleteRow, deleteAllRows, importAppend, importAddOrUpdate, importDeleteAllAdd, importDeleteUpdateAdd, drillDown, share, discussion } }`, each a boolean.

```js
return await tools.getMyViewPermissions({
    "workspaceId": "<workspace_id>",
    "viewId": "<view_id>"
})
```

---

## Common Workflow: Share, then verify

```js
const workspaceId = "1669024000008741001";
const { data: { views } } = await tools.searchViews({ workspaceId, viewContainsStr: "Sales" });
const viewIds = views.map(v => v.viewId);
await tools.shareViews({ workspaceId, viewIds, emailIds: ["asha@example.com"], permissions: { read: true }, inviteMail: false });
return await tools.getSharedDetails({ workspaceId, viewIds });
```
