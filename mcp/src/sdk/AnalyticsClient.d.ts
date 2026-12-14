/*$Id$*/

/**
 * Type definitions for Zoho Analytics Client
 */

declare module './AnalyticsClient' {
    /**
     * Represents a JSON array structure returned by the API
     */
    type JSONArray = any[];

    /**
     * Configuration object for API requests
     */
    interface Config {
        [key: string]: any;
    }

    class AnalyticsClient {
        clientId: string;
        clientSecret: string;
        refreshToken: string;
        accessToken: string | null;

        constructor(clientId: string, clientSecret: string, refreshToken: string, analyticsURI?: string, accountsURI?: string);

        /**
         * Returns list of all accessible organizations.
         * @returns {Promise<JSONArray>} Organization list.
         * @throws {Error} If the request failed due to some error.
         */
        getOrgs(): Promise<JSONArray>;

        /**
         * Returns list of all accessible workspaces.
         * @returns {Promise<{ownedWorkspaces: JSONArray, sharedWorkspaces: JSONArray}>} Workspace object containing ownedWorkspaces and sharedWorkspaces.
         * @throws {Error} If the request failed due to some error.
         */
        getWorkspaces(): Promise<{ownedWorkspaces: JSONArray, sharedWorkspaces: JSONArray}>;
        
        /**
         * Returns list of owned workspaces.
         * @returns {Promise<JSONArray>} Workspace list.
         * @throws {Error} If the request failed due to some error.
         */
        getOwnedWorkspaces(): Promise<JSONArray>;
        
        /**
         * Returns list of shared workspaces.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<JSONArray>} Workspace list.
         * @throws {Error} If the request failed due to some error.
         */
        getSharedWorkspaces(config?: Config): Promise<JSONArray>;

        /**
         * Returns list of recently accessed views.
         * @returns {Promise<JSONArray>} View list.
         * @throws {Error} If the request failed due to some error.
         */
        getRecentViews(): Promise<JSONArray>;

        /**
         * Returns list of all accessible dashboards.
         * @returns {Promise<JSONArray>} Dashboard list.
         * @throws {Error} If the request failed due to some error.
         */
        getDashboards(): Promise<JSONArray>;

        /**
         * Returns list of owned dashboards.
         * @returns {Promise<JSONArray>} Dashboard list.
         * @throws {Error} If the request failed due to some error.
         */
        getOwnedDashboards(): Promise<JSONArray>;

        /**
         * Returns list of shared dashboards.
         * @returns {Promise<JSONArray>} Dashboard list.
         * @throws {Error} If the request failed due to some error.
         */
        getSharedDashboards(): Promise<JSONArray>;

        /**
         * Returns details of the specified workspace.
         * @param {string} workspaceId - The ID of the workspace.
         * @returns {Promise<Object>} Workspace details.
         * @throws {Error} If the request failed due to some error.
         */
        getWorkspaceDetails(workspaceId: string): Promise<Object>;

        /**
         * Returns details of the specified view.
         * @param {string} viewId - The ID of the view.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<Object>} View details.
         * @throws {Error} If the request failed due to some error.
         */
        getViewDetails(viewId: string, config?: Config): Promise<Object>;

        /**
         * Returns a new OrgAPI instance.
         * @param {string} orgId - The ID of the organization.
         * @returns {OrgAPI} An instance of OrgAPI.
         */
        getOrgInstance(orgId: string): OrgAPI;
        
        /**
         * Returns a new WorkspaceAPI instance.
         * @param {string} orgId - The ID of the organization.
         * @param {string} workspaceId - The ID of the workspace.
         * @returns {WorkspaceAPI} An instance of WorkspaceAPI.
         */
        getWorkspaceInstance(orgId: string, workspaceId: string): WorkspaceAPI;

        /**
         * Returns a new DashboardAPI instance.
         * @param {string} orgId - The ID of the organization.
         * @param {string} workspaceId - The ID of the workspace.
         * @param {string} dashboardId - The ID of the dashboard.
         * @returns {DashboardAPI} An instance of DashboardAPI.
         */
        getDashboardInstance(orgId: string, workspaceId: string, dashboardId: string): DashboardAPI;

        /**
         * Returns a new ViewAPI instance.
         * @param {string} orgId - The ID of the organization.
         * @param {string} workspaceId - The ID of the workspace.
         * @param {string} viewId - The ID of the view.
         * @returns {ViewAPI} An instance of ViewAPI.
         */
        getViewInstance(orgId: string, workspaceId: string, viewId: string): ViewAPI;

        /**
         * Returns a new BulkAPI instance.
         * @param {string} orgId - The ID of the organization.
         * @param {string} workspaceId - The ID of the workspace.
         * @returns {BulkAPI} An instance of BulkAPI.
         */
        getBulkInstance(orgId: string | undefined, workspaceId: string): BulkAPI;

        /**
         * Utility method to create a delay
         * @param {number} ms - The number of milliseconds to sleep
         * @returns {Promise<void>} A promise that resolves after the specified time
         */
        sleep(ms: number): Promise<void>;

        /**
         * Handles batch import requests
         * @param {string} uriPath - The URI path for the request
         * @param {Config} config - Configuration options
         * @param {object} header - Request headers
         * @param {string} filePath - Path to the file to import
         * @param {number} batchSize - Size of each batch
         * @returns {Promise<string>} Job ID of the import operation
         */
        handleBatchImportRequest(uriPath: string, config: Config, header: object, filePath: string, batchSize: number): Promise<string>;

        /**
         * Sends a batch import request
         * @param {string} url - The URL for the request
         * @param {object} header - Request headers
         * @param {string} batch - Batch data to send
         * @returns {Promise<any>} Promise with the response data
         */
        sendBatchImportRequest(url: string, header: object, batch: string): Promise<any>;

        /**
         * Handles import requests
         * @param {string} uriPath - The URI path for the request
         * @param {Config} config - Configuration options
         * @param {object} header - Request headers
         * @param {string} filePath - Path to the file to import
         * @param {any} data - Data to import
         * @returns {Promise<any>} Promise with the response data
         */
        handleImportRequest(uriPath: string, config: Config, header: object, filePath: string, data?: any): Promise<any>;

        /**
         * Sends an import request
         * @param {string} uriPath - The URI path for the request
         * @param {Config} config - Configuration options
         * @param {object} header - Request headers
         * @param {string} filePath - Path to the file to import
         * @param {any} data - Data to import
         * @returns {Promise<any>} Promise with the response data
         */
        sendImportRequest(uriPath: string, config: Config, header: object, filePath: string, data: any): Promise<any>;

        /**
         * Handles export requests
         * @param {string} uriPath - The URI path for the request
         * @param {string} filePath - Path where the file will be exported
         * @param {Config} config - Configuration options
         * @param {object} header - Request headers
         * @returns {Promise<any>} Promise with the response data
         */
        handleExportRequest(uriPath: string, filePath: string, config: Config, header: object): Promise<any>;

        /**
         * Sends an export request
         * @param {string} uriPath - The URI path for the request
         * @param {string} filePath - Path where the file will be exported
         * @param {Config} config - Configuration options
         * @param {object} header - Request headers
         * @returns {Promise<void>} Promise that resolves when export is complete
         */
        sendExportRequest(uriPath: string, filePath: string, config: Config, header: object): Promise<void>;

        /**
         * Handles v2 API requests
         * @param {string} uriPath - The URI path for the request
         * @param {string} method - HTTP method (GET, POST, etc.)
         * @param {Config} config - Configuration options
         * @param {object} header - Request headers
         * @param {boolean} isExportReq - Whether this is an export request
         * @returns {Promise<any>} Promise with the response data
         */
        handleV2Request(uriPath: string, method: string, config: Config, header: object, isExportReq?: boolean): Promise<any>;

        /**
         * Sends a v2 API request
         * @param {string} uriPath - The URI path for the request
         * @param {string} reqMethod - HTTP method (GET, POST, etc.)
         * @param {Config} config - Configuration options
         * @param {object} header - Request headers
         * @param {boolean} isExportReq - Whether this is an export request
         * @returns {Promise<any>} Promise with the response data
         */
        sendV2Request(uriPath: string, reqMethod: string, config: Config, header: object, isExportReq?: boolean): Promise<any>;
        
        /**
         * Gets an OAuth token
         * @returns {Promise<string>} Promise with the access token
         */
        getOauth(): Promise<string>;
    }

    class OrgAPI {
        /**
         * Constructs an OrgAPI instance
         * @param {AnalyticsClient} ac - The analytics client instance
         * @param {string} orgId - The organization ID
         */
        constructor(ac: AnalyticsClient, orgId: string);

        /**
         * Create a blank workspace in the specified organization.
         * @param {string} workspaceName - Name of the workspace.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<string>} Created workspace id.
         * @throws {Error} If the request failed due to some error.
         */
        createWorkspace(workspaceName: string, config?: Config): Promise<string>;

        /**
         * Returns list of admins for a specified organization.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<JSONArray>} Organization admin list.
         * @throws {Error} If the request failed due to some error.
         */
        getAdmins(config?: Config): Promise<JSONArray>;

        /**
         * Returns subscription details of the specified organization.
         * @returns {Promise<Object>} Subscription details.
         * @throws {Error} If the request failed due to some error.
         */
        getSubscriptionDetails(): Promise<Object>;

        /**
         * Returns resource usage details of the specified organization.
         * @returns {Promise<Object>} Resource details.
         * @throws {Error} If the request failed due to some error.
         */
        getResourceDetails(): Promise<Object>;

        /**
         * Returns list of users for the specified organization.
         * @returns {Promise<JSONArray>} User list.
         * @throws {Error} If the request failed due to some error.
         */
        getUsers(): Promise<JSONArray>;

        /**
         * Add users to the specified organization.
         * @param {JSONArray} emailIds - The email address of the users to be added.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        addUsers(emailIds: JSONArray, config?: Config): Promise<void>;

        /**
         * Remove users from the specified organization.
         * @param {JSONArray} emailIds - The email address of the users to be removed.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        removeUsers(emailIds: JSONArray, config?: Config): Promise<void>;

        /**
         * Activate users in the specified organization.
         * @param {JSONArray} emailIds - The email address of the users to be activated.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        activateUsers(emailIds: JSONArray, config?: Config): Promise<void>;

        /**
         * Deactivate users in the specified organization.
         * @param {JSONArray} emailIds - The email address of the users to be deactivated.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        deActivateUsers(emailIds: JSONArray, config?: Config): Promise<void>;

        /**
         * Change role for the specified users.
         * @param {JSONArray} emailIds - The email address of the users.
         * @param {string} role - New role for the users.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        changeUserRole(emailIds: JSONArray, role: string, config?: Config): Promise<void>;

        /**
         * Returns details of the specified workspace/view.
         * @param {string} workspaceName - Name of the workspace.
         * @param {string} [viewName] - Name of the view. Can be null.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<Object>} Workspace (or) View meta details.
         * @throws {Error} If the request failed due to some error.
         */
        getMetaDetails(workspaceName: string, viewName?: string | null, config?: Config): Promise<Object>;

        /**
         * Returns the linked workspaces (primary workspaces with their secondary workspaces) of the organization.
         * @returns {Promise<any>} Linked workspace list (one item per primary workspace).
         * @throws {Error} If the request failed due to some error.
         */
        getLinkedWorkspaces(): Promise<any>;

        /**
         * Returns the custom roles of the organization with their access type and permissions.
         * @returns {Promise<JSONArray>} Custom role list.
         * @throws {Error} If the request failed due to some error.
         */
        getCustomRoles(): Promise<JSONArray>;
    }

    class WorkspaceAPI {
        /**
         * Constructs a WorkspaceAPI instance
         * @param {AnalyticsClient} ac - The analytics client instance
         * @param {string} orgId - The organization ID
         * @param {string} workspaceId - The workspace ID
         */
        constructor(ac: AnalyticsClient, orgId: string, workspaceId: string);

        /**
         * Copy the specified workspace from one organization to another or within the organization.
         * @param {string} workspaceName - Name of the new workspace.
         * @param {Config} [config] - Contains any additional control attributes.
         * @param {string} [destOrgId] - Id of the organization where the destination workspace is present.
         * @returns {Promise<string>} Copied workspace id.
         * @throws {Error} If the request failed due to some error.
         */
        copy(workspaceName: string, config?: Config, destOrgId?: string): Promise<string>;

        /**
         * Rename a specified workspace in the organization.
         * @param {string} workspaceName - New name for the workspace.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        rename(workspaceName: string, config?: Config): Promise<void>;

        /**
         * Delete a specified workspace in the organization.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        delete(config?: Config): Promise<void>;

        /**
         * Create a table in the specified workspace.
         * @param {Object} tableDesign - Table structure.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<string>} created table id.
         * @throws {Error} If the request failed due to some error.
         */
        createTable(tableDesign: Object, config?: Config): Promise<string>;

        /**
         * Create a new query table in the workspace.
         * @param {string} sqlQuery - SQL query to construct the query table.
         * @param {string} queryTableName - Name of the query table to be created.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<string>} Id of the created query table.
         * @throws {Error} If the request failed due to some error.
         */
        createQueryTable(sqlQuery: string, queryTableName: string, config?: Config): Promise<string>;

        /**
         * Update the mentioned query table in the workspace.
         * @param {string} viewId - Id of the query table to be updated.
         * @param {string} sqlQuery - New SQL query to be updated.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        editQueryTable(viewId: string, sqlQuery: string, config?: Config): Promise<void>;

        /**
         * Returns details of the specified query table.
         * @param {string} queryTableId - Id of the query table.
         * @returns {Promise<Object>} Query table details.
         * @throws {Error} If the request failed due to some error.
         */
        getQueryTableDetails(queryTableId: string): Promise<Object>;

        /**
         * Returns the secret key of the specified workspace.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<string>} Workspace secret key.
         * @throws {Error} If the request failed due to some error.
         */
        getSecretKey(config?: Config): Promise<string>;

        /**
         * Adds a specified workspace as favorite.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        addFavorite(config?: Config): Promise<void>;

        /**
         * Remove a specified workspace from favorite.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        removeFavorite(config?: Config): Promise<void>;

        /**
         * Returns the list of all tags in the workspace.
         * @returns {Promise<JSONArray>} Tag list (id, name, colorCode).
         * @throws {Error} If the request failed due to some error.
         */
        getTags(): Promise<JSONArray>;

        /**
         * Create a tag in the workspace.
         * @param {string} name - Tag name (1 to 100 characters, unique in the workspace).
         * @param {string} colorCode - 6-digit hex color, e.g. #FF0000.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<string>} Created tag id.
         * @throws {Error} If the request failed due to some error.
         */
        createTag(name: string, colorCode: string, config?: Config): Promise<string>;

        /**
         * Update the name and / or color of a tag.
         * @param {string} tagId - Tag id.
         * @param {Config} [config] - Contains name and / or colorCode.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        updateTag(tagId: string, config?: Config): Promise<void>;

        /**
         * Permanently delete a tag (its view associations are removed too).
         * @param {string} tagId - Tag id.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        deleteTag(tagId: string): Promise<void>;

        /**
         * Returns the views tagged with the specified tag.
         * @param {string} tagId - Tag id.
         * @param {Config} [config] - Contains limit and / or offset.
         * @returns {Promise<JSONArray>} View list (id, name, type).
         * @throws {Error} If the request failed due to some error.
         */
        getTaggedViews(tagId: string, config?: Config): Promise<JSONArray>;

        /**
         * Associate the tag with one or more views.
         * @param {string} tagId - Tag id.
         * @param {string[]} viewIds - View ids (1 to 1000).
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        addTagToViews(tagId: string, viewIds: string[], config?: Config): Promise<void>;

        /**
         * Remove the tag from the given views, or from every view that has it.
         * @param {string} tagId - Tag id.
         * @param {string[] | null} viewIds - View ids (1 to 1000); ignored when dissociateAll is true.
         * @param {boolean} [dissociateAll] - Remove the tag from every view that has it. Default false.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        removeTagFromViews(tagId: string, viewIds: string[] | null, dissociateAll?: boolean, config?: Config): Promise<void>;

        /**
         * Adds a specified workspace as default.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        addDefault(config?: Config): Promise<void>;

        /**
         * Remove a specified workspace from default.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        removeDefault(config?: Config): Promise<void>;

        /**
         * Returns list of admins for the specified workspace.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<JSONArray>} Workspace admin list.
         * @throws {Error} If the request failed due to some error.
         */
        getAdmins(config?: Config): Promise<JSONArray>;

        getViews(config?: Config): Promise<JSONArray>;

        createReport(config?: Config): Promise<JSONArray>;

        /**
         * Returns the metadata of the specified report.
         * @param {string} reportId - Id of the report.
         * @returns {Promise<Object>} Report metadata.
         * @throws {Error} If the request failed due to some error.
         */
        getReportMetadata(reportId: string): Promise<Object>;

        /**
         * Update the design and configuration of the specified report.
         * @param {string} viewId - Id of the view (report) to update.
         * @param {Config} [config] - Contains the control attributes (report configuration).
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        updateReport(viewId: string, config?: Config): Promise<void>;

        /**
         * Create a new dashboard in the specified workspace.
         * @param {string} displayName - Display name of the dashboard (unique within workspace, max 200 chars).
         * @param {object} layout - Dashboard layout object keyed by string card IDs. Each card must include type, width, height, left, top. VIEW cards also need viewName and properties. HTML/TITLE/IMAGE/EMBED cards need content.
         * @param {object | null} [settings] - Optional dashboard settings (allowDrillDown, fitToWidth, allowExport, etc.).
         * @param {object | null} [themes] - Optional visual theme (type: "solid"/"gradient"/"image", card, plus type-specific sub-object).
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<string>} Created dashboard ID.
         * @throws {Error} If the request failed due to some error.
         */
        createDashboard(displayName: string, layout: object, settings?: object | null, themes?: object | null, config?: Config): Promise<string>;

        /**
         * Returns the datasources of the workspace.
         * @throws {Error} If the request failed due to some error.
         */
        getDatasources(): Promise<any[]>;

        /**
         * Initiate data sync for the specified datasource.
         * @param {string} datasourceId - Id of the datasource.
         * @param {Config} [config] - Optional userName / password / syncIntervalId.
         * @throws {Error} If the request failed due to some error.
         */
        syncData(datasourceId: string, config?: Config): Promise<void>;

        /**
         * Update connection details of the specified datasource.
         * @param {string} datasourceId - Id of the datasource.
         * @param {Config} config - Connection attributes.
         * @throws {Error} If the request failed due to some error.
         */
        updateDatasourceConnection(datasourceId: string, config?: Config): Promise<void>;

        /**
         * Returns the full configuration of the specified data alert.
         * @throws {Error} If the request failed due to some error.
         */
        getAlertConfiguration(alertId: string): Promise<any>;

        /**
         * Replace the configuration of the specified data alert.
         * @throws {Error} If the request failed due to some error.
         */
        updateAlert(alertId: string, config: Config): Promise<void>;

        /**
         * Enable (true) or pause (false) the specified data alerts.
         * @throws {Error} If the request failed due to some error.
         */
        changeAlertStatus(alertIds: string[], enabled: boolean): Promise<void>;

        /**
         * Run the specified data alert immediately.
         * @throws {Error} If the request failed due to some error.
         */
        runAlert(alertId: string, config?: Config): Promise<void>;

        /**
         * Returns the run history of the specified data alert.
         * @throws {Error} If the request failed due to some error.
         */
        getAlertEvents(alertId: string, config?: Config): Promise<any>;

        /**
         * Delete the specified data alerts (all-or-nothing).
         * @throws {Error} If the request failed due to some error.
         */
        deleteAlerts(alertIds: string[]): Promise<void>;

        /**
         * Returns the list of AutoML analyses in the workspace.
         * @returns {Promise<JSONArray>} AutoML analysis list.
         * @throws {Error} If the request failed due to some error.
         */
        getAutomlAnalysis(): Promise<JSONArray>;

        /**
         * Returns the details of an AutoML analysis, including its models.
         * @param {string} analysisId - Id of the AutoML analysis.
         * @returns {Promise<any>} AutoML analysis details.
         * @throws {Error} If the request failed due to some error.
         */
        getAutomlAnalysisDetails(analysisId: string): Promise<any>;

        /**
         * Returns the deployment details of an AutoML analysis model.
         * @param {string} analysisId - Id of the AutoML analysis.
         * @param {string} modelId - Id of the model.
         * @returns {Promise<any>} Deployment details (the API documents a single object).
         * @throws {Error} If the request failed due to some error.
         */
        getDeploymentDetails(analysisId: string, modelId: string): Promise<any>;

        /**
         * Create an AutoML analysis and train models. description / targetColumn go in config.
         * @param {string} name - Name of the analysis.
         * @param {string} trainingTableId - Id of the training table.
         * @param {string} predictionType - REGRESSION / CLASSIFICATION / CLUSTERING.
         * @param {string[]} features - Feature column names.
         * @param {number} serverOption - 1 = 8GB, 2 = 16GB, 3 = 32GB.
         * @param {object} algorithms - Algorithm configuration object.
         * @param {Config} [config] - Contains description, targetColumn.
         * @returns {Promise<string>} Created analysis id.
         * @throws {Error} If the request failed due to some error.
         */
        createAutomlAnalysis(name: string, trainingTableId: string, predictionType: string, features: string[], serverOption: number, algorithms: object, config?: Config): Promise<string>;

        /**
         * Delete a model of an AutoML analysis.
         * @param {string} analysisId - Id of the AutoML analysis.
         * @param {string} modelId - Id of the model.
         * @throws {Error} If the request failed due to some error.
         */
        deleteAutomlAnalysisModel(analysisId: string, modelId: string, config?: Config): Promise<void>;

        /**
         * Deploy an AutoML model. timezone / matchingColumns go in config.
         * @returns {Promise<any>} Created deployment details ({ deploymentId, outputTableId }).
         * @throws {Error} If the request failed due to some error.
         */
        createAutomlAnalysisDeployment(analysisId: string, modelId: string, inputTableId: string, outputTable: string, outputColumns: string[], predictionColumn: string, serverOption: number, importType: string, scheduleDetails: object | null, config?: Config): Promise<any>;

        /**
         * Execute an AutoML analysis deployment now.
         * @throws {Error} If the request failed due to some error.
         */
        deployAutomlAnalysis(analysisId: string, deploymentId: string, config?: Config): Promise<void>;

        /**
         * Delete an AutoML analysis deployment.
         * @throws {Error} If the request failed due to some error.
         */
        deleteAutomlAnalysisDeployment(analysisId: string, deploymentId: string, config?: Config): Promise<void>;

        /**
         * What-if prediction for a trained model from a column -> value map.
         * @returns {Promise<any>} Prediction result ({ predictions, targetColumn }).
         * @throws {Error} If the request failed due to some error.
         */
        automlAnalysisPrediction(analysisId: string, modelId: string, features: object, config?: Config): Promise<any>;

        /**
         * Returns the backup schedule and the list of backups of the workspace.
         * @returns {Promise<any>} Backup summary.
         * @throws {Error} If the request failed due to some error.
         */
        getBackups(): Promise<any>;

        /**
         * Initiate an on-demand backup (runs in the background).
         * @param {Config} [config] - Contains backupMode (STRUCTURE_AND_DATA / STRUCTURE).
         * @returns {Promise<any>} Backup details ({ backupId, backupMode, status }).
         * @throws {Error} If the request failed due to some error.
         */
        initiateBackup(config?: Config): Promise<any>;

        /**
         * Returns the status of a workspace backup.
         * @param {string} backupId - Backup id.
         * @returns {Promise<any>} ({ backupId, status, backupMode }).
         * @throws {Error} If the request failed due to some error.
         */
        getBackupStatus(backupId: string): Promise<any>;

        /**
         * Download a workspace backup to a local file.
         * @param {string} backupId - Backup id.
         * @param {string} filePath - Local path the backup is written to.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        downloadBackup(backupId: string, filePath: string): Promise<void>;

        /**
         * Restore a backup. Overwrites the workspace's current structure (and data for STRUCTURE_AND_DATA); runs in the background.
         * @param {string} backupId - Backup id.
         * @param {Config} [config] - Contains confirmRestore (must be true) and optionally restoreMode.
         * @returns {Promise<any>} ({ restoreId, backupMode, status }).
         * @throws {Error} If the request failed due to some error.
         */
        restoreBackup(backupId: string, config?: Config): Promise<any>;

        /**
         * Returns the status of a workspace restore.
         * @param {string} restoreId - Restore reference id.
         * @returns {Promise<any>} ({ restoreId, status, backupMode }).
         * @throws {Error} If the request failed due to some error.
         */
        getRestoreStatus(restoreId: string): Promise<any>;

        /**
         * Checks whether workspaces can be linked as secondary (client) workspaces of this primary (master) workspace.
         * @param {object[]} clients - Objects of { orgId (number), workspaceIds (string[]) }.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<any>} Compatibility result.
         * @throws {Error} If the request failed due to some error.
         */
        getLinkingCompatibility(clients: object[], config?: Config): Promise<any>;

        /**
         * Link workspaces as secondary (client) workspaces of this primary (master) workspace.
         * @param {object[]} clients - Objects of { orgId (number), workspaceIds (string[]) }.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        linkWorkspaces(clients: object[], config?: Config): Promise<void>;

        /**
         * Returns the secondary workspaces linked to this primary workspace.
         * @returns {Promise<any>} ({ master, clients }).
         * @throws {Error} If the request failed due to some error.
         */
        getLinkedWorkspaces(): Promise<any>;

        /**
         * Sync (push) this primary workspace's design to linked secondary workspaces.
         * @param {string} scope - ALL / SELECTED.
         * @param {object[] | null} [clients] - Required for SELECTED: objects of { sandboxId, scope, masterViewIds }.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        syncLinkedWorkspaces(scope: string, clients?: object[] | null, config?: Config): Promise<void>;

        /**
         * Returns the last sync result and pending entities of linked workspaces. Omit sandboxIds for all.
         * @param {string[] | null} [sandboxIds] - Link ids of the secondary workspaces.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<any>} ({ workspaces }).
         * @throws {Error} If the request failed due to some error.
         */
        getLinkedWorkspaceSyncDetails(sandboxIds?: string[] | null, config?: Config): Promise<any>;

        /**
         * Unlink secondary workspaces from this primary workspace.
         * @param {string} scope - ALL / SELECTED.
         * @param {string[] | null} [sandboxIds] - Required for SELECTED: link ids of the workspaces to unlink.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        unlinkWorkspaces(scope: string, sandboxIds?: string[] | null, config?: Config): Promise<void>;

        /**
         * Create a slideshow of views. accessType, validateSystemTags go in config.
         * @param {string} slideName - Name of the slideshow.
         * @param {string[]} viewIds - Ids of the views to include.
         * @param {Config} [config] - Additional control attributes.
         * @returns {Promise<string>} Id of the created slideshow.
         * @throws {Error} If the request failed due to some error.
         */
        createSlideshow(slideName: string, viewIds: string[], config?: Config): Promise<string>;

        /**
         * Update a slideshow (slideName, viewIds, regenerateSlideKey, accessType, validateSystemTags in config).
         * @throws {Error} If the request failed due to some error.
         */
        updateSlideshow(slideId: string, config?: Config): Promise<void>;

        /**
         * Delete a slideshow.
         * @throws {Error} If the request failed due to some error.
         */
        deleteSlideshow(slideId: string): Promise<void>;

        /**
         * Returns the slideshows of the workspace.
         * @returns {Promise<JSONArray>} Slideshow list (slideName, slideId, accessType).
         * @throws {Error} If the request failed due to some error.
         */
        getSlideshows(): Promise<JSONArray>;

        /**
         * Returns the URL of a slideshow. Options (includeTitle, includeDesc, includeSocialWidgets, autoplay, withCustomDomain, slideInterval) go in config.
         * @returns {Promise<string>} Slideshow URL.
         * @throws {Error} If the request failed due to some error.
         */
        getSlideshowUrl(slideId: string, config?: Config): Promise<string>;

        /**
         * Returns the details of a slideshow.
         * @returns {Promise<any>} ({ slideId, slideKey, slideName, accessType, viewIds }).
         * @throws {Error} If the request failed due to some error.
         */
        getSlideshowDetails(slideId: string): Promise<any>;

        /**
         * Create a variable. format, userSpecificData, defaultData go in config.
         * @param {string} variableName - Name of the variable.
         * @param {number} variableDataType - 1 PLAIN, 4 NUMBER, 5 POSITIVE_NUMBER, 6 DECIMAL_NUMBER, 7 CURRENCY, 8 PERCENT.
         * @param {number} variableType - 0 LIST, 1 RANGE, 3 ALL_VALUES.
         * @param {Config} [config] - Additional control attributes.
         * @returns {Promise<string>} Id of the created variable.
         * @throws {Error} If the request failed due to some error.
         */
        createVariable(variableName: string, variableDataType: number, variableType: number, config?: Config): Promise<string>;

        /**
         * Update a variable (name, data type and type are required again).
         * @throws {Error} If the request failed due to some error.
         */
        updateVariable(variableId: string, variableName: string, variableDataType: number, variableType: number, config?: Config): Promise<void>;

        /**
         * Delete a variable.
         * @throws {Error} If the request failed due to some error.
         */
        deleteVariable(variableId: string): Promise<void>;

        /**
         * Returns the variables of the workspace.
         * @returns {Promise<JSONArray>} Variable list.
         * @throws {Error} If the request failed due to some error.
         */
        getVariables(): Promise<JSONArray>;

        /**
         * Returns the details of a variable.
         * @returns {Promise<any>} Variable details.
         * @throws {Error} If the request failed due to some error.
         */
        getVariableDetails(variableId: string): Promise<any>;

        /**
         * Returns the users of the workspace with their roles.
         * @returns {Promise<JSONArray>} User list (emailId, status, role).
         * @throws {Error} If the request failed due to some error.
         */
        getWorkspaceUsers(): Promise<JSONArray>;

        /**
         * Returns the groups of the workspace with their members.
         * @returns {Promise<JSONArray>} Group list (groupName, groupId, groupDesc, groupMembers).
         * @throws {Error} If the request failed due to some error.
         */
        getGroups(): Promise<JSONArray>;

        /**
         * Returns the views in the trash of the workspace.
         * @returns {Promise<JSONArray>} Trash view list (viewId, viewName, viewType, deletedTime, deletedBy).
         * @throws {Error} If the request failed due to some error.
         */
        getTrashViews(): Promise<JSONArray>;

        /**
         * Restore the specified view from the trash. Config may contain withDependents (boolean).
         * @param {string} viewId - Id of the view.
         * @param {Config} [config] - Contains any additional control attributes.
         * @throws {Error} If the request failed due to some error.
         */
        restoreTrashView(viewId: string, config?: Config): Promise<void>;

        /**
         * Delete the specified view permanently from the trash.
         * @param {string} viewId - Id of the view.
         * @param {Config} [config] - Contains any additional control attributes.
         * @throws {Error} If the request failed due to some error.
         */
        deleteTrashView(viewId: string, config?: Config): Promise<void>;

        /**
         * Share views with users (and optionally groups). groupIds, criteria, inviteMail, columns etc. go in config.
         * @param {string[]} viewIds - Views to share.
         * @param {string[]} emailIds - Users to share with.
         * @param {object} permissions - Permission flags, e.g. { read: true, export: true }.
         * @param {Config} [config] - Additional attributes.
         * @throws {Error} If the request failed due to some error.
         */
        shareViews(viewIds: string[], emailIds: string[], permissions: object, config?: Config): Promise<void>;

        /**
         * Remove sharing for users. groupIds, removeAllViews, domainName go in config.
         * @param {string[] | null} viewIds - Views whose sharing is removed (null with removeAllViews).
         * @param {string[]} emailIds - Users whose sharing is removed.
         * @param {Config} [config] - Additional attributes.
         * @throws {Error} If the request failed due to some error.
         */
        removeShare(viewIds: string[] | null, emailIds: string[], config?: Config): Promise<void>;

        /**
         * Returns the shared details of the given views.
         * @param {string[]} viewIds - View ids.
         * @returns {Promise<JSONArray>} Shared details per view.
         * @throws {Error} If the request failed due to some error.
         */
        getSharedDetailsForViews(viewIds: string[]): Promise<JSONArray>;
    }

    class DashboardAPI {
        /**
         * Constructs a DashboardAPI instance.
         * @param {AnalyticsClient} ac - The analytics client instance.
         * @param {string} orgId - The organization ID.
         * @param {string} workspaceId - The workspace ID.
         * @param {string} dashboardId - The dashboard ID.
         */
        constructor(ac: AnalyticsClient, orgId: string, workspaceId: string, dashboardId: string);

        /**
         * Returns the full CONFIG of the specified dashboard — including displayName, layout, settings, and themes.
         * Use this before calling updateDashboard to retrieve the current state (read-modify-write pattern).
         * @returns {Promise<Object>} Dashboard metadata object.
         * @throws {Error} If the request failed due to some error.
         */
        getMetadata(): Promise<Object>;

        /**
         * Updates an existing dashboard. Each top-level key provided is fully replaced.
         * Partial sub-object updates are not supported. Always call getMetadata() first.
         * @param {string | null} [displayName] - New display name, or null to keep existing.
         * @param {object | null} [layout] - Complete new layout object, or null to keep existing.
         * @param {object | null} [settings] - Complete new settings object, or null to keep existing.
         * @param {object | null} [themes] - Complete new themes object, or null to keep existing.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        updateDashboard(displayName?: string | null, layout?: object | null, settings?: object | null, themes?: object | null, config?: Config): Promise<void>;
    }

    class ViewAPI {
        /**
         * Constructs a ViewAPI instance
         * @param {AnalyticsClient} ac - The analytics client instance
         * @param {string} orgId - The organization ID
         * @param {string} workspaceId - The workspace ID
         * @param {string} viewId - The view ID
         */
        constructor(ac: AnalyticsClient, orgId: string, workspaceId: string, viewId: string);

        /**
         * Returns the views that depend on the view.
         * @returns {Promise<JSONArray>} Dependent view list (viewId, viewName, viewTypeId, viewType).
         * @throws {Error} If the request failed due to some error.
         */
        getViewDependents(): Promise<JSONArray>;

        /**
         * Returns the views, custom formula columns and aggregate formulas that depend on a column of the view.
         * @param {string} columnId - Column id.
         * @returns {Promise<any>} ({ views, customFormulas, aggregateFormulas }).
         * @throws {Error} If the request failed due to some error.
         */
        getColumnDependents(columnId: string): Promise<any>;

        /**
         * Returns the list of tags associated with the view.
         * @returns {Promise<JSONArray>} Tag list (id, name, colorCode).
         * @throws {Error} If the request failed due to some error.
         */
        getTags(): Promise<JSONArray>;

        /**
         * Associate one or more existing tags with the view.
         * @param {string[]} tagIds - Tag ids (1 to 1000).
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        addTags(tagIds: string[], config?: Config): Promise<void>;

        /**
         * Remove the given tags from the view, or all of its tags.
         * @param {string[] | null} tagIds - Tag ids (1 to 1000); ignored when dissociateAll is true.
         * @param {boolean} [dissociateAll] - Remove every tag from the view. Default false.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        removeTags(tagIds: string[] | null, dissociateAll?: boolean, config?: Config): Promise<void>;

        /**
         * Adds the view as a favorite.
         * @throws {Error} If the request failed due to some error.
         */
        addFavorite(config?: Config): Promise<void>;

        /**
         * Update the shared details of the view (emailIds, permissions, groupIds, criteria, columns ... in config).
         * @throws {Error} If the request failed due to some error.
         */
        updateSharedDetails(config?: Config): Promise<void>;

        /**
         * Returns the calling user's permissions on the view.
         * @returns {Promise<any>} Permission flags.
         * @throws {Error} If the request failed due to some error.
         */
        getMyPermissions(): Promise<any>;

        /**
         * Removes the view from favorites.
         * @throws {Error} If the request failed due to some error.
         */
        removeFavorite(config?: Config): Promise<void>;

        /**
         * Rename a specified view in the workspace.
         * @param {string} viewName - New name of the view.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        rename(viewName: string, config?: Config): Promise<void>;

        /**
         * Delete a specified view in the workspace.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        delete(config?: Config): Promise<void>;

                /**
         * Add a lookup in the specified child table.
         * @param {string} columnId - Id of the column.
         * @param {string} refViewId - The id of the table contains the parent column.
         * @param {string} refColumnId - The id of the parent column.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        addLookup(columnId: string, refViewId: string, refColumnId: string, config?: Config): Promise<void>;

        /**
         * Add lookup to the specified column in the table (V2 - supports multiple references and relation types).
         * @param {string} columnId - Id of the column.
         * @param {Array} references - Array of reference objects. Each object should have:
         *   - viewId: ID of the view to which the lookup relationship is being established
         *   - columnId: ID of the column in the referenced view
         *   - relationType: Type of relationship ("ONE_TO_ONE", "ONE_TO_MANY", "MANY_TO_MANY", "MANY_TO_ONE")
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        addLookupV2(columnId: string, references: Array<{viewId: string, columnId: string, relationType: string}>, config?: Config): Promise<void>;

        /**
         * Remove the lookup for the specified column in the table.
         * @param {string} columnId - Id of the column.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        removeLookup(columnId: string, config?: Config): Promise<void>;

        /**
         * Returns list of all aggregate formulas for the specified table/view.
         * @returns {Promise<JSONArray>} Aggregate formula list.
         * @throws {Error} If the request failed due to some error.
         */
        getAggregateFormulas(): Promise<JSONArray>;

        /**
         * Add an aggregate formula in the specified table/view.
         * @param {string} formulaName - Name of the aggregate formula to be created.
         * @param {string} expression - Formula expression (e.g. SUM("Revenue")).
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<string>} Created formula id.
         * @throws {Error} If the request failed due to some error.
         */
        addAggregateFormula(formulaName: string, expression: string, config?: Config): Promise<string>;

        /**
         * Edit the specified aggregate formula.
         * @param {string} formulaId - Id of the aggregate formula to be updated.
         * @param {string} expression - Formula expression.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        editAggregateFormula(formulaId: string, expression: string, config?: Config): Promise<void>;

        /**
         * Delete the specified aggregate formula.
         * @param {string} formulaId - Id of the aggregate formula to be deleted.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        deleteAggregateFormula(formulaId: string, config?: Config): Promise<void>;

        /**
         * Returns list of all formula columns for the specified table/view.
         * @returns {Promise<JSONArray>} Formula column list.
         * @throws {Error} If the request failed due to some error.
         */
        getFormulaColumns(): Promise<JSONArray>;

        /**
         * Add a formula column in the specified table/view.
         * @param {string} formulaName - Name of the formula column to be created.
         * @param {string} expression - Formula expression.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<string>} Created formula column id.
         * @throws {Error} If the request failed due to some error.
         */
        addFormulaColumn(formulaName: string, expression: string, config?: Config): Promise<string>;

        /**
         * Edit the specified formula column.
         * @param {string} formulaId - Id of the formula column to be updated.
         * @param {string} expression - Formula expression.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        editFormulaColumn(formulaId: string, expression: string, config?: Config): Promise<void>;

        /**
         * Delete the specified formula column.
         * @param {string} formulaId - Id of the formula column to be deleted.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        deleteFormulaColumn(formulaId: string, config?: Config): Promise<void>;

        addRow(columnValues, config?: Config): Promise<void>;

        deleteRow(criteria, config={}): Promise<void>;

        updateRow(columnValues, criteria, config={}): Promise<void>

        /**
         * Add a column in the specified table.
         * @param {string} columnName - The name of the column.
         * @param {string} dataType - The data-type of the column.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<string>} Created column id.
         * @throws {Error} If the request failed due to some error.
         */
        addColumn(columnName: string, dataType: string, config?: Config): Promise<string>;

        /**
         * Delete a specified column in the table.
         * @param {string} columnId - Id of the column.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<void>}
         * @throws {Error} If the request failed due to some error.
         */
        deleteColumn(columnId: string, config?: Config): Promise<void>;

        /**
         * Sync data from the available datasource for this view.
         * @param {Config} [config] - Optional userName / password.
         * @throws {Error} If the request failed due to some error.
         */
        refetchData(config?: Config): Promise<void>;

        /**
         * Returns last import details of this view.
         * @throws {Error} If the request failed due to some error.
         */
        getLastImportDetails(): Promise<any>;

        /**
         * Create a data alert on this view.
         * @param {Config} config - Alert configuration.
         * @returns {Promise<string>} Created alert id.
         * @throws {Error} If the request failed due to some error.
         */
        createAlert(config: Config): Promise<string>;

        /**
         * Returns the data alerts configured on this view.
         * @throws {Error} If the request failed due to some error.
         */
        getAlerts(): Promise<any[]>;

        /**
         * Returns the columns, operators, rule types, thresholds and anomalies usable in alert rules.
         * @throws {Error} If the request failed due to some error.
         */
        getAlertMetadata(): Promise<any>;
    }

    class BulkAPI {
        /**
         * Constructs a BulkAPI instance
         * @param {AnalyticsClient} ac - The analytics client instance
         * @param {string} orgId - The organization ID
         * @param {string} workspaceId - The workspace ID
         */
        constructor(ac: AnalyticsClient, orgId: string, workspaceId: string);

        /**
         * Create a new table and import the data contained in the mentioned file into the created table.
         * @param {string} tableName - Name of the new table to be created.
         * @param {string} fileType - Type of the file to be imported.
         * @param {string} autoIdentify - Used to specify whether to auto identify the CSV format.
         * @param {string} filePath - Path of the file to be imported.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<Object>} Import result.
         * @throws {Error} If the request failed due to some error.
         */
        importDataInNewTable(tableName: string, fileType: string, autoIdentify: string, filePath: string, config?: Config): Promise<Object>;
        
        /**
         * Create a new table and import the raw data provided into the created table.
         * @param {string} tableName - Name of the new table to be created.
         * @param {string} fileType - Type of the file to be imported.
         * @param {string} autoIdentify - Used to specify whether to auto identify the CSV format.
         * @param {string} data - Raw data to be imported.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<Object>} Import result.
         * @throws {Error} If the request failed due to some error.
         */
        importRawDataInNewTable(tableName: string, fileType: string, autoIdentify: string, data: string, config?: Config): Promise<Object>;

        /**
         * Import the data contained in the mentioned file into the table.
         * @param {string} viewId - Id of the view where the data to be imported.
         * @param {string} importType - The type of import. Can be one of - append, truncateadd, updateadd.
         * @param {string} fileType - Type of the file to be imported.
         * @param {string} autoIdentify - Used to specify whether to auto identify the CSV format.
         * @param {string} filePath - Path of the file to be imported.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<Object>} Import result.
         * @throws {Error} If the request failed due to some error.
         */
        importData(viewId: string, importType: string, fileType: string, autoIdentify: string, filePath: string, config?: Config): Promise<Object>;

        /**
         * Import the raw data provided into the table.
         * @param {string} viewId - Id of the view where the data to be imported.
         * @param {string} importType - The type of import. Can be one of - append, truncateadd, updateadd.
         * @param {string} fileType - Type of the file to be imported.
         * @param {string} autoIdentify - Used to specify whether to auto identify the CSV format.
         * @param {string} data - Raw data to be imported.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<Object>} Import result.
         * @throws {Error} If the request failed due to some error.
         */
        importRawData(viewId: string, importType: string, fileType: string, autoIdentify: string, data: string, config?: Config): Promise<Object>;

        /**
         * Asynchronously create a new table and import the data contained in the mentioned file into the created table.
         * @param {string} tableName - Name of the new table to be created.
         * @param {string} fileType - Type of the file to be imported.
         * @param {string} autoIdentify - Used to specify whether to auto identify the CSV format.
         * @param {string} filePath - Path of the file to be imported.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<string>} Import job id.
         * @throws {Error} If the request failed due to some error.
         */
        importBulkDataInNewTable(tableName: string, fileType: string, autoIdentify: string, filePath: string, config?: Config): Promise<string>;
        
        /**
         * Create a new table and import the data contained in the mentioned file into the created table.
         * @param {string} tableName - Name of the new table to be created.
         * @param {string} autoIdentify - Used to specify whether to auto identify the CSV format.
         * @param {string} filePath - Path of the file to be imported.
         * @param {number} batchSize - Number of lines per batch.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<string>} Import result.
         * @throws {Error} If the request failed due to some error.
         */
        importDataInNewTableAsBatches(tableName: string, autoIdentify: string, filePath: string, batchSize: number, config?: Config): Promise<string>;

        /**
         * Asynchronously import the data contained in the mentioned file into the table.
         * @param {string} viewId - Id of the view where the data to be imported.
         * @param {string} importType - The type of import. Can be one of - append, truncateadd, updateadd.
         * @param {string} autoIdentify - Used to specify whether to auto identify the CSV format.
         * @param {string} filePath - Path of the file to be imported.
         * @param {number} batchSize - Number of lines per batch.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<string>} Import job id.
         * @throws {Error} If the request failed due to some error.
         */
        importBulkDataAsBatches(viewId: string, importType: string, autoIdentify: string, filePath: string, batchSize: number, config?: Config): Promise<string>;
        
        /**
         * Asynchronously import the data contained in the mentioned file into the table.
         * @param {string} viewId - Id of the view where the data to be imported.
         * @param {string} importType - The type of import. Can be one of - append, truncateadd, updateadd.
         * @param {string} fileType - Type of the file to be imported.
         * @param {string} autoIdentify - Used to specify whether to auto identify the CSV format.
         * @param {string} filePath - Path of the file to be imported.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<string>} Import job id.
         * @throws {Error} If the request failed due to some error.
         */
        importBulkData(viewId: string, importType: string, fileType: string, autoIdentify: string, filePath: string, config?: Config): Promise<string>;

        /**
         * Returns the details of the import job.
         * @param {string} jobId - Id of the job.
         * @returns {Promise<Object>} Import job details.
         * @throws {Error} If the request failed due to some error.
         */
        getImportJobDetails(jobId: string): Promise<Object>;

        /**
         * Export the mentioned table (or) view data.
         * @param {string} viewId - Id of the view to be exported.
         * @param {string} responseFormat - The format in which the data is to be exported.
         * @param {string} filePath - Path of the file where the data exported to be stored.
         * @param {Config} [config] - Contains any additional control attributes.
         * @throws {Error} If the request failed due to some error.
         */
        exportData(viewId: string, responseFormat: string, filePath: string, config?: Config): Promise<void>;

        /**
         * Initiate asynchronous export for the mentioned table (or) view data.
         * @param {string} viewId - Id of the view to be exported.
         * @param {string} responseFormat - The format in which the data is to be exported.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<string>} Export job id.
         * @throws {Error} If the request failed due to some error.
         */
        initiateBulkExport(viewId: string, responseFormat: string, config?: Config): Promise<string>;

        /**
         * Initiate asynchronous export with the given SQL Query.
         * @param {string} sqlQuery - The SQL Query whose output is exported.
         * @param {string} responseFormat - The format in which the data is to be exported.
         * @param {Config} [config] - Contains any additional control attributes.
         * @returns {Promise<string>} Export job id.
         * @throws {Error} If the request failed due to some error.
         */
        initiateBulkExportUsingSQL(sqlQuery: string, responseFormat: string, config?: Config): Promise<string>;

        /**
         * Returns the details of the export job.
         * @param {string} jobId - Id of the export job.
         * @returns {Promise<Object>} Export job details.
         * @throws {Error} If the request failed due to some error.
         */
        getExportJobDetails(jobId: string): Promise<Object>;

        /**
         * Download the exported data for the mentioned job id.
         * @param {string} jobId - Id of the job to be exported.
         * @param {string} filePath - Path of the file where the data exported to be stored.
         * @throws {Error} If the request failed due to some error.
         */
        exportBulkData(jobId: string, filePath: string): Promise<void>;
    }
}

export default AnalyticsClient;