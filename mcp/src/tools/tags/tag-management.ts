import { z } from "zod";
import { defineTool } from "../../tool-registry";
import { getAnalyticsClient, config } from "../../utils/apiUtil";
import { retryWithFallback } from "../../utils/common";
import { ok, fail, failFromError } from "../../response";
import { NoData, idResult, listResult } from "../../dtos";
import { TagDto, pickDefined } from "./tag-schemas";

/** 6-digit hex colour; the leading "#" is optional on input and always added before the API call (the API requires it). */
const ColorCodeSchema = z
  .string()
  .regex(/^#?[0-9A-Fa-f]{6}$/, 'colorCode must be a 6-digit hex colour such as "#FF0000" (named colours like "red" are not accepted)')
  .transform((c) => (c.startsWith("#") ? c : "#" + c));

const orgIdArg = z
  .string()
  .optional()
  .describe("The ID of the organization. Defaults to config.ORGID if not provided");

defineTool({
  name: "createTag",
  description: `
    Use Case:
    1) Creates a new tag (a coloured label) in a workspace.
    2) Use this before addTagsToViews when the tag you need does not exist yet (check with getTags first).

    Important Notes:
    1) The tag name must be unique within the workspace; the comparison is case-sensitive. Length: 1 to 100 characters.
    2) colorCode is a 6-digit hex color such as "#FF0000". The leading '#' is optional (it is added for you); named colors such as "red" and 3-digit hex are rejected before the call.
    3) Creating a tag does not attach it to any view. Use addTagsToViews with data.tagId to attach it.

    Arguments:
    - workspaceId (str): The ID of the workspace in which the tag is created.
    - name (str): Display name of the tag (1-100 characters, unique in the workspace).
    - colorCode (str): 6-digit hex color, e.g. "#FF0000".
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.tagId: ID of the newly created tag.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace in which the tag is created"),
    name: z.string().min(1).max(100).describe("Display name of the tag. 1 to 100 characters, unique in the workspace (case-sensitive)"),
    colorCode: ColorCodeSchema.describe('Color of the tag as a 6-digit hex code, e.g. "#FF0000" (the "#" is optional)'),
    orgId: orgIdArg,
  },
  returns: idResult("tagId", "ID of the newly created tag"),
  handler: async ({ workspaceId, name, colorCode, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const tagId = await workspaceInst.createTag(name, colorCode);
          return ok({ tagId: String(tagId) }, `Tag '${name}' created. Use data.tagId with addTagsToViews to attach it to views.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while creating the tag");
    }
  },
});

defineTool({
  name: "updateTag",
  description: `
    Use Case:
    1) Renames a tag and/or changes its color.

    Important Notes:
    1) At least one of name and colorCode must be provided. The documentation does not say what happens to an omitted field; it is expected to stay unchanged.
    2) A new name must be unique in the workspace (case-sensitive) and 1 to 100 characters long.
    3) Use getTags to find the tagId. The tag keeps its ID and its view associations.

    Arguments:
    - workspaceId (str): The ID of the workspace that contains the tag.
    - tagId (str): The ID of the tag (from getTags or createTag).
    - name (str | optional): New name.
    - colorCode (str | optional): New 6-digit hex color, e.g. "#CC0000".
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - null on success.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace that contains the tag"),
    tagId: z.string().describe("The ID of the tag to update (from getTags)"),
    name: z.string().min(1).max(100).optional().describe("Optional. New name, 1 to 100 characters, unique in the workspace. At least one of name / colorCode is required"),
    colorCode: ColorCodeSchema.optional().describe('Optional. New 6-digit hex color, e.g. "#CC0000" (the "#" is optional). At least one of name / colorCode is required'),
    orgId: orgIdArg,
  },
  returns: NoData,
  handler: async ({ workspaceId, tagId, name, colorCode, orgId }) => {
    try {
      if (name === undefined && colorCode === undefined) {
        return fail({ message: "Provide at least one of name or colorCode to update.", path: "name" });
      }
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          await workspaceInst.updateTag(tagId, pickDefined({ name, colorCode }));
          return ok(null, `Tag '${tagId}' updated successfully.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while updating the tag");
    }
  },
});

defineTool({
  name: "deleteTag",
  description: `
    Use Case:
    1) Permanently deletes a tag from a workspace.

    Important Notes:
    1) IRREVERSIBLE. The tag is deleted and all its associations with views are removed automatically. The views themselves are not mentioned as affected in the documentation.
    2) To only detach a tag from some views and keep the tag, use removeTagsFromViews instead.
    3) Use getTags to find the tagId. Confirm with the user before deleting.

    Arguments:
    - workspaceId (str): The ID of the workspace that contains the tag.
    - tagId (str): The ID of the tag to delete.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - null on success.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace that contains the tag"),
    tagId: z.string().describe("The ID of the tag to delete (from getTags). Deletion is permanent"),
    orgId: orgIdArg,
  },
  returns: NoData,
  handler: async ({ workspaceId, tagId, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          await workspaceInst.deleteTag(tagId);
          return ok(null, `Tag '${tagId}' deleted permanently, along with its view associations.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while deleting the tag");
    }
  },
});

defineTool({
  name: "getTags",
  description: `
    Use Case:
    1) Lists all tags that exist in a workspace, with their IDs, names and colors.
    2) Use this to find a tagId for updateTag, deleteTag, getTaggedViews or addTagsToViews, or to check whether a tag name is already taken.

    Important Notes:
    1) The API does not distinguish system-defined tags from user-created tags; every tag is returned the same way.
    2) To see which tags a particular view has, use getViewTags.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.tags: array of { id, name, colorCode }; data.count: number of tags.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace to list tags from"),
    orgId: orgIdArg,
  },
  returns: listResult("tags", TagDto),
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
          const tags = (await workspaceInst.getTags()) as any[] | null | undefined;
          if (!tags || tags.length === 0) {
            return ok({ tags: [], count: 0 }, "No tags found in this workspace. Use createTag to create one.");
          }
          return ok({ tags, count: tags.length }, `Found ${tags.length} tag(s). Use data.tags[].id with getTaggedViews, updateTag, deleteTag or addTagsToViews.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching tags");
    }
  },
});
