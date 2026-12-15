# Users, Groups and Roles

Read-only lookups of the people and access definitions you need before sharing: the organization's users, a workspace's users, a workspace's groups and the organization's custom roles. These tools cannot add, remove or change users, groups or roles. The results contain email addresses: show the user only what they need. `orgId` is optional on every tool (defaults to the configured organization). Listing may need admin rights; the docs do not say.

Typical use: find emails and group ids here, then call `shareViews` (documented in the Sharing and Permissions reference).

---

## 1. List Organization Users

**Arguments:** none (optional `orgId`).

**Returns (`data`):** `{ users: [{ emailId, status, role }], count }`. `role` is text such as `"Organization Admin"` or `"User"` (the docs give no full list). `status` is a boolean (`true` in every documented sample; its meaning is not explained).

```js
return await tools.getOrgUsers({})
```

Sample `data.users`:
```json
[
    { "emailId": "user1@gmail.com", "status": true, "role": "Organization Admin" },
    { "emailId": "user2@gmail.com", "status": true, "role": "User" }
]
```

---

## 2. List Workspace Users

Users who have access to one workspace, with their workspace role.

**Arguments:** `workspaceId` (required).

**Returns (`data`):** `{ users: [{ emailId, status, role }], count }`. Roles in the docs' sample: `"Account Admin"`, `"Workspace Admin"`.

```js
return await tools.getWorkspaceUsers({
    "workspaceId": "<workspace_id>"
})
```

---

## 3. List Workspace Groups

User groups of a workspace with their members. Use `groupId` as `groupIds` in the sharing tools.

**Arguments:** `workspaceId` (required).

**Returns (`data`):** `{ groups: [{ groupId, groupName, groupDesc, groupMembers }], count }`. `groupMembers` is a list of member email addresses.

```js
return await tools.getWorkspaceGroups({
    "workspaceId": "<workspace_id>"
})
```

Sample `data.groups` item:
```json
{ "groupId": "1767024000003150004", "groupName": "Group-1", "groupDesc": "", "groupMembers": ["user+1@zoho.com", "bruce.wn@zoho.com"] }
```

---

## 4. List Custom Roles

Custom roles defined in the organization, with their access type and permissions. Roles are organization-wide.

**Arguments:** none (optional `orgId`).

**Returns (`data`):** `{ roles: [{ roleId, roleName, accessType, permissions }], count }`. `accessType` is text such as `"ALL_REPORTS_AND_DASHBOARDS"` (the only value in the docs). `permissions` has these groups, each a set of booleans:

| Group | Flags |
|---|---|
| `createPermissions` | `createFolder`, `createTable`, `createQueryTable`, `createFormula` |
| `dataPermissions` | `addRow`, `modifyRow`, `deleteRow`, `importAppend`, `importAddOrUpdate`, `importDeleteAllAdd`, `importDeleteUpdateAdd`, `dataArchives` |
| `designPermissions` | `designModify` |
| `interactionPermissions` | `read`, `vud`, `drillDown`, `drillThrough`, `drillActions`, `insight` |
| `sharePermissions` | `share`, `discussion`, `privateLinks`, `accessAdminPresets`, `createPreset` |
| `publishPermissions` | `export`, `manageEmailSchedules`, `allEmailSchedulesAccess`, `manageDataAlerts`, `allDataAlertsAccess`, `createSlideshow`, `publicViews` |

The docs do not say how a custom role is assigned to a user, or whether it shows in a user's `role`; no tool assigns roles.

```js
return await tools.getCustomRoles({})
```

---

## Common Workflow: Find who to share with

```js
const workspaceId = "1669024000008741001";
const { data: { groups } } = await tools.getWorkspaceGroups({ workspaceId });
const salesGroup = groups.find(g => g.groupName === "Sales");
const { data: { users } } = await tools.getWorkspaceUsers({ workspaceId });
return { groupId: salesGroup?.groupId, members: salesGroup?.groupMembers, workspaceUsers: users.map(u => u.emailId) };
```
