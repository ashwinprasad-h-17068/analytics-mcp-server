# Tags — Manage Tags

Create, update, delete and list the tags of a workspace. Typical order: `getTags` to see what exists, then `createTag` / `updateTag` / `deleteTag`. Attaching tags to views is covered in the Tags parent file's other leaf. `orgId` is optional on every tool (defaults to the configured organization).

---

## 1. List Tags

Returns every tag in the workspace. Call this first: you need tag ids for the other tools, and tag names must be unique.

**Arguments:**
- `workspaceId` (required): The workspace to list tags from.

**Returns (`data`):** `{ tags: { id, name, colorCode }[], count: number }`. An empty workspace returns `tags: []`, `count: 0`.

```js
return await tools.getTags({
    "workspaceId": "<workspace_id>"
})
```

**Example:**

```js
return await tools.getTags({
    "workspaceId": "466206000000060001"
})
```

Sample `data.tags`:
```json
[
    { "id": "466206000000061201", "name": "High Priority", "colorCode": "#FF0000" },
    { "id": "466206000000061202", "name": "Finance", "colorCode": "#00AA55" }
]
```

---

## 2. Create a Tag

Creates a tag. It is not attached to any view until you call `addTagsToViews`.

**Arguments:**
- `workspaceId` (required): The workspace in which to create the tag.
- `name` (required): 1 to 100 characters, unique in the workspace (case-sensitive comparison).
- `colorCode` (required): 6-digit hex colour, e.g. `"#FF0000"`. The `#` is optional (added for you); named colours like `"red"` and 3-digit hex are rejected before the call.

**Returns (`data`):** `{ tagId: string }`.

```js
return await tools.createTag({
    "workspaceId": "<workspace_id>",
    "name": "<tag_name>",
    "colorCode": "<#RRGGBB>"
})
```

**Example:**

```js
return await tools.createTag({
    "workspaceId": "466206000000060001",
    "name": "High Priority",
    "colorCode": "#FF0000"
})
```

---

## 3. Update a Tag

Renames a tag and/or changes its colour. The tag keeps its id and its views.

**Arguments:**
- `workspaceId` (required): The workspace that contains the tag.
- `tagId` (required): The tag to update (from `getTags`).
- `name` (optional): New name, 1 to 100 characters, unique in the workspace.
- `colorCode` (optional): New 6-digit hex colour (`#` optional).

**Important Notes:**
- At least one of `name` and `colorCode` is required; the tool rejects a call with neither.
- The documentation does not say what happens to an omitted field; it is expected to stay unchanged.

**Returns (`data`):** `null`.

```js
return await tools.updateTag({
    "workspaceId": "<workspace_id>",
    "tagId": "<tag_id>",
    "name": "<new_name>",
    "colorCode": "<#RRGGBB>"
})
```

**Example** — rename and recolour:

```js
return await tools.updateTag({
    "workspaceId": "466206000000060001",
    "tagId": "466206000000061201",
    "name": "Critical Priority",
    "colorCode": "#CC0000"
})
```

---

## 4. Delete a Tag

Permanently deletes a tag. All its associations with views are removed automatically.

**Arguments:**
- `workspaceId` (required): The workspace that contains the tag.
- `tagId` (required): The tag to delete (from `getTags`).

**Important Notes:**
- **Irreversible.** Confirm with the user before deleting.
- To only take a tag off some views and keep the tag, use `removeTagsFromViews` instead.

**Returns (`data`):** `null`.

```js
return await tools.deleteTag({
    "workspaceId": "<workspace_id>",
    "tagId": "<tag_id>"
})
```

**Example:**

```js
return await tools.deleteTag({
    "workspaceId": "466206000000060001",
    "tagId": "466206000000061201"
})
```

---

## Common Workflow: Ensure a tag exists

```js
const workspaceId = "466206000000060001";
const { data: { tags } } = await tools.getTags({ workspaceId });
let tag = tags.find(t => t.name === "Finance");
if (!tag) {
    const { data } = await tools.createTag({ workspaceId, name: "Finance", colorCode: "#00AA55" });
    tag = { id: data.tagId, name: "Finance" };
}
return tag;
```
