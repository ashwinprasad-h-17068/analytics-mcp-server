import { z } from "zod";
import { defineTool } from "../../tool-registry";
import { getAnalyticsClient, config } from "../../utils/apiUtil";
import { retryWithFallback } from "../../utils/common";
import { ok, fail, failFromError } from "../../response";
import { NoData, idResult, listResult } from "../../dtos";
import {
  orgIdArg,
  VariableTypeSchema,
  VariableDataTypeSchema,
  VariableFormatSchema,
  UserSpecificDataSchema,
  DefaultDataSchema,
  VariableSummaryDto,
  VariableDetailsDto,
  buildVariableConfig,
  typeName,
  dataTypeName,
} from "./variable-schemas";

const DEFINITION_NOTES = `
    - variableType: LIST (fixed list of values; defaultData.values required), RANGE (min / max / step; defaultValue, minValue, maxValue and stepSize required in defaultData AND in every userSpecificData entry) or ALL_VALUES (no restriction).
    - variableDataType: PLAIN (text), NUMBER, POSITIVE_NUMBER, DECIMAL_NUMBER, CURRENCY or PERCENT. A variable used as a default user-filter value must be PLAIN.
    - userSpecificData: values per user, matched by emailIds. A user that is not listed gets the variable's default data (defaultData).
    - format.showPercent is only valid for PERCENT. Numbers in values / defaultValue / minValue / maxValue / stepSize are sent as strings.`;

const dropNulls = (o: Record<string, unknown>): Record<string, any> =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined));

const variableArgs = {
  variableName: z.string().min(1).describe("Name of the variable. It is referenced as ${name} in share criteria and aggregate formulas"),
  variableType: VariableTypeSchema,
  variableDataType: VariableDataTypeSchema,
  format: VariableFormatSchema.optional().describe("Optional. Display format of the values (alignment, decimalPlaces, currencySymbol, showNegativeSign, userLocale, thousandSeparator, decimalSeparator, showPercent)"),
  userSpecificData: z.array(UserSpecificDataSchema).optional().describe("Optional. Values for specific users"),
  defaultData: DefaultDataSchema.optional().describe("Default data { values, defaultValue, minValue, maxValue, stepSize } for users without user-specific data. Mandatory for LIST and RANGE"),
};

defineTool({
  name: "createVariable",
  description: `
    Use Case:
    1) Creates a custom variable in a workspace: a named placeholder whose value can differ per user.
    2) Use it to drive per-user filtering. A variable can be used in share-filter criteria ("Table"."Column" = \${Variable}), in published-view criteria, in aggregate formulas, in user filters and (PLAIN variables) as a default user-filter value. System variables such as \${System.login.email} already exist and cannot be created here.

    Important Notes:
    1) Variables are specific to one workspace.
    2) Rules checked before the call:${DEFINITION_NOTES}
    3) Use getVariables to check existing names first. The documentation gives no limits on the number of variables or values.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - variableName (str): Name of the variable.
    - variableType (str): LIST, RANGE or ALL_VALUES.
    - variableDataType (str): PLAIN, NUMBER, POSITIVE_NUMBER, DECIMAL_NUMBER, CURRENCY or PERCENT.
    - format (object | optional): alignment, decimalPlaces, currencySymbol, showNegativeSign, userLocale, thousandSeparator, decimalSeparator, showPercent.
    - userSpecificData (list | optional): { emailIds, values, defaultValue, minValue, maxValue, stepSize, domainName }.
    - defaultData (object | optional): { values, defaultValue, minValue, maxValue, stepSize }. Mandatory for LIST and RANGE.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.variableId: ID of the created variable.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    ...variableArgs,
    orgId: orgIdArg,
  },
  returns: idResult("variableId", "ID of the created variable"),
  handler: async ({ workspaceId, variableName, variableType, variableDataType, format, userSpecificData, defaultData, orgId }) => {
    try {
      const built = buildVariableConfig({ variableName, variableType, variableDataType, format, userSpecificData, defaultData });
      if (!built.ok) return fail({ message: built.message, path: built.path });
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const variableId = await workspaceInst.createVariable(variableName, built.dataTypeId, built.typeId, built.config);
          return ok({ variableId: String(variableId) }, `Variable '${variableName}' created. Use data.variableId with updateVariable, getVariableDetails or deleteVariable.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while creating the variable");
    }
  },
});

defineTool({
  name: "updateVariable",
  description: `
    Use Case:
    1) Changes a custom variable: its name, type, data type, format, per-user values or default data.

    Important Notes:
    1) The Tool replaces the whole configuration, so this tool fills omitted variableName, variableType, variableDataType, userSpecificData and defaultData from the current variable before sending. Send only what you want to change. To remove all per-user values send userSpecificData: []. An omitted format is kept by the API. getVariableDetails returns only format.alignment, so other format fields cannot be read back: ask the user for them if they matter.
    2) Same rules as createVariable:${DEFINITION_NOTES}
    3) Objects that already use the variable (share filters, formulas, user filters) are affected by changes. The documentation does not describe how.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - variableId (str): The ID of the variable (from getVariables).
    - variableName (str | optional): New name; defaults to the current name.
    - variableType (str | optional): LIST, RANGE or ALL_VALUES; defaults to the current type.
    - variableDataType (str | optional): PLAIN, NUMBER, POSITIVE_NUMBER, DECIMAL_NUMBER, CURRENCY or PERCENT; defaults to the current one.
    - userSpecificData (list | optional): omit to keep the current per-user values, [] to remove them.
    - format, defaultData: as in createVariable (omitted defaultData is kept).
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - null on success.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    variableId: z.string().describe("The ID of the variable to update (from getVariables)"),
    ...variableArgs,
    variableName: variableArgs.variableName.optional().describe("Optional. New name; defaults to the current name"),
    variableType: VariableTypeSchema.optional().describe("Optional. Defaults to the current type"),
    variableDataType: VariableDataTypeSchema.optional().describe("Optional. Defaults to the current data type"),
    userSpecificData: z.array(UserSpecificDataSchema).optional().describe("Optional. Per-user values. Omit to KEEP the current ones; send [] to remove all of them"),
    orgId: orgIdArg,
  },
  returns: NoData,
  handler: async ({ workspaceId, variableId, variableName, variableType, variableDataType, format, userSpecificData, defaultData, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);

          // The API replaces the configuration: an omitted userSpecificData / defaultData is wiped.
          // Fill every omitted field from the current configuration so a partial update is safe.
          let name = variableName;
          let type = variableType;
          let dataType = variableDataType;
          let perUser = userSpecificData;
          let defaults = defaultData;
          const kept: string[] = [];
          if (!name || !type || !dataType || perUser === undefined || defaults === undefined) {
            const current = await workspaceInst.getVariableDetails(variableId);
            name = name ?? current?.variableName;
            type = type ?? (typeName(current?.variableType) as typeof type);
            dataType = dataType ?? (dataTypeName(current?.variableDataType) as typeof dataType);
            if (perUser === undefined && Array.isArray(current?.userSpecificData) && current.userSpecificData.length > 0) {
              perUser = current.userSpecificData.map(dropNulls);
              kept.push("userSpecificData");
            }
            if (defaults === undefined && current?.defaultData) {
              defaults = dropNulls(current.defaultData);
              kept.push("defaultData");
            }
          }
          if (!name || !type || !dataType) {
            return fail("Could not determine variableName, variableType or variableDataType from the current variable; pass them explicitly.");
          }

          const built = buildVariableConfig({ variableName: name, variableType: type, variableDataType: dataType, format, userSpecificData: perUser, defaultData: defaults });
          if (!built.ok) return fail({ message: built.message, path: built.path });
          await workspaceInst.updateVariable(variableId, name, built.dataTypeId, built.typeId, built.config);
          const note = kept.length ? ` Omitted ${kept.join(" and ")} kept from the current configuration (pass userSpecificData: [] to clear per-user values).` : "";
          return ok(null, `Variable '${variableId}' updated.${note} Verify with getVariableDetails.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while updating the variable");
    }
  },
});

defineTool({
  name: "deleteVariable",
  description: `
    Use Case:
    1) Permanently deletes a custom variable from a workspace.

    Important Notes:
    1) IRREVERSIBLE. The documentation does not say what happens to share filters, published-view criteria, aggregate formulas or user filters that use the variable; they may break. Check usage with the user and confirm before deleting.
    2) System variables cannot be deleted. Use getVariables to find the variableId.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - variableId (str): The ID of the variable to delete.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - null on success.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    variableId: z.string().describe("The ID of the variable to delete (from getVariables). Deletion is permanent"),
    orgId: orgIdArg,
  },
  returns: NoData,
  handler: async ({ workspaceId, variableId, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          await workspaceInst.deleteVariable(variableId);
          return ok(null, `Variable '${variableId}' deleted.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while deleting the variable");
    }
  },
});

defineTool({
  name: "getVariables",
  description: `
    Use Case:
    1) Lists the custom variables of a workspace with their IDs, names, types and data types.
    2) Use this to find a variableId, or to check whether a name is already taken.

    Important Notes:
    1) The built-in system variables (system.login.email, system.login.firstname, system.login.lastname, system.login.fullname, system.timeline.date.from, system.timeline.date.to) are not listed here; they always exist.
    2) variableType and variableDataType are returned as the API sends them (strings here) together with readable names (variableTypeName: LIST / RANGE / ALL_VALUES; variableDataTypeName: PLAIN, NUMBER, ...).
    3) For one variable's values and defaults use getVariableDetails.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.variables: array of { variableId, variableName, variableType, variableTypeName, variableDataType, variableDataTypeName }; data.count.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    orgId: orgIdArg,
  },
  returns: listResult("variables", VariableSummaryDto),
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
          const raw = (await workspaceInst.getVariables()) as any[] | null | undefined;
          const variables = (raw ?? []).map((v) => ({ ...v, variableTypeName: typeName(v.variableType), variableDataTypeName: dataTypeName(v.variableDataType) }));
          if (variables.length === 0) {
            return ok({ variables: [], count: 0 }, "No custom variables found in this workspace. Use createVariable to create one.");
          }
          return ok({ variables, count: variables.length }, `Found ${variables.length} variable(s). Use data.variables[].variableId with getVariableDetails, updateVariable or deleteVariable.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the variables");
    }
  },
});

defineTool({
  name: "getVariableDetails",
  description: `
    Use Case:
    1) Reads the full configuration of one custom variable: type, data type, per-user values (userSpecificData), default data and format.
    2) Use this before updateVariable (which needs the complete configuration) or to see which values a user gets.

    Important Notes:
    1) variableType and variableDataType are integers here (0 LIST, 1 RANGE, 3 ALL_VALUES; 1 PLAIN, 4 NUMBER, 5 POSITIVE_NUMBER, 6 DECIMAL_NUMBER, 7 CURRENCY, 8 PERCENT); readable names are added as variableTypeName / variableDataTypeName.
    2) The API shows only format.alignment, not the other format fields.
    3) Use getVariables to find the variableId.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - variableId (str): The ID of the variable.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data: { variableId, variableName, variableType, variableTypeName, variableDataType, variableDataTypeName, userSpecificData, defaultData, format }.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    variableId: z.string().describe("The ID of the variable (from getVariables)"),
    orgId: orgIdArg,
  },
  returns: VariableDetailsDto,
  handler: async ({ workspaceId, variableId, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const d = await workspaceInst.getVariableDetails(variableId);
          const data = { ...d, variableId, variableTypeName: typeName(d?.variableType), variableDataTypeName: dataTypeName(d?.variableDataType) };
          return ok(data, "Send the complete configuration to updateVariable when changing it.");
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the variable details");
    }
  },
});
