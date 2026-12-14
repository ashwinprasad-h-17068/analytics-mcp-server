import { z } from "zod";
import { defineTool } from "../../tool-registry";
import { getAnalyticsClient, config } from "../../utils/apiUtil";
import { retryWithFallback } from "../../utils/common";
import { ok, failFromError } from "../../response";
import { NoData, listResult } from "../../dtos";

const orgIdArg = z
  .string()
  .optional()
  .describe("The ID of the organization. Defaults to config.ORGID if not provided");

const TrashViewDto = z
  .looseObject({
    viewId: z.string().describe("ID of the trashed view; pass it to restoreTrashView"),
    viewName: z.string().nullish(),
    viewType: z.string().nullish().describe('Type name as returned by the API, e.g. "Table"'),
    deletedTime: z
      .string()
      .nullish()
      .describe("When the view was deleted, as sent by the API (looks like epoch milliseconds in the documentation's sample; the unit is not stated)"),
    deletedBy: z.string().nullish().describe("Email address of the user who deleted the view"),
  })
  .meta({ id: "TrashView", description: "A view that is in the workspace trash" });

defineTool({
  name: "getTrashViews",
  description: `
    Use Case:
    1) Lists the views (tables, ...) that were deleted from a workspace and are in its trash.
    2) Use this to find the viewId of a deleted view before restoring it with restoreTrashView, or to check what was deleted and by whom.

    Important Notes:
    1) Read-only: nothing is changed.
    2) The documentation does not say how long views stay in the trash, who can see them, whether reports or dashboards also appear (its sample shows tables only), or whether the list is paged or sorted.
    3) deletedTime is returned exactly as the API sends it (a string; the unit is not documented).
    4) deletedBy is an email address: show the user only what they need.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.views: array of { viewId, viewName, viewType, deletedTime, deletedBy }; data.count.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace (from getWorkspaceList)"),
    orgId: orgIdArg,
  },
  returns: listResult("views", TrashViewDto),
  handler: async ({ workspaceId, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const views = (await workspaceInst.getTrashViews()) as any[] | null | undefined;
          if (!views || views.length === 0) {
            return ok({ views: [], count: 0 }, "The trash of this workspace is empty.");
          }
          return ok(
            { views, count: views.length },
            `Found ${views.length} view(s) in the trash. Use data.views[].viewId with restoreTrashView to restore one.`
          );
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the trash views");
    }
  },
});

defineTool({
  name: "restoreTrashView",
  description: `
    Use Case:
    1) Restores a deleted view (for example a table removed with deleteView) from the workspace trash, so it exists in the workspace again.
    2) Optionally restores it together with its dependent views (withDependents).

    Important Notes:
    1) This changes the workspace: a view reappears. Confirm with the user which view to restore.
    2) One view per call. Take the viewId from getTrashViews (data.views[].viewId).
    3) withDependents (default false) restores "the view along with its dependent views". The documentation does not define which views count as dependents.
    4) The documentation is silent on: what happens if a view with the same name already exists, where the view is restored (folder, sharing, permissions), partial failure when dependents are restored, restoring a view that is not in the trash, and whether the restore is complete when the call returns. Verify afterwards with getViewDetails or searchViews.
    5) The documentation does not state how the withDependents option is transmitted, and its sample calls use no options, so withDependents: true has not been confirmed against the live API.
    6) The page lists error codes 7103, 7104, 7941, 7301 and 8083 without descriptions.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - viewId (str): The ID of the trashed view (from getTrashViews).
    - withDependents (bool | optional): Also restore the dependent views. Defaults to false.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - null on success.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace that contained the view"),
    viewId: z.string().describe("The ID of the trashed view (data.views[].viewId from getTrashViews)"),
    withDependents: z
      .boolean()
      .optional()
      .describe("Also restore the view's dependent views. Defaults to false (only the view itself)"),
    orgId: orgIdArg,
  },
  returns: NoData,
  handler: async ({ workspaceId, viewId, withDependents, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const cfg: Record<string, unknown> = {};
          if (withDependents) cfg.withDependents = true;
          await workspaceInst.restoreTrashView(viewId, cfg);
          return ok(
            null,
            `View '${viewId}' restored from the trash${withDependents ? " with its dependent views" : ""}. Verify it with getViewDetails or searchViews.`
          );
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while restoring the view from the trash");
    }
  },
});
