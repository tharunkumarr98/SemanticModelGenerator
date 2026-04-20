// ─── Power BI REST API response types ───────────────────────────────────────

export interface Workspace {
  id: string;
  name: string;
  isReadOnly?: boolean;
  isOnDedicatedCapacity?: boolean;
  capacityId?: string;
  type?: "Workspace" | "PersonalGroup" | "Group";
}

export interface SemanticModel {
  id: string;
  name: string;
  webUrl?: string;
  addRowsAPIEnabled?: boolean;
  configuredBy?: string;
  isRefreshable?: boolean;
  isEffectiveIdentityRequired?: boolean;
  isEffectiveIdentityRolesRequired?: boolean;
  targetStorageMode?: "Abf" | "PremiumFiles";
  createReportEmbedURL?: string;
  qnaEmbedURL?: string;
  upstreamDatasets?: UpstreamDataset[];
  users?: DatasetUser[];
  workspaceId?: string;
  workspaceName?: string;
  description?: string;
  // enriched client-side
  isPremium?: boolean;
}

export interface UpstreamDataset {
  datasetId: string;
  datasetName?: string;
  workspaceId?: string;
  workspaceName?: string;
}

export interface DatasetUser {
  datasetUserAccessRight: string;
  emailAddress?: string;
  displayName?: string;
  identifier?: string;
  principalType?: "User" | "Group" | "App";
}

export interface DataSource {
  datasourceType: string;
  connectionDetails: {
    server?: string;
    database?: string;
    url?: string;
    path?: string;
    kind?: string;
    [key: string]: unknown;
  };
  datasourceId?: string;
  gatewayId?: string;
  name?: string;
}

export interface ModelTable {
  name: string;
  columns?: ModelColumn[];
  measures?: ModelMeasure[];
  isHidden?: boolean;
  description?: string;
}

export interface ModelColumn {
  name: string;
  dataType: string;
  isHidden?: boolean;
  description?: string;
}

export interface ModelMeasure {
  name: string;
  expression: string;
  isHidden?: boolean;
  description?: string;
}

// ─── Composite model builder types ──────────────────────────────────────────

export type StorageMode = "DirectQuery" | "Import" | "Dual";

export interface CompositeSource {
  id: string;
  type: "SemanticModel" | "SQL" | "SharePoint" | "Excel" | "AzureSQL" | "Snowflake" | "BigQuery";
  label: string;
  // For SemanticModel sources
  workspaceId?: string;
  workspaceName?: string;
  datasetId?: string;
  datasetName?: string;
  xmlaEndpoint?: string;
  // For database sources
  server?: string;
  database?: string;
  schema?: string;
  tables?: string[];
  // For file sources
  filePath?: string;
  storageMode?: StorageMode;
  selectedTables?: string[];
}

export interface CompositeModelConfig {
  name: string;
  description?: string;
  targetWorkspaceId: string;
  targetWorkspaceName: string;
  primarySource: CompositeSource;
  additionalSources: CompositeSource[];
  defaultStorageMode?: StorageMode;
}

// ─── TMSL types ──────────────────────────────────────────────────────────────

export interface TmslCommand {
  createOrReplace: {
    object: {
      database: string;
    };
    database: TmslDatabase;
  };
}

export interface TmslDatabase {
  name: string;
  compatibilityLevel: number;
  model: TmslModel;
}

export interface TmslModel {
  culture: string;
  defaultPowerBIDataSourceVersion: string;
  dataSources: TmslDataSource[];
  tables: TmslTable[];
  relationships?: TmslRelationship[];
}

export interface TmslDataSource {
  type: "structured";
  name: string;
  connectionDetails: {
    protocol: string;
    address: {
      server: string;
      database?: string;
    };
  };
  credential?: {
    AuthenticationKind: string;
    EncryptConnection: boolean;
  };
}

export interface TmslTable {
  name: string;
  columns?: TmslColumn[];
  partitions?: TmslPartition[];
  measures?: TmslMeasure[];
}

export interface TmslColumn {
  name: string;
  dataType: string;
  sourceColumn?: string;
}

export interface TmslPartition {
  name: string;
  mode: string;
  source: {
    type: string;
    expression?: string;
    dataSource?: string;
    query?: string;
  };
}

export interface TmslMeasure {
  name: string;
  expression: string;
}

export interface TmslRelationship {
  name: string;
  fromTable: string;
  fromColumn: string;
  toTable: string;
  toColumn: string;
}

// ─── API response wrappers ───────────────────────────────────────────────────

export interface PBIListResponse<T> {
  "@odata.context"?: string;
  value: T[];
}

export interface DeployResult {
  success: boolean;
  modelId?: string;
  modelName?: string;
  error?: string;
  xmlaEndpoint?: string;
}
