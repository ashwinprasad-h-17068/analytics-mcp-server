import { z } from "zod";
import { defineTool } from "../../tool-registry";
import { getAnalyticsClient, config } from "../../utils/apiUtil";
import { retryWithFallback } from "../../utils/common";
import { ok, fail, failFromError } from "../../response";
import { NoData, idResult, listResult } from "../../dtos";

const orgIdArg = z
  .string()
  .optional()
  .describe("The ID of the organization. Defaults to config.ORGID if not provided");

const AccessTypeSchema = z
  .union([z.literal(0), z.literal(1), z.literal(2)])
  .describe(
    "How the slideshow is accessed: 0 = access with login (default), 1 = access WITHOUT login (anyone with the link can see the views), 2 = labelled \"Sort\" on the documentation page (meaning not explained)"
  );

const SlideshowSummaryDto = z
  .looseObject({
    slideId: z.string(),
    slideName: z.string(),
    accessType: z.number().nullish().describe("0 = with login, 1 = without login, 2 = see documentation (label \"Sort\")"),
  })
  .meta({ id: "SlideshowSummary", description: "A slideshow of a workspace (list entry)" });

const SlideshowDetailsDto = z
  .looseObject({
    slideId: z.string(),
    slideKey: z.string().nullish().describe("Key that is part of the public slideshow URL. Treat as an access credential"),
    slideName: z.string(),
    accessType: z.number().nullish(),
    viewIds: z.array(z.string()).nullish().describe("IDs of the views in the slideshow"),
  })
  .meta({ id: "SlideshowDetails", description: "Details of a slideshow" });

const validateSystemTags = z
  .boolean()
  .optional()
  .describe("Optional. Default true. Only relevant when System Tags are enabled for the organization: when true, the request is rejected (and no views are shared) if any of the views carries an Outdated tag, directly or inherited from a parent data source or table. Set false to skip this check");

defineTool({
  name: "createSlideshow",
  description: `
    Use Case:
    1) Creates a slideshow that presents a list of views (reports, dashboards, ...) one after another.
    2) Use getSlideshowUrl afterwards to get the link that shows it (with title, autoplay and other options).

    Important Notes:
    1) accessType 1 ("Access without login") makes the slideshow, and so the selected views, viewable by ANYONE who has the link. Confirm with the user before using it. The default 0 requires a login.
    2) Find view IDs with searchViews. The documentation states no limit on the number of views or on the name length.
    3) When System Tags are enabled, validateSystemTags (default true) rejects the request if any view has an Outdated tag.
    4) The API also returns a slideUrl with the new slide ID; this tool returns only slideId. Use getSlideshowUrl for the link. The link contains a key that grants access: share it only with the user.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - slideName (str): Name of the slideshow.
    - viewIds (list[str]): IDs of the views to include.
    - accessType (int | optional): 0 (with login, default), 1 (without login), 2 (see above).
    - validateSystemTags (bool | optional): Default true.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.slideId: ID of the new slideshow.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    slideName: z.string().min(1).describe("Name of the slideshow"),
    viewIds: z.array(z.string()).min(1).describe("IDs of the views to include in the slideshow (from searchViews)"),
    accessType: AccessTypeSchema.optional().describe("Optional. 0 = with login (default), 1 = without login (anyone with the link; confirm with the user), 2 = labelled 'Sort' in the documentation"),
    validateSystemTags,
    orgId: orgIdArg,
  },
  returns: idResult("slideId", "ID of the created slideshow"),
  handler: async ({ workspaceId, slideName, viewIds, accessType, validateSystemTags, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const extra: Record<string, unknown> = {};
          if (accessType !== undefined) extra.accessType = accessType;
          if (validateSystemTags !== undefined) extra.validateSystemTags = validateSystemTags;
          const slideId = await workspaceInst.createSlideshow(slideName, viewIds, extra);
          return ok({ slideId: String(slideId) }, `Slideshow '${slideName}' created. Use data.slideId with getSlideshowUrl to get its link.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while creating the slideshow");
    }
  },
});

defineTool({
  name: "updateSlideshow",
  description: `
    Use Case:
    1) Renames a slideshow, changes its views or its access type, or replaces its link key.

    Important Notes:
    1) At least one of slideName, viewIds, regenerateSlideKey, accessType must be given (checked before the call).
    2) The documentation does not say whether viewIds replaces the current list or adds to it: read the current views with getSlideshowDetails and send the COMPLETE list you want.
    3) Setting accessType 1 makes the slideshow viewable without login by anyone with the link; confirm with the user. The documentation does not say whether an omitted accessType keeps the current value; only send it when you want to change it.
    4) regenerateSlideKey true creates a new key and DISABLES the previously generated link (existing embeds and shared links stop working). Get the new link with getSlideshowUrl.
    5) validateSystemTags behaves as in createSlideshow.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - slideId (str): The ID of the slideshow (from getSlideshows).
    - slideName (str | optional): New name.
    - viewIds (list[str] | optional): Complete list of view IDs.
    - regenerateSlideKey (bool | optional): Default false.
    - accessType (int | optional): 0, 1 or 2.
    - validateSystemTags (bool | optional): Default true.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - null on success.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    slideId: z.string().describe("The ID of the slideshow to update (from getSlideshows)"),
    slideName: z.string().min(1).optional().describe("Optional. New name of the slideshow"),
    viewIds: z.array(z.string()).min(1).optional().describe("Optional. Complete list of view IDs of the slideshow (the documentation does not say whether this replaces or extends the current list)"),
    regenerateSlideKey: z.boolean().optional().describe("Optional. Default false. true generates a new key and disables the previously generated link"),
    accessType: AccessTypeSchema.optional().describe("Optional. 0 = with login (default), 1 = without login (anyone with the link; confirm with the user), 2 = labelled 'Sort' in the documentation"),
    validateSystemTags,
    orgId: orgIdArg,
  },
  returns: NoData,
  handler: async ({ workspaceId, slideId, slideName, viewIds, regenerateSlideKey, accessType, validateSystemTags, orgId }) => {
    try {
      if (slideName === undefined && viewIds === undefined && regenerateSlideKey === undefined && accessType === undefined) {
        return fail({ message: "Provide at least one of slideName, viewIds, regenerateSlideKey or accessType to update.", path: "slideName" });
      }
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const update: Record<string, unknown> = {};
          if (slideName !== undefined) update.slideName = slideName;
          if (viewIds !== undefined) update.viewIds = viewIds;
          if (regenerateSlideKey !== undefined) update.regenerateSlideKey = regenerateSlideKey;
          if (accessType !== undefined) update.accessType = accessType;
          if (validateSystemTags !== undefined) update.validateSystemTags = validateSystemTags;
          await workspaceInst.updateSlideshow(slideId, update);
          return ok(null, regenerateSlideKey ? "Slideshow updated and its link key regenerated; the old link no longer works. Use getSlideshowUrl for the new link." : `Slideshow '${slideId}' updated.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while updating the slideshow");
    }
  },
});

defineTool({
  name: "deleteSlideshow",
  description: `
    Use Case:
    1) Deletes a slideshow from a workspace.

    Important Notes:
    1) The documentation does not say whether the deletion can be undone. Its link stops working. The views themselves are not mentioned as affected. Confirm with the user first.
    2) Use getSlideshows to find the slideId.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - slideId (str): The ID of the slideshow to delete.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - null on success.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    slideId: z.string().describe("The ID of the slideshow to delete (from getSlideshows)"),
    orgId: orgIdArg,
  },
  returns: NoData,
  handler: async ({ workspaceId, slideId, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          await workspaceInst.deleteSlideshow(slideId);
          return ok(null, `Slideshow '${slideId}' deleted.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while deleting the slideshow");
    }
  },
});

defineTool({
  name: "getSlideshows",
  description: `
    Use Case:
    1) Lists the slideshows of a workspace (id, name, access type).
    2) Use this to find a slideId for getSlideshowDetails, getSlideshowUrl, updateSlideshow or deleteSlideshow.

    Important Notes:
    1) accessType: 0 = with login, 1 = without login (publicly viewable with the link), 2 = labelled "Sort" in the documentation.
    2) For the views of a slideshow use getSlideshowDetails.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.slideshows: array of { slideId, slideName, accessType }; data.count.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    orgId: orgIdArg,
  },
  returns: listResult("slideshows", SlideshowSummaryDto),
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
          const slideshows = (await workspaceInst.getSlideshows()) as any[] | null | undefined;
          if (!slideshows || slideshows.length === 0) {
            return ok({ slideshows: [], count: 0 }, "No slideshows found in this workspace. Use createSlideshow to create one.");
          }
          return ok({ slideshows, count: slideshows.length }, `Found ${slideshows.length} slideshow(s). Use data.slideshows[].slideId with the other slideshow tools.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the slideshows");
    }
  },
});

defineTool({
  name: "getSlideshowDetails",
  description: `
    Use Case:
    1) Reads one slideshow: name, access type, the IDs of its views and its key.
    2) Use this before updateSlideshow to get the current view list.

    Important Notes:
    1) data.slideKey is part of the slideshow's link and grants access when accessType is 1. Treat it as a credential: do not repeat it in replies unless the user asks.
    2) View names are not returned; use getViewDetails or searchViews for them.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - slideId (str): The ID of the slideshow.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data: { slideId, slideKey, slideName, accessType, viewIds }.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    slideId: z.string().describe("The ID of the slideshow (from getSlideshows)"),
    orgId: orgIdArg,
  },
  returns: SlideshowDetailsDto,
  handler: async ({ workspaceId, slideId, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const info = await workspaceInst.getSlideshowDetails(slideId);
          return ok(info, "Slideshow details fetched.");
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the slideshow details");
    }
  },
});

defineTool({
  name: "getSlideshowUrl",
  description: `
    Use Case:
    1) Returns the URL that shows a slideshow, with display options for embedding or presenting.

    Important Notes:
    1) The URL contains the slideshow's key. If the slideshow's accessType is 1 (without login), anyone with the URL can see its views; share it only with the user. The documentation does not mention an expiry.
    2) All options are optional: includeTitle (default true) shows the view names, includeDesc (default true) the view descriptions, includeSocialWidgets (default false), autoplay (default false) moves to the next view automatically, slideInterval is the seconds between views (10 to 300; no default stated), withCustomDomain (default false) returns the URL on the organization's custom domain.
    3) Use getSlideshows to find the slideId. The call does not change the slideshow.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - slideId (str): The ID of the slideshow.
    - includeTitle, includeDesc, includeSocialWidgets, autoplay, withCustomDomain (bool | optional).
    - slideInterval (int | optional): 10 to 300 seconds.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.slideUrl: the slideshow URL.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    slideId: z.string().describe("The ID of the slideshow (from getSlideshows)"),
    includeTitle: z.boolean().optional().describe("Optional. Default true. Show the view name in embedded mode"),
    includeDesc: z.boolean().optional().describe("Optional. Default true. Show the view description in embedded mode"),
    includeSocialWidgets: z.boolean().optional().describe("Optional. Default false. Include social widgets"),
    autoplay: z.boolean().optional().describe("Optional. Default false. Move to the next view automatically"),
    withCustomDomain: z.boolean().optional().describe("Optional. Default false. Return the URL with the organization's custom domain"),
    slideInterval: z.number().int().min(10).max(300).optional().describe("Optional. Seconds between views, 10 to 300 (no default stated)"),
    orgId: orgIdArg,
  },
  returns: z.object({ slideUrl: z.string().describe("URL of the slideshow. Contains an access key: treat as sensitive") }),
  handler: async ({ workspaceId, slideId, includeTitle, includeDesc, includeSocialWidgets, autoplay, withCustomDomain, slideInterval, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const options: Record<string, unknown> = {};
          const given = { includeTitle, includeDesc, includeSocialWidgets, autoplay, withCustomDomain, slideInterval };
          for (const [k, v] of Object.entries(given)) if (v !== undefined) options[k] = v;
          const slideUrl = await workspaceInst.getSlideshowUrl(slideId, options);
          return ok({ slideUrl: String(slideUrl) }, "Slideshow URL generated. It contains an access key: share it only with the user.");
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the slideshow URL");
    }
  },
});
