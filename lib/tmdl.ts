/**
 * TMDL (Tabular Model Definition Language) generator
 *
 * Generates the exact file structure required by the Microsoft Fabric REST API
 * for deploying a composite semantic model that connects to an existing
 * Power BI semantic model via DirectQuery (live connection → composite mode).
 *
 * Fabric item definition layout:
 *   .platform                              ← root metadata (SemanticModel type)
 *   definition.pbism                       ← version marker
 *   definition/database.tmdl              ← compatibilityLevel only
 *   definition/model.tmdl                 ← model properties + ref table list
 *   definition/expressions.tmdl           ← AnalysisServices.Database() named expression
 *   definition/tables/<TableName>.tmdl    ← one file per table, "= entity" partition
 *   definition/cultures/en-US.tmdl        ← culture info
 *   definition/dataSources/<Name>.tmdl    ← only for non-PBI sources (SQL, Snowflake, …)
 *
 * References:
 *   https://learn.microsoft.com/en-us/analysis-services/tmdl/tmdl-overview
 *   https://learn.microsoft.com/en-us/rest/api/fabric/articles/item-management/definitions/semantic-model-definition
 */

import type { CompositeModelConfig, CompositeSource, StorageMode } from "@/types";

// ─── Indentation helper ───────────────────────────────────────────────────────

const T = "\t"; // single tab

// ─── Sanitize names for TMDL identifiers ─────────────────────────────────────
// If the name contains spaces or special characters, wrap it in single quotes.

function sanitizeName(name: string): string {
  if (/[^a-zA-Z0-9_]/.test(name)) {
    return `'${name.replace(/'/g, "\\'")}'`;
  }
  return name;
}

// ─── .platform ───────────────────────────────────────────────────────────────
// Root-level file that tells Fabric this is a SemanticModel item.

function generatePlatformFile(displayName: string): string {
  return JSON.stringify(
    {
      $schema:
        "https://developer.microsoft.com/json-schemas/fabric/gitIntegration/platformProperties/2.0.0/schema.json",
      metadata: {
        type: "SemanticModel",
        displayName,
      },
      config: {
        version: "2.0",
        logicalId: "00000000-0000-0000-0000-000000000000",
      },
    },
    null,
    2
  );
}

// ─── definition.pbism ────────────────────────────────────────────────────────
// Version marker required by the Fabric item API.

function generateDefinitionPbism(): string {
  return JSON.stringify(
    {
      $schema:
        "https://developer.microsoft.com/json-schemas/fabric/item/semanticModel/definitionProperties/1.0.0/schema.json",
      version: "4.2",
      settings: {},
    },
    null,
    2
  );
}

// ─── definition/database.tmdl ────────────────────────────────────────────────
// Only the compatibilityLevel — no model name on the database line.

export function generateDatabaseTmdl(): string {
  return [`database`, `${T}compatibilityLevel: 1600`, ``].join("\n");
}

// ─── definition/cultures/en-US.tmdl ──────────────────────────────────────────

function generateCultureTmdl(): string {
  return `cultureInfo en-US\n`;
}

// ─── definition/expressions.tmdl ─────────────────────────────────────────────
// Named expression that wraps the AnalysisServices.Database() call so tables
// can reference it via expressionSource in their entity partitions.

function generateExpressionEntry(
  expressionName: string,
  server: string,
  database: string
): string {
  const safeName = sanitizeName(expressionName);
  // The M expression body MUST be indented at 2 tabs so the TMDL parser
  // can distinguish it from 1-tab properties (annotation, lineageTag).
  // Having let/in at the same indent as "annotation" causes the parser to
  // treat the annotation as M code and throw "Token ';' expected".
  return [
    `expression ${safeName} =`,
    `${T}${T}let`,
    `${T}${T}${T}Source = AnalysisServices.Database("${server}", "${database}"),`,
    `${T}${T}${T}Cubes = Table.Combine(Source[Data]),`,
    `${T}${T}${T}Cube = Cubes{[Id="Model", Kind="Cube"]}[Data]`,
    `${T}${T}in`,
    `${T}${T}${T}Cube`,
    ``,
    `${T}annotation PBI_IncludeFutureArtifacts = True`,
    ``,
  ].join("\n");
}

// ─── definition/tables/<Name>.tmdl  (entity partition) ───────────────────────
// Used for all tables from a Power BI semantic model primary/secondary source.
// The "= entity" partition type tells the engine to use DirectQuery through the
// named expression rather than evaluating an M query.

function generateEntityTableTmdl(tableName: string, expressionName: string): string {
  const safeName = sanitizeName(tableName);
  const safeExpr = sanitizeName(expressionName);
  return [
    `table ${safeName}`,
    ``,
    `${T}partition ${safeName} = entity`,
    `${T}${T}mode: directQuery`,
    `${T}${T}source`,
    `${T}${T}${T}entityName: ${tableName}`,
    `${T}${T}${T}expressionSource: ${safeExpr}`,
    ``,
  ].join("\n");
}

// ─── definition/tables/<Name>.tmdl  (M partition) ────────────────────────────
// Used for non-PBI sources (SQL, Snowflake, Excel, etc.).

export function generateTableTmdl(
  tableName: string,
  _dataSourceName: string,
  storageMode: StorageMode,
  mExpression: string,
  columns: { name: string; dataType: string }[] = []
): string {
  const mode =
    storageMode === "Import"
      ? "import"
      : storageMode === "Dual"
      ? "dual"
      : "directQuery";
  const safeName = sanitizeName(tableName);
  const partitionName = safeName;

  // M expression lines indented 3 levels under "source"
  const exprLines = mExpression
    .split("\n")
    .map((l) => (l.trim() === "" ? "" : `${T}${T}${T}${l}`))
    .join("\n");

  const lines: string[] = [
    `table ${safeName}`,
    ``,
    `${T}partition ${partitionName} = m`,
    `${T}${T}mode: ${mode}`,
    `${T}${T}source =`,
    exprLines,
  ];

  if (columns.length > 0) {
    lines.push(``);
    for (const col of columns) {
      lines.push(`${T}column ${sanitizeName(col.name)}`);
      lines.push(`${T}${T}dataType: ${col.dataType}`);
      lines.push(`${T}${T}sourceColumn: ${col.name}`);
      lines.push(``);
    }
  }

  lines.push(``);
  return lines.join("\n");
}

// ─── definition/model.tmdl ───────────────────────────────────────────────────
// Contains model-level properties and a "ref table" entry for every table so
// the engine knows which table files belong to this model.

export function generateModelTmdl(
  tableNames: string[],
  queryOrderNames: string[] = []
): string {
  const lines = [
    `model Model`,
    `${T}culture: en-US`,
    `${T}defaultPowerBIDataSourceVersion: powerBI_V3`,
    `${T}sourceQueryCulture: en-US`,
    `${T}dataAccessOptions`,
    `${T}${T}legacyRedirects`,
    `${T}${T}returnErrorValuesAsNull`,
    ``,
  ];

  // Annotations — PBI_QueryOrder lists every named expression in order
  lines.push(`${T}annotation __PBI_TimeIntelligenceEnabled = 1`);
  if (queryOrderNames.length > 0) {
    const orderJson = JSON.stringify(queryOrderNames);
    lines.push(`${T}annotation PBI_QueryOrder = ${orderJson}`);
  }
  lines.push(``);

  for (const name of tableNames) {
    lines.push(`ref table ${sanitizeName(name)}`);
  }
  lines.push(`ref cultureInfo en-US`);
  lines.push(``);

  return lines.join("\n");
}

// ─── definition/dataSources/<name>.tmdl ─────────────────────────────────────
// Only generated for non-PBI sources (SQL, Snowflake, BigQuery, etc.).

export function generateDataSourceTmdl(source: CompositeSource): string {
  const name = sanitizeName(source.label);

  // NOTE: Credential blocks are intentionally omitted from all data sources.
  // The Fabric REST API rejects TMDL that contains credential stubs (it
  // expects Username/Password fields we cannot supply at build time, and
  // throws "Username is missing in the Credential property").
  // Credentials are configured separately through the Power BI service
  // (Settings → Data source credentials) or via gateway after deployment.

  if (source.type === "SQL" || source.type === "AzureSQL") {
    return [
      `dataSource ${name}`,
      `${T}type: structured`,
      `${T}connectionDetails`,
      `${T}${T}protocol: tds`,
      `${T}${T}address`,
      `${T}${T}${T}server: ${source.server ?? ""}`,
      `${T}${T}${T}database: ${source.database ?? ""}`,
      ``,
    ].join("\n");
  }

  if (source.type === "Snowflake") {
    return [
      `dataSource ${name}`,
      `${T}type: structured`,
      `${T}connectionDetails`,
      `${T}${T}protocol: snowflake`,
      `${T}${T}address`,
      `${T}${T}${T}server: ${source.server ?? ""}`,
      `${T}${T}${T}database: ${source.database ?? ""}`,
      ``,
    ].join("\n");
  }

  if (source.type === "BigQuery") {
    return [
      `dataSource ${name}`,
      `${T}type: structured`,
      `${T}connectionDetails`,
      `${T}${T}protocol: bigquery`,
      `${T}${T}address`,
      `${T}${T}${T}server: ${source.server ?? ""}`,
      ``,
    ].join("\n");
  }

  if (source.type === "SharePoint") {
    return [
      `dataSource ${name}`,
      `${T}type: structured`,
      `${T}connectionDetails`,
      `${T}${T}protocol: sharepoint`,
      `${T}${T}address`,
      `${T}${T}${T}server: ${source.server ?? "https://yourtenant.sharepoint.com/sites/yoursite"}`,
      ``,
    ].join("\n");
  }

  if (source.type === "Excel") {
    return [
      `dataSource ${name}`,
      `${T}type: structured`,
      `${T}connectionDetails`,
      `${T}${T}protocol: folder`,
      `${T}${T}address`,
      `${T}${T}${T}path: ${source.filePath ?? "C:\\\\Data"}`,
      ``,
    ].join("\n");
  }

  // Fallback
  return [`dataSource ${name}`, `${T}type: structured`, ``].join("\n");
}

// ─── M expression builders (for non-PBI sources) ─────────────────────────────

function buildMExpression(
  source: CompositeSource,
  dataSourceName: string,
  tableName: string
): string {
  if (source.type === "SQL" || source.type === "AzureSQL") {
    const schema = source.schema ?? "dbo";
    return [
      `let`,
      `    Source = Sql.Database("${source.server}", "${source.database}"),`,
      `    Table = Source{[Schema="${schema}", Item="${tableName}"]}[Data]`,
      `in`,
      `    Table`,
    ].join("\n");
  }
  if (source.type === "Snowflake") {
    return [
      `let`,
      `    Source = Snowflake.Databases("${source.server}"){[Name="${source.database}"]}[Data],`,
      `    Schema = Source{[Name="PUBLIC"]}[Data],`,
      `    Table = Schema{[Name="${tableName}"]}[Data]`,
      `in`,
      `    Table`,
    ].join("\n");
  }
  if (source.type === "BigQuery") {
    return [
      `let`,
      `    Source = GoogleBigQuery.Database([BillingProject="${source.server}"]),`,
      `    Dataset = Source{[Name="${source.database}"]}[Data],`,
      `    Table = Dataset{[Name="${tableName}"]}[Data]`,
      `in`,
      `    Table`,
    ].join("\n");
  }
  if (source.type === "SharePoint") {
    return [
      `let`,
      `    Source = SharePoint.Tables("${source.server}", [ApiVersion=15]),`,
      `    Table = Source{[Title="${tableName}"]}[Items]`,
      `in`,
      `    Table`,
    ].join("\n");
  }
  if (source.type === "Excel") {
    return [
      `let`,
      `    Source = Excel.Workbook(File.Contents("${source.filePath ?? ""}"), null, true),`,
      `    Sheet = Source{[Item="${tableName}", Kind="Sheet"]}[Data]`,
      `in`,
      `    Sheet`,
    ].join("\n");
  }
  return `let\n    Source = #"${dataSourceName}"\nin\n    Source`;
}

// ─── Main: build the full TMDL file map ──────────────────────────────────────
/**
 * Returns a map of { relativePath → fileContent } for every file in the
 * semantic model definition, ready to be base64-encoded and sent to the
 * Fabric Core Items API as definition parts.
 *
 * Primary Power BI semantic model source → entity partitions + named expression
 * Additional SQL/Snowflake/etc. sources  → M partitions + dataSources files
 */
export function buildTmdlFiles(config: CompositeModelConfig): Record<string, string> {
  const files: Record<string, string> = {};
  const allTableNames: string[] = [];

  // Track expression entries so multiple SemanticModel sources share one file
  const expressionEntries: string[] = [];
  // Track ordered expression names for PBI_QueryOrder annotation
  const queryOrderNames: string[] = [];
  // Track entity-partition table paths so M-partition files can't overwrite them
  const entityPartitionPaths = new Set<string>();

  // ── Process primary source ────────────────────────────────────────────────
  const primary = config.primarySource;

  if (primary.type === "SemanticModel") {
    const expressionName = `DirectQuery to AS - ${primary.datasetName ?? primary.label}`;
    const workspaceName = primary.workspaceName ?? "";
    const datasetName = primary.datasetName ?? primary.label;
    const server =
      primary.xmlaEndpoint ??
      `powerbi://api.powerbi.com/v1.0/myorg/${encodeURIComponent(workspaceName)}`;

    expressionEntries.push(generateExpressionEntry(expressionName, server, datasetName));
    queryOrderNames.push(expressionName);

    const tables = primary.selectedTables ?? primary.tables ?? [];
    for (const tableName of tables) {
      const safePath = tableName.replace(/[^a-zA-Z0-9_\- ]/g, "_");
      const filePath = `definition/tables/${safePath}.tmdl`;
      files[filePath] = generateEntityTableTmdl(tableName, expressionName);
      entityPartitionPaths.add(filePath);
      allTableNames.push(tableName);
    }
  } else {
    // Non-semantic-model primary source (rare but supported)
    _processRegularSource(primary, files, allTableNames, entityPartitionPaths);
  }

  // ── Process additional sources ────────────────────────────────────────────
  for (const source of config.additionalSources) {
    if (source.type === "SemanticModel") {
      const expressionName = `DirectQuery to AS - ${source.datasetName ?? source.label}`;
      const workspaceName = source.workspaceName ?? "";
      const datasetName = source.datasetName ?? source.label;
      const server =
        source.xmlaEndpoint ??
        `powerbi://api.powerbi.com/v1.0/myorg/${encodeURIComponent(workspaceName)}`;

      expressionEntries.push(generateExpressionEntry(expressionName, server, datasetName));
      queryOrderNames.push(expressionName);

      const tables = source.selectedTables ?? source.tables ?? [];
      for (const tableName of tables) {
        const safePath = tableName.replace(/[^a-zA-Z0-9_\- ]/g, "_");
        const filePath = `definition/tables/${safePath}.tmdl`;
        // Don't overwrite an entity partition already written by a SemanticModel source
        if (!entityPartitionPaths.has(filePath)) {
          files[filePath] = generateEntityTableTmdl(tableName, expressionName);
          entityPartitionPaths.add(filePath);
          allTableNames.push(tableName);
        }
      }
    } else {
      _processRegularSource(source, files, allTableNames, entityPartitionPaths);
    }
  }

  // ── Write expressions.tmdl if any SemanticModel sources exist ────────────
  if (expressionEntries.length > 0) {
    files["definition/expressions.tmdl"] = expressionEntries.join("\n");
  }

  // ── definition/model.tmdl ────────────────────────────────────────────────
  files["definition/model.tmdl"] = generateModelTmdl(allTableNames, queryOrderNames);

  // ── definition/database.tmdl ─────────────────────────────────────────────
  files["definition/database.tmdl"] = generateDatabaseTmdl();

  // ── definition/cultures/en-US.tmdl ───────────────────────────────────────
  files["definition/cultures/en-US.tmdl"] = generateCultureTmdl();

  // ── definition.pbism ─────────────────────────────────────────────────────
  files["definition.pbism"] = generateDefinitionPbism();

  // ── .platform ────────────────────────────────────────────────────────────
  files[".platform"] = generatePlatformFile(config.name);

  return files;
}

/** Helper: add M-partition table files for non-PBI sources.
 *
 *  DataSource TMDL files are intentionally NOT generated here.
 *  Fabric auto-discovers datasources from the M expressions themselves
 *  (e.g. Sql.Database(), Excel.Workbook(), etc.) and adding explicit
 *  dataSource files causes "Credential JSON in datasource '' is malformed"
 *  errors because Fabric then finds duplicate/conflicting datasource entries.
 *  Credentials are configured post-deployment via Power BI service
 *  Settings → Data source credentials (or via an on-prem gateway).
 *
 *  entityPartitionPaths guards against overwriting entity-partition files
 *  already written by a SemanticModel source that has the same table name. */
function _processRegularSource(
  source: CompositeSource,
  files: Record<string, string>,
  allTableNames: string[],
  entityPartitionPaths: Set<string> = new Set()
): void {
  const storageMode: StorageMode = source.storageMode ?? "DirectQuery";
  const tables = source.selectedTables ?? source.tables ?? [];

  if (tables.length === 0) {
    const placeholderName = `${source.label.replace(/[^a-zA-Z0-9]/g, "_")}_Data`;
    const safePath = placeholderName.replace(/[^a-zA-Z0-9_\- ]/g, "_");
    const filePath = `definition/tables/${safePath}.tmdl`;
    if (!entityPartitionPaths.has(filePath)) {
      const mExpr = buildMExpression(source, source.label, placeholderName);
      files[filePath] = generateTableTmdl(placeholderName, source.label, storageMode, mExpr);
      allTableNames.push(placeholderName);
    }
  } else {
    for (const tableName of tables) {
      const safePath = tableName.replace(/[^a-zA-Z0-9_\- ]/g, "_");
      const filePath = `definition/tables/${safePath}.tmdl`;
      // Skip if an entity partition for this table already exists
      if (entityPartitionPaths.has(filePath)) continue;
      const mExpr = buildMExpression(source, source.label, tableName);
      files[filePath] = generateTableTmdl(tableName, source.label, storageMode, mExpr);
      allTableNames.push(tableName);
    }
  }
}

// ─── TMDL → TMSL converter (signature compatibility) ─────────────────────────
/**
 * Kept for API compatibility with the create route. The Fabric REST API path
 * uses the TMDL files from buildTmdlFiles(); TMSL is no longer submitted.
 */
export function buildTmslFromConfig(config: CompositeModelConfig): object {
  const allSources = [config.primarySource, ...config.additionalSources];

  const dataSources = allSources.map((source) => {
    const name = source.label;
    if (source.type === "SemanticModel") {
      return {
        type: "structured",
        name,
        connectionDetails: {
          protocol: "powerbi-xmla",
          address: {
            server:
              source.xmlaEndpoint ??
              `powerbi://api.powerbi.com/v1.0/myorg/${encodeURIComponent(source.workspaceName ?? "")}`,
            database: source.datasetName,
          },
        },
        credential: { AuthenticationKind: "OAuth2", EncryptConnection: false },
      };
    }
    return {
      type: "structured",
      name,
      connectionDetails: {
        protocol:
          source.type === "SQL" || source.type === "AzureSQL"
            ? "tds"
            : source.type.toLowerCase(),
        address: { server: source.server ?? "", database: source.database },
      },
      credential: { AuthenticationKind: "UsernamePassword", EncryptConnection: true },
    };
  });

  const tables = allSources.flatMap((source) => {
    const tableNames =
      source.selectedTables ??
      source.tables ?? [
        `${source.label.replace(/[^a-zA-Z0-9]/g, "_")}_Data`,
      ];
    const mode =
      (source.storageMode ?? "DirectQuery") === "Import" ? "import" : "directQuery";
    return tableNames.map((tableName) => ({
      name: tableName,
      partitions: [
        {
          name: `${tableName}-Partition0`,
          mode,
          source: {
            type: "m",
            expression: buildMExpression(source, source.label, tableName),
          },
        },
      ],
    }));
  });

  return {
    createOrReplace: {
      object: { database: config.name },
      database: {
        name: config.name,
        compatibilityLevel: 1600,
        model: {
          culture: "en-US",
          defaultPowerBIDataSourceVersion: "powerBI_V3",
          dataAccessOptions: { legacyRedirects: true, returnErrorValuesAsNull: true },
          dataSources,
          tables,
          relationships: [],
        },
      },
    },
  };
}

// ─── Human-readable summary ───────────────────────────────────────────────────

export function summarizeTmdl(config: CompositeModelConfig): string {
  const lines: string[] = [
    `Model:     ${config.name}`,
    `Workspace: ${config.targetWorkspaceName}`,
    ``,
    `PRIMARY SOURCE — DirectQuery (live)`,
    `  [${config.primarySource.type}] ${config.primarySource.label}`,
  ];

  if (config.primarySource.type === "SemanticModel") {
    lines.push(`  Workspace: ${config.primarySource.workspaceName ?? "—"}`);
    lines.push(`  Dataset:   ${config.primarySource.datasetName ?? "—"}`);
    const tables = config.primarySource.selectedTables ?? config.primarySource.tables ?? [];
    if (tables.length > 0) {
      lines.push(`  Tables:    ${tables.join(", ")}`);
    }
  }

  if (config.additionalSources.length > 0) {
    lines.push(``, `ADDITIONAL SOURCES`);
    for (const src of config.additionalSources) {
      const mode = src.storageMode ?? "DirectQuery";
      lines.push(`  [${src.type}] ${src.label}  →  ${mode}`);
    }
  }

  const tmdlFiles = buildTmdlFiles(config);
  lines.push(``, `TMDL FILES (${Object.keys(tmdlFiles).length})`);
  for (const f of Object.keys(tmdlFiles)) {
    lines.push(`  ${f}`);
  }

  return lines.join("\n");
}
