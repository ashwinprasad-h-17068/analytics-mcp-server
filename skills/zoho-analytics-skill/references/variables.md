# Variables

Variables are workspace-level placeholders whose value can differ per user. They let one report or filter behave differently for each viewer, for example "each agent sees only their own tickets" or "each regional manager sees their region". They are specific to one workspace and cannot be used across workspaces.

## System variables and custom variables
- **System variables** always exist and are not managed by these tools: `system.login.email`, `system.login.firstname`, `system.login.lastname`, `system.login.fullname` (the logged-in user), and `system.timeline.date.from` / `system.timeline.date.to` (the dates chosen in a timeline filter; both default to the current date when unassigned).
- **Custom variables** are what these tools create and manage. A custom variable has a **type** (`LIST`: fixed values, `RANGE`: min/max/step, `ALL_VALUES`: unrestricted), a **data type** (`PLAIN` text, `NUMBER`, `POSITIVE_NUMBER`, `DECIMAL_NUMBER`, `CURRENCY`, `PERCENT`), per-user values (`userSpecificData`, matched by email) and **default data**. A user who is not listed gets the default.

## Where variables are used
Variables are referenced as `${Name}` (system variables as `${System.login.email}`):
- **Share filter criteria:** `"Tickets"."Agent Email" = ${System.login.email}`, or `"Sales"."Region" = ${Regional Managers}`.
- **Published-view criteria:** `"Department"."Department Name"=${Department}` (applied only when the viewer is logged in; otherwise the default value is used).
- **Aggregate formulas** (custom variables of type LIST or RANGE; timeline variables as `${system.timeline.date.from}`), **user filters** built on such a formula, and **default user-filter values** (only PLAIN custom variables).

These tools manage the variables themselves. They do not attach a variable to a filter, share or formula.

## Sub-areas

### 1. Define variables
Create a variable and change it (type, data type, format, per-user values, defaults). Tools: `createVariable`, `updateVariable`.

→ Load [variables_define.md](./variables_define.md) for tool usage and configuration examples.

### 2. List, inspect and delete
List the custom variables, read one variable's configuration, delete a variable. Tools: `getVariables`, `getVariableDetails`, `deleteVariable`.

→ Load [variables_manage.md](./variables_manage.md) for tool usage.

## When to load what

| If you need to: | Load: |
|---|---|
| Create a variable or edit its values/defaults | define (and manage to read it first) |
| Find a variable or see its configuration | manage |
| Delete a variable | manage |

## Typical workflows

**Create:** `getVariables` (name free?) → `createVariable`.

**Edit:** `getVariables` → `updateVariable` with only the fields to change; omitted `userSpecificData`, `defaultData`, name and types are kept from the current variable.

## Things to know
- A `userSpecificData` you send replaces the whole per-user list (send `[]` to remove all); an omitted one is kept.
- The docs do not say what happens to filters, shares or formulas that use a variable you delete: confirm with the user first.
- Only administrators of the workspace (Account, Organization or Workspace Administrators) can create variables.
- Every tool takes an optional `orgId` (defaults to the configured organization); it is omitted in the reference files.
