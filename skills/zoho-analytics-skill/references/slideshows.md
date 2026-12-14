# Slideshows

A slideshow presents a list of views (reports, dashboards, ...) one after another, and has a URL for presenting or embedding it. `orgId` is optional on every tool (defaults to the configured organization).

**Access type** (`accessType`): `0` = access with login (default), `1` = access **without login** (anyone with the link can see the views), `2` = labelled "Sort" on the Zoho documentation page, with no further explanation.

**Sensitive values:** the slideshow `slideKey` and the URL from `getSlideshowUrl` contain an access key. Share them only with the user; do not paste them elsewhere.

Typical order: `searchViews` (view ids) → `createSlideshow` → `getSlideshowUrl`.

---

## 1. Create a Slideshow

**Arguments:**
- `workspaceId` (required)
- `slideName` (required)
- `viewIds` (required, list): views to include (from `searchViews`).
- `accessType` (optional): `0`, `1` or `2`. **Confirm with the user before using `1`**: it publishes the views to anyone with the link.
- `validateSystemTags` (optional, boolean): default `true`. Only matters when System Tags are enabled for the organization: the request is rejected, and no views are shared, if any view has an *Outdated* tag (directly or inherited from a parent data source or table). `false` skips the check.

**Returns (`data`):** `{ slideId: string }`. Use `getSlideshowUrl` for the link.

```js
return await tools.createSlideshow({
    "workspaceId": "<workspace_id>",
    "slideName": "<slideshow_name>",
    "viewIds": ["<view_id_1>", "<view_id_2>"]
})
```

**Example:**

```js
return await tools.createSlideshow({
    "workspaceId": "1767024000003013001",
    "slideName": "Weekly KPIs",
    "viewIds": ["1767024000003013087", "1767024000003015001"],
    "accessType": 0
})
```

---

## 2. List Slideshows

**Arguments:** `workspaceId` (required).

**Returns (`data`):** `{ slideshows: [{ slideId, slideName, accessType }], count }`.

```js
return await tools.getSlideshows({
    "workspaceId": "<workspace_id>"
})
```

---

## 3. Get Slideshow Details

**Arguments:** `workspaceId`, `slideId` (both required).

**Returns (`data`):** `{ slideId, slideKey, slideName, accessType, viewIds }`. View names are not included; use `getViewDetails` / `searchViews`.

```js
return await tools.getSlideshowDetails({
    "workspaceId": "<workspace_id>",
    "slideId": "<slide_id>"
})
```

---

## 4. Get the Slideshow URL

Returns the URL that shows the slideshow. Does not change anything.

**Arguments:** `workspaceId`, `slideId` (required) and optional display settings:

| Argument | Default | Meaning |
|---|---|---|
| `includeTitle` | `true` | Show the view name |
| `includeDesc` | `true` | Show the view description |
| `includeSocialWidgets` | `false` | Include social widgets |
| `autoplay` | `false` | Move to the next view automatically |
| `slideInterval` | not stated | Seconds between views, 10 to 300 |
| `withCustomDomain` | `false` | Return the URL on the organization's custom domain |

**Returns (`data`):** `{ slideUrl: string }`. The docs mention no expiry.

```js
return await tools.getSlideshowUrl({
    "workspaceId": "<workspace_id>",
    "slideId": "<slide_id>",
    "autoplay": true,
    "slideInterval": 25
})
```

---

## 5. Update a Slideshow

**Arguments:** `workspaceId`, `slideId` (required) and at least one of:
- `slideName`: new name.
- `viewIds`: the views. The docs do not say whether this replaces or extends the current list, so send the **complete** list (read it with `getSlideshowDetails`).
- `regenerateSlideKey` (boolean, default `false`): `true` creates a new key and **disables the previously generated link**: existing embeds and shared links stop working. Fetch the new link with `getSlideshowUrl`.
- `accessType`: `0`, `1` or `2`. Only send it to change access; confirm with the user for `1`.
- `validateSystemTags`: as in create.

**Returns (`data`):** `null`.

```js
return await tools.updateSlideshow({
    "workspaceId": "<workspace_id>",
    "slideId": "<slide_id>",
    "slideName": "<new_name>",
    "viewIds": ["<view_id_1>", "<view_id_2>"]
})
```

**Example** — add a view and keep the others:

```js
const workspaceId = "1767024000003013001", slideId = "1767024000003149001";
const { data: s } = await tools.getSlideshowDetails({ workspaceId, slideId });
return await tools.updateSlideshow({ workspaceId, slideId, viewIds: [...s.viewIds, "1767024000003011002"] });
```

---

## 6. Delete a Slideshow

Deletes a slideshow; its link stops working. The docs do not say whether it can be undone. Confirm with the user first.

**Arguments:** `workspaceId`, `slideId` (both required).

**Returns (`data`):** `null`.

```js
return await tools.deleteSlideshow({
    "workspaceId": "<workspace_id>",
    "slideId": "<slide_id>"
})
```
