import { z } from "zod";
import { defineTool } from "../../tool-registry";
import { getAnalyticsClient, config } from "../../utils/apiUtil";
import { retryWithFallback } from "../../utils/common";
import { ok, failFromError } from "../../response";
import { NoData } from "../../dtos";

const orgIdArg = z
  .string()
  .optional()
  .describe("The ID of the organization. Defaults to config.ORGID if not provided");

defineTool({
  name: "addViewToFavorites",
  description: `
    Use Case:
    1) Marks a view (table, report, dashboard, ...) as a favorite of the current user, so it is easy to find.

    Important Notes:
    1) Only the current user's own favorites change; the view itself is not modified. It can be undone with removeViewFromFavorites.
    2) The documentation does not say what happens if the view is already a favorite. searchViews results include an isFavorite flag.
    3) Find the viewId with searchViews.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - viewId (str): The ID of the view.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - null on success.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace that contains the view"),
    viewId: z.string().describe("The ID of the view (from searchViews / getViewDetails)"),
    orgId: orgIdArg,
  },
  returns: NoData,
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
          await viewInst.addFavorite();
          return ok(null, `View '${viewId}' added to favorites.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while adding the view to favorites");
    }
  },
});

defineTool({
  name: "removeViewFromFavorites",
  description: `
    Use Case:
    1) Removes a view from the current user's favorites.

    Important Notes:
    1) Only the current user's favorites change; the view is not modified or deleted.
    2) The documentation does not say what happens if the view is not a favorite.
    3) Find the viewId with searchViews (its isFavorite flag shows current favorites).

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - viewId (str): The ID of the view.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - null on success.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace that contains the view"),
    viewId: z.string().describe("The ID of the view (from searchViews / getViewDetails)"),
    orgId: orgIdArg,
  },
  returns: NoData,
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
          await viewInst.removeFavorite();
          return ok(null, `View '${viewId}' removed from favorites.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while removing the view from favorites");
    }
  },
});

defineTool({
  name: "addWorkspaceToFavorites",
  description: `
    Use Case:
    1) Marks a workspace as a favorite of the current user.

    Important Notes:
    1) Only the current user's own favorites change; the workspace is not modified. It can be undone with removeWorkspaceFromFavorites.
    2) The documentation does not say what happens if the workspace is already a favorite.
    3) Find the workspaceId with getWorkspaceList.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - null on success.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace (from getWorkspaceList)"),
    orgId: orgIdArg,
  },
  returns: NoData,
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
          await workspaceInst.addFavorite();
          return ok(null, `Workspace '${workspaceId}' added to favorites.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while adding the workspace to favorites");
    }
  },
});

defineTool({
  name: "removeWorkspaceFromFavorites",
  description: `
    Use Case:
    1) Removes a workspace from the current user's favorites.

    Important Notes:
    1) Only the current user's favorites change; the workspace is not modified or deleted.
    2) The documentation does not say what happens if the workspace is not a favorite.
    3) Find the workspaceId with getWorkspaceList.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - null on success.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace (from getWorkspaceList)"),
    orgId: orgIdArg,
  },
  returns: NoData,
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
          await workspaceInst.removeFavorite();
          return ok(null, `Workspace '${workspaceId}' removed from favorites.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while removing the workspace from favorites");
    }
  },
});
