# Favorites

Mark views and workspaces as favorites of the **current user** so they are easy to find. Only the user's own favorites change; the view or workspace itself is never modified or deleted. Every action can be undone with the matching "remove" tool. The docs do not say what happens when you add something that is already a favorite, or remove something that is not. `searchViews` results include an `isFavorite` flag for views. `orgId` is optional on every tool (defaults to the configured organization).

---

## 1. Add a View to Favorites

**Arguments:**
- `workspaceId` (required): The workspace that contains the view.
- `viewId` (required): The view (from `searchViews`).

**Returns (`data`):** `null`.

```js
return await tools.addViewToFavorites({
    "workspaceId": "<workspace_id>",
    "viewId": "<view_id>"
})
```

**Example:**

```js
return await tools.addViewToFavorites({
    "workspaceId": "123456789",
    "viewId": "987654321"
})
```

---

## 2. Remove a View from Favorites

**Arguments:** `workspaceId`, `viewId` (both required).

**Returns (`data`):** `null`.

```js
return await tools.removeViewFromFavorites({
    "workspaceId": "<workspace_id>",
    "viewId": "<view_id>"
})
```

---

## 3. Add a Workspace to Favorites

**Arguments:** `workspaceId` (required): from `getWorkspaceList`.

**Returns (`data`):** `null`.

```js
return await tools.addWorkspaceToFavorites({
    "workspaceId": "<workspace_id>"
})
```

---

## 4. Remove a Workspace from Favorites

**Arguments:** `workspaceId` (required).

**Returns (`data`):** `null`.

```js
return await tools.removeWorkspaceFromFavorites({
    "workspaceId": "<workspace_id>"
})
```
