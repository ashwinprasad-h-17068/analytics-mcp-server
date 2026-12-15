# Linked Workspaces

Linked workspaces connect a **primary** workspace to one or more **secondary** workspaces (possibly in other organizations) so the primary workspace's modelling changes, new and updated views, can be pushed to the secondary ones. Use it to maintain one template workspace (tables, reports, dashboards) and roll it out to many workspaces that have the same kind of data.

The Zoho Analytics API and its responses call the primary workspace the **master** and the secondary workspaces the **clients**; argument names such as `clients` follow the API.

## Key ideas
- A secondary workspace has two ids: its `workspaceId` and a **`sandboxId`** (the link id). Sync, sync details and unlink use the **`sandboxId`**. Get it from `getMasterLinkedWorkspaces` or `getOrgLinkedWorkspaces`.
- Linking does not push anything. Pushing is a separate **sync**.

## Sub-areas

### 1. Check, link and unlink
Check whether workspaces can be linked, link them, remove links. Tools: `getLinkingCompatibility`, `linkWorkspaces`, `unlinkWorkspaces`.

→ Load [linked_workspaces_setup.md](./linked_workspaces_setup.md) for tool usage.

### 2. Inspect and sync
List the linked workspaces and their sync state, preview pending changes, push the primary workspace's changes. Tools: `getOrgLinkedWorkspaces`, `getMasterLinkedWorkspaces`, `getLinkedWorkspaceSyncDetails`, `syncLinkedWorkspaces`.

→ Load [linked_workspaces_sync.md](./linked_workspaces_sync.md) for tool usage.

## When to load what

| If you need to: | Load: |
|---|---|
| Link workspaces, check if they can be linked, unlink | setup |
| See which workspaces are linked, their sandbox ids, last sync | sync |
| Push changes from the primary workspace, preview or review a sync | sync |
| Set up and roll out for the first time | setup, then sync |

## Typical workflows

**Link and roll out:** `getLinkingCompatibility` → confirm with the user → `linkWorkspaces` → `getMasterLinkedWorkspaces` (sandbox ids) → `getLinkedWorkspaceSyncDetails` (preview `pendingEntities`) → `syncLinkedWorkspaces` → `getMasterLinkedWorkspaces` / `getLinkedWorkspaceSyncDetails` (check results).

**Push later changes:** `getLinkedWorkspaceSyncDetails` (what is pending) → `syncLinkedWorkspaces`.

## Things to know
- Linking, syncing and unlinking change real workspaces, possibly in other organizations. Confirm the workspaces and scope with the user first.
- You must be an Account Admin or Organization Admin of each secondary workspace's organization to check or link it.
- The docs do not say whether a sync overwrites existing content in a secondary workspace, what unlinking does to views already pushed, or whether any of this can be undone. They list no error codes.
- No tool lists the workspaces of another organization; take those ids from the user.
- Every tool takes an optional `orgId` (defaults to the configured organization); it is omitted in the reference files.
