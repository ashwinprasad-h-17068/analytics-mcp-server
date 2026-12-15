# Tags — Tag and Untag Views

Attach tags to views, detach them, and look up views by tag or tags by view. Tag ids come from `getTags` / `createTag`; view ids from `searchViews` or `getViewDetails`. All ids are strings. `orgId` is optional on every tool (defaults to the configured organization).

---

## 1. Add Tags to Views

Attaches every given tag to every given view. One tool covers one tag on many views, many tags on one view, and many on many.

**Arguments:**
- `workspaceId` (required): The workspace that contains the tags and views.
- `tagIds` (required, list): 1 to 1000 ids of existing tags.
- `viewIds` (required, list): 1 to 1000 ids of the views to tag.

**Important Notes:**
- Tags must already exist (`createTag` first if needed).
- Many tags **and** many views run as several API calls (one per item of the smaller list, at most 50). The run is **not atomic**: if it fails midway, the error message lists what was already applied. Split the request if one list has more than 50 ids and the other has more than 50 too.
- Duplicate ids are ignored. The documentation does not say whether re-adding an attached tag is an error.

**Returns (`data`):** `null`. Verify with `getViewTags` or `getTaggedViews`.

```js
return await tools.addTagsToViews({
    "workspaceId": "<workspace_id>",
    "tagIds": ["<tag_id_1>", "<tag_id_2>"],
    "viewIds": ["<view_id_1>", "<view_id_2>"]
})
```

**Example** — tag three reports with one tag:

```js
return await tools.addTagsToViews({
    "workspaceId": "466206000000060001",
    "tagIds": ["466206000000061201"],
    "viewIds": ["466206000000061002", "466206000000061003", "466206000000061005"]
})
```

---

## 2. Remove Tags from Views

Detaches tags from views. The tags are **not** deleted (use `deleteTag` for that).

**Arguments:**
- `workspaceId` (required): The workspace that contains the tags and views.
- `tagIds` (optional, list): 1 to 1000 tag ids.
- `viewIds` (optional, list): 1 to 1000 view ids.
- `removeAll` (optional, boolean): Default `false`. See the modes below.

| What you pass | Effect |
|---|---|
| `tagIds` + `viewIds` | Each given tag is removed from each given view |
| `tagIds` + `removeAll: true` | Each given tag is removed from **every** view that has it |
| `viewIds` + `removeAll: true` | **Every** tag is removed from each given view |
| `removeAll: true` with both lists, or with neither | Rejected before any API call |
| No `removeAll` and only one list | Rejected: both lists are required |

**Important Notes:**
- `removeAll` can change many views at once and cannot be undone. Read first (`getTaggedViews` / `getViewTags`) and confirm with the user.
- Same multi-call behaviour as adding: at most 50 calls, not atomic, partial progress is reported in the error.
- The documentation says nothing about removing a tag that is not attached.

**Returns (`data`):** `null`.

```js
return await tools.removeTagsFromViews({
    "workspaceId": "<workspace_id>",
    "tagIds": ["<tag_id>"],
    "viewIds": ["<view_id_1>", "<view_id_2>"]
})
```

**Example** — remove one tag from every view:

```js
return await tools.removeTagsFromViews({
    "workspaceId": "466206000000060001",
    "tagIds": ["466206000000061201"],
    "removeAll": true
})
```

**Example** — strip all tags from one view:

```js
return await tools.removeTagsFromViews({
    "workspaceId": "466206000000060001",
    "viewIds": ["466206000000061002"],
    "removeAll": true
})
```

---

## 3. List Views of a Tag

Returns the views that currently carry a tag.

**Arguments:**
- `workspaceId` (required): The workspace.
- `tagId` (required): The tag (from `getTags`).
- `limit` (optional, integer): Maximum views to return (positive). Default: all.
- `offset` (optional, integer): Views to skip, for paging. Default `0`.

**Returns (`data`):** `{ views: { viewId, viewName, viewType }[], count: number }`. `viewType` is e.g. `AnalysisView`, `Pivot`, `Dashboard`.

```js
return await tools.getTaggedViews({
    "workspaceId": "<workspace_id>",
    "tagId": "<tag_id>",
    "limit": 50,
    "offset": 0
})
```

**Example:**

```js
return await tools.getTaggedViews({
    "workspaceId": "466206000000060001",
    "tagId": "466206000000061201"
})
```

---

## 4. List Tags of a View

Returns the tags attached to one view.

**Arguments:**
- `workspaceId` (required): The workspace that contains the view.
- `viewId` (required): The view (from `searchViews` / `getViewDetails`).

**Returns (`data`):** `{ tags: { id, name, colorCode }[], count: number }`.

```js
return await tools.getViewTags({
    "workspaceId": "<workspace_id>",
    "viewId": "<view_id>"
})
```

**Example:**

```js
return await tools.getViewTags({
    "workspaceId": "466206000000060001",
    "viewId": "466206000000061002"
})
```

---

## Common Workflow: Tag all views whose name matches a word

```js
const workspaceId = "466206000000060001";
const { data: { tags } } = await tools.getTags({ workspaceId });
const tag = tags.find(t => t.name === "Finance");
const { data: { views } } = await tools.searchViews({ workspaceId, viewContainsStr: "revenue" });
await tools.addTagsToViews({ workspaceId, tagIds: [tag.id], viewIds: views.map(v => v.viewId) });
return await tools.getTaggedViews({ workspaceId, tagId: tag.id });
```
