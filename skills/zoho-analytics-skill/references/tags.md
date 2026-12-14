# Tags

Tags are coloured labels defined per workspace and attached to views (tables, query tables, reports, dashboards) to group and find them. A view can have many tags and a tag can be on many views. Use these tools to create and maintain tags, tag or untag views in bulk, and look up which views carry a tag (or which tags a view has).

## Sub-areas

### 1. Manage tags
Create, rename/recolour, delete and list the tags of a workspace. Tools: `createTag`, `updateTag`, `deleteTag`, `getTags`.

→ Load [tags_manage.md](./tags_manage.md) for tool usage.

### 2. Tag and untag views
Attach tags to views, detach them, and look up views by tag or tags by view. Tools: `addTagsToViews`, `removeTagsFromViews`, `getTaggedViews`, `getViewTags`.

→ Load [tags_assign.md](./tags_assign.md) for tool usage.

## When to load what

| If you need to: | Load: |
|---|---|
| Create, rename, recolour, delete or list tags | [tags_manage.md](./tags_manage.md) |
| Put tags on views, take tags off views, list the views of a tag, list the tags of a view | [tags_assign.md](./tags_assign.md) |

## Typical workflows

**Tag a set of views:** `getTags` (does the tag exist?) → `createTag` if not → `searchViews` (find view ids) → `addTagsToViews`.

**Find everything with a tag:** `getTags` (tag id by name) → `getTaggedViews`.

**Clean up:** `removeTagsFromViews` to detach a tag but keep it; `deleteTag` to remove it for good (this also detaches it everywhere).

## Things to know
- Tag ids come from `getTags` / `createTag` (`data.tagId`); view ids come from `searchViews` or `getViewDetails`. Always pass ids as strings.
- The API treats every tag the same: there is no way to tell system tags from user-created ones.
- `orgId` is optional on every tool and defaults to the configured organization.
- Operations that add or remove tags on many views change the workspace immediately; confirm bulk or destructive changes with the user first.
