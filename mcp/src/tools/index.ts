// Main tools barrel file - exports all MCP tools from organized subdirectories
// Tools are auto-registered via defineTool() calls in each module

// Workspace management
import "./workspace";

// View discovery and inspection
import "./views";

// Data modelling (schema, relationships, formulas)
import "./data-modelling";

// Data operations (query, import, export, row operations)
import "./data-operations";

// Reports and visualizations
import "./reports";

// Dashboard management
import "./dashboards";

// Data sources (sync, refetch, connection, import details)
import "./data-sources";

// Data alerts (create, run, monitor, manage)
import "./data-alerts";

// Tags (create, update, delete, list, attach to / detach from views)
import "./tags";

// AutoML (train models, deploy, run, what-if predictions)
import "./automl";

// Workspace backups and restore
import "./backups";

// Linked workspaces (link, sync, unlink, inspect)
import "./linked-workspaces";

// Workspace variables (per-user placeholders)
import "./variables";

// Slideshows
import "./slideshows";

// Sharing (share views, update/remove shares, shared details, own permissions)
import "./sharing";

// Users, groups and custom roles (read)
import "./users";
