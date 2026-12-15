import { z } from "zod";
import { defineTool } from "../../tool-registry";
import { getAnalyticsClient, config } from "../../utils/apiUtil";
import { retryWithFallback } from "../../utils/common";
import { ok, fail, failFromError } from "../../response";
import { NoData, listResult } from "../../dtos";
import { TagDto, TaggedViewDto, pickDefined } from "./tag-schemas";

const orgIdArg = z
  .string()
  .optional()
  .describe("The ID of the organization. Defaults to config.ORGID if not provided");

/** The API accepts 1 to 1000 ids per call; ids are strings because real ids exceed the JS safe-integer range. */
const MAX_IDS_PER_CALL = 1000;
/** Safety cap on the number of API calls a single addTagsToViews / removeTagsFromViews run may issue. */
const MAX_CALLS = 50;

type Call =
  | { kind: "byTag"; tagId: string; viewIds: string[] | null; all: boolean }
  | { kind: "byView"; viewId: string; tagIds: string[] | null; all: boolean };

const unique = (ids: string[]) => Array.from(new Set(ids));

/** Plans the fewest API calls for tagIds x viewIds: one call per item of the smaller list. */
function planPairs(tagIds: string[], viewIds: string[]): Call[] {
  if (tagIds.length <= viewIds.length) {
    return tagIds.map((tagId) => ({ kind: "byTag" as const, tagId, viewIds, all: false }));
  }
  return viewIds.map((viewId) => ({ kind: "byView" as const, viewId, tagIds, all: false }));
}

const describeCall = (c: Call) =>
  c.kind === "byTag"
    ? c.all
      ? `tag ${c.tagId} -> all views`
      : `tag ${c.tagId} -> ${c.viewIds!.length} view(s)`
    : c.all
      ? `view ${c.viewId} -> all tags`
      : `view ${c.viewId} -> ${c.tagIds!.length} tag(s)`;

/** Runs the calls one after another. On failure, reports which calls already took effect (runs are not atomic). */
async function runCalls(
  calls: Call[],
  orgId: string,
  workspace: string,
  action: "add" | "remove"
): Promise<string[]> {
  const ac = getAnalyticsClient();
  const done: string[] = [];
  for (const c of calls) {
    try {
      if (c.kind === "byTag") {
        const ws = ac.getWorkspaceInstance(orgId, workspace);
        if (action === "add") await ws.addTagToViews(c.tagId, c.viewIds!);
        else await ws.removeTagFromViews(c.tagId, c.viewIds, c.all);
      } else {
        const view = ac.getViewInstance(orgId, workspace, c.viewId);
        if (action === "add") await view.addTags(c.tagIds!);
        else await view.removeTags(c.tagIds, c.all);
      }
      done.push(describeCall(c));
    } catch (err) {
      (err as any).completedCalls = done;
      (err as any).failedCall = describeCall(c);
      throw err;
    }
  }
  return done;
}

function partialFailure(err: unknown, context: string, total: number) {
  const completed: string[] = (err as any)?.completedCalls ?? [];
  const failed: string | undefined = (err as any)?.failedCall;
  const note =
    total > 1
      ? `Not atomic: ${completed.length} of ${total} call(s) completed before the failure${completed.length ? ` (${completed.join("; ")})` : ""}. Failed call: ${failed ?? "unknown"}. Re-check with getViewTags / getTaggedViews before retrying.`
      : undefined;
  return failFromError(err, context, note);
}

defineTool({
  name: "getTaggedViews",
  description: `
    Use Case:
    1) Lists the views (tables, reports, dashboards, ...) in a workspace that currently carry a given tag.
    2) Use this to answer "which views are tagged X?".

    Important Notes:
    1) Use getTags to find the tagId by name.
    2) Results can be paginated with limit and offset. Without limit, all tagged views are returned.
    3) To find the tags of one view instead, use getViewTags.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - tagId (str): The ID of the tag (from getTags).
    - limit (int | optional): Maximum number of views to return; positive. Default: no limit.
    - offset (int | optional): Number of views to skip; 0 or more. Default 0.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.views: array of { viewId, viewName, viewType }; data.count: number of views returned.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    tagId: z.string().describe("The ID of the tag (from getTags)"),
    limit: z.number().int().min(1).optional().describe("Optional. Maximum number of views to return (positive). Default: no limit"),
    offset: z.number().int().min(0).optional().describe("Optional. Number of views to skip, for pagination with limit. Default 0"),
    orgId: orgIdArg,
  },
  returns: listResult("views", TaggedViewDto),
  handler: async ({ workspaceId, tagId, limit, offset, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const raw = (await workspaceInst.getTaggedViews(tagId, pickDefined({ limit, offset }))) as any[] | null | undefined;
          // Same field names as searchViews / getViewDetails (the API returns id / name / type).
          const views = (raw ?? []).map(({ id, name, type, ...rest }) => ({ ...rest, viewId: String(id), viewName: name, viewType: type }));
          if (views.length === 0) {
            return ok({ views: [], count: 0 }, "No views found for this tag (with the given limit/offset).");
          }
          return ok({ views, count: views.length }, `Found ${views.length} view(s). Use data.views[].viewId as viewId in other tools.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the tagged views");
    }
  },
});

defineTool({
  name: "getViewTags",
  description: `
    Use Case:
    1) Lists the tags currently attached to one view (table, report, dashboard, ...).

    Important Notes:
    1) Use searchViews or getViewDetails to find the viewId.
    2) To list every tag defined in the workspace, use getTags; to list the views of a tag, use getTaggedViews.

    Arguments:
    - workspaceId (str): The ID of the workspace that contains the view.
    - viewId (str): The ID of the view.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.tags: array of { id, name, colorCode }; data.count: number of tags.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace that contains the view"),
    viewId: z.string().describe("The ID of the view (from searchViews / getViewDetails)"),
    orgId: orgIdArg,
  },
  returns: listResult("tags", TagDto),
  handler: async ({ workspaceId, viewId, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const viewInst = ac.getViewInstance(org_id, workspace, viewId);
          const tags = (await viewInst.getTags()) as any[] | null | undefined;
          if (!tags || tags.length === 0) {
            return ok({ tags: [], count: 0 }, "This view has no tags.");
          }
          return ok({ tags, count: tags.length }, `Found ${tags.length} tag(s) on this view.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the view's tags");
    }
  },
});

defineTool({
  name: "addTagsToViews",
  description: `
    Use Case:
    1) Attaches one or more existing tags to one or more views. Every given tag is attached to every given view.
    2) Covers all cases: one tag on many views, many tags on one view, or several tags on several views.

    Important Notes:
    1) Tags must already exist: use getTags to find ids or createTag to create them. Use searchViews to find view ids.
    2) Each list takes 1 to 1000 ids. Duplicates are ignored.
    3) Several tags AND several views are executed as multiple API calls (one per item of the smaller list), at most ${MAX_CALLS}; the run is not atomic. If it fails midway, the error lists what was already applied.
    4) The documentation does not say whether attaching an already attached tag is an error. Check with getViewTags if unsure.
    5) Returns no data; verify with getViewTags or getTaggedViews.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - tagIds (list[str]): IDs of the tags to attach (1-1000).
    - viewIds (list[str]): IDs of the views to tag (1-1000).
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - null on success.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace that contains the tags and views"),
    tagIds: z.array(z.string()).min(1).max(MAX_IDS_PER_CALL).describe("IDs of the existing tags to attach (1 to 1000), from getTags / createTag"),
    viewIds: z.array(z.string()).min(1).max(MAX_IDS_PER_CALL).describe("IDs of the views to tag (1 to 1000), from searchViews / getViewDetails"),
    orgId: orgIdArg,
  },
  returns: NoData,
  handler: async ({ workspaceId, tagIds, viewIds, orgId }) => {
    let total = 0;
    try {
      const tags = unique(tagIds);
      const views = unique(viewIds);
      const calls = planPairs(tags, views);
      total = calls.length;
      if (calls.length > MAX_CALLS) {
        return fail({
          message: `Too many combinations: ${tags.length} tags x ${views.length} views needs ${calls.length} API calls (limit ${MAX_CALLS}). Split the request so that one of the lists has at most ${MAX_CALLS} ids.`,
          path: "tagIds",
        });
      }
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          await runCalls(calls, org_id, workspace, "add");
          return ok(null, `Attached ${tags.length} tag(s) to ${views.length} view(s). Verify with getViewTags or getTaggedViews.`);
        },
        workspaceId
      );
    } catch (err) {
      return partialFailure(err, "An error occurred while adding tags to views", total);
    }
  },
});

defineTool({
  name: "removeTagsFromViews",
  description: `
    Use Case:
    1) Detaches tags from views. The tags themselves are NOT deleted (use deleteTag for that).
    2) Modes:
       - tagIds + viewIds: remove each given tag from each given view.
       - tagIds + removeAll=true (no viewIds): remove each given tag from EVERY view that has it.
       - viewIds + removeAll=true (no tagIds): remove EVERY tag from each given view.

    Important Notes:
    1) Without removeAll, both tagIds and viewIds are required. With removeAll=true provide exactly one of the two lists; providing both is rejected as ambiguous.
    2) removeAll can touch many views or tags at once and is not undoable: read first with getTaggedViews / getViewTags and confirm with the user.
    3) Each list takes 1 to 1000 ids. Duplicates are ignored.
    4) Several tags AND several views are executed as multiple API calls (at most ${MAX_CALLS}); the run is not atomic. If it fails midway, the error lists what was already applied.
    5) The documentation says nothing about removing a tag that is not attached. Check with getViewTags if unsure.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - tagIds (list[str] | optional): Tag IDs (1-1000).
    - viewIds (list[str] | optional): View IDs (1-1000).
    - removeAll (bool | optional): Default false. See modes above.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - null on success.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace that contains the tags and views"),
    tagIds: z.array(z.string()).min(1).max(MAX_IDS_PER_CALL).optional().describe("Optional. Tag IDs (1 to 1000). Required unless removeAll=true with viewIds"),
    viewIds: z.array(z.string()).min(1).max(MAX_IDS_PER_CALL).optional().describe("Optional. View IDs (1 to 1000). Required unless removeAll=true with tagIds"),
    removeAll: z.boolean().optional().describe("Optional. Default false. true with only tagIds: remove each tag from every view; true with only viewIds: remove every tag from each view. Do not combine with both lists"),
    orgId: orgIdArg,
  },
  returns: NoData,
  handler: async ({ workspaceId, tagIds, viewIds, removeAll, orgId }) => {
    let total = 0;
    try {
      const tags = tagIds ? unique(tagIds) : undefined;
      const views = viewIds ? unique(viewIds) : undefined;
      let calls: Call[];
      let summary: string;
      if (removeAll) {
        if (tags && views) {
          return fail({ message: "With removeAll=true provide only tagIds (remove each tag from every view) or only viewIds (remove every tag from each view), not both.", path: "removeAll" });
        }
        if (!tags && !views) {
          return fail({ message: "removeAll=true needs either tagIds or viewIds.", path: "tagIds" });
        }
        calls = tags
          ? tags.map((tagId) => ({ kind: "byTag" as const, tagId, viewIds: null, all: true }))
          : views!.map((viewId) => ({ kind: "byView" as const, viewId, tagIds: null, all: true }));
        summary = tags ? `Removed ${tags.length} tag(s) from every view that had them.` : `Removed all tags from ${views!.length} view(s).`;
      } else {
        if (!tags) return fail({ message: "tagIds is required unless removeAll=true with viewIds.", path: "tagIds" });
        if (!views) return fail({ message: "viewIds is required unless removeAll=true with tagIds.", path: "viewIds" });
        calls = planPairs(tags, views);
        summary = `Removed ${tags.length} tag(s) from ${views.length} view(s).`;
      }
      total = calls.length;
      if (calls.length > MAX_CALLS) {
        return fail({
          message: `Too many combinations: this needs ${calls.length} API calls (limit ${MAX_CALLS}). Split the request into smaller batches.`,
          path: tags && !views ? "tagIds" : "viewIds",
        });
      }
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          await runCalls(calls, org_id, workspace, "remove");
          return ok(null, `${summary} The tags themselves still exist. Verify with getViewTags or getTaggedViews.`);
        },
        workspaceId
      );
    } catch (err) {
      return partialFailure(err, "An error occurred while removing tags from views", total);
    }
  },
});
