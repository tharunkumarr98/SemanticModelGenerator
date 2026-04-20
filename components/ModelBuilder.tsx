"use client";

import { useState } from "react";
import {
  Plus,
  Trash2,
  Download,
  Rocket,
  Database,
  Server,
  FileSpreadsheet,
  Cloud,
  AlertTriangle,
  CheckCircle2,
  X,
  FileCode2,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import type {
  CompositeModelConfig,
  CompositeSource,
  SemanticModel,
  Workspace,
  StorageMode,
} from "@/types";
import { Badge, Spinner } from "./Navigation";
import { buildTmdlFiles, summarizeTmdl } from "@/lib/tmdl";

// ─── Source type metadata ─────────────────────────────────────────────────────

type SourceType = CompositeSource["type"];

const SOURCE_ICONS: Record<SourceType, React.ElementType> = {
  SemanticModel: Database,
  SQL: Server,
  AzureSQL: Cloud,
  Snowflake: Cloud,
  BigQuery: Cloud,
  SharePoint: FileSpreadsheet,
  Excel: FileSpreadsheet,
};

const SOURCE_LABELS: Record<SourceType, string> = {
  SemanticModel: "Power BI Semantic Model",
  SQL: "SQL Server",
  AzureSQL: "Azure SQL Database",
  Snowflake: "Snowflake",
  BigQuery: "Google BigQuery",
  SharePoint: "SharePoint List",
  Excel: "Excel / CSV File",
};

function uid() {
  return Math.random().toString(36).slice(2, 9);
}

function emptySource(type: SourceType): CompositeSource {
  return {
    id: uid(),
    type,
    label: SOURCE_LABELS[type],
    storageMode: "DirectQuery",
  };
}

// ─── TMDL file tree preview ───────────────────────────────────────────────────

function TmdlFileTree({
  files,
  selected,
  onSelect,
}: {
  files: Record<string, string>;
  selected: string | null;
  onSelect: (path: string) => void;
}) {
  // Group into folders
  const grouped: Record<string, string[]> = {};
  const roots: string[] = [];

  for (const path of Object.keys(files)) {
    const parts = path.split("/");
    if (parts.length === 1) {
      roots.push(path);
    } else {
      const folder = parts[0];
      grouped[folder] = grouped[folder] ?? [];
      grouped[folder].push(path);
    }
  }

  const [openFolders, setOpenFolders] = useState<Set<string>>(
    new Set(Object.keys(grouped))
  );

  function toggleFolder(name: string) {
    setOpenFolders((prev) => {
      const next = new Set(prev);
      next.has(name) ? next.delete(name) : next.add(name);
      return next;
    });
  }

  return (
    <div className="font-mono text-xs">
      {/* Root files */}
      {roots.map((path) => (
        <button
          key={path}
          onClick={() => onSelect(path)}
          className={`w-full flex items-center gap-1.5 px-2 py-1 rounded text-left transition-colors ${
            selected === path
              ? "bg-brand-100 text-brand-800"
              : "text-gray-600 hover:bg-gray-100"
          }`}
        >
          <FileCode2 className="w-3 h-3 shrink-0" />
          {path}
        </button>
      ))}

      {/* Sub-folder groups */}
      {Object.entries(grouped).map(([folder, paths]) => (
        <div key={folder}>
          <button
            onClick={() => toggleFolder(folder)}
            className="w-full flex items-center gap-1 px-2 py-1 text-gray-500 hover:text-gray-800 transition-colors"
          >
            {openFolders.has(folder) ? (
              <ChevronDown className="w-3 h-3" />
            ) : (
              <ChevronRight className="w-3 h-3" />
            )}
            <span className="text-gray-700 font-medium">{folder}/</span>
          </button>
          {openFolders.has(folder) &&
            paths.map((path) => {
              const fileName = path.split("/").pop()!;
              return (
                <button
                  key={path}
                  onClick={() => onSelect(path)}
                  className={`w-full flex items-center gap-1.5 px-2 py-1 pl-6 rounded text-left transition-colors ${
                    selected === path
                      ? "bg-brand-100 text-brand-800"
                      : "text-gray-600 hover:bg-gray-100"
                  }`}
                >
                  <FileCode2 className="w-3 h-3 shrink-0" />
                  {fileName}
                </button>
              );
            })}
        </div>
      ))}
    </div>
  );
}

// ─── Source configuration form ────────────────────────────────────────────────

function SourceForm({
  source,
  workspaces,
  onModelSearch,
  onChange,
  onRemove,
  isPrimary,
}: {
  source: CompositeSource;
  workspaces: (Workspace & { isPremium?: boolean })[];
  onModelSearch: (workspaceId: string) => Promise<SemanticModel[]>;
  onChange: (updated: CompositeSource) => void;
  onRemove?: () => void;
  isPrimary: boolean;
}) {
  const [models, setModels] = useState<SemanticModel[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [availableTables, setAvailableTables] = useState<{ name: string }[]>([]);
  const [loadingTables, setLoadingTables] = useState(false);

  async function handleWorkspaceChange(wsId: string) {
    onChange({
      ...source,
      workspaceId: wsId,
      workspaceName: workspaces.find((w) => w.id === wsId)?.name,
      datasetId: undefined,
      datasetName: undefined,
      selectedTables: undefined,
    });
    setAvailableTables([]);
    if (!wsId) return;
    setLoadingModels(true);
    try {
      const ms = await onModelSearch(wsId);
      setModels(ms);
    } finally {
      setLoadingModels(false);
    }
  }

  async function handleModelChange(datasetId: string, modelsList: SemanticModel[]) {
    const m = modelsList.find((x) => x.id === datasetId);
    // Optimistically update without tables first
    onChange({
      ...source,
      datasetId,
      datasetName: m?.name,
      selectedTables: undefined,
      xmlaEndpoint: source.workspaceId
        ? `powerbi://api.powerbi.com/v1.0/myorg/${encodeURIComponent(
            workspaces.find((w) => w.id === source.workspaceId)?.name ?? ""
          )}`
        : undefined,
    });
    setAvailableTables([]);
    if (!datasetId) return;

    // Fetch the table list from Power BI REST API
    setLoadingTables(true);
    try {
      const wsId = source.workspaceId ?? "";
      const res = await fetch(
        `/api/datasets/${datasetId}${wsId ? `?workspaceId=${wsId}` : ""}`
      );
      if (res.ok) {
        const data = await res.json();
        const tableNames: { name: string }[] = (data.tables ?? []).map(
          (t: { name: string }) => ({ name: t.name })
        );
        setAvailableTables(tableNames);
        // Auto-select all tables
        onChange({
          ...source,
          datasetId,
          datasetName: m?.name,
          selectedTables: tableNames.map((t) => t.name),
          xmlaEndpoint: source.workspaceId
            ? `powerbi://api.powerbi.com/v1.0/myorg/${encodeURIComponent(
                workspaces.find((w) => w.id === source.workspaceId)?.name ?? ""
              )}`
            : undefined,
        });
      }
    } finally {
      setLoadingTables(false);
    }
  }

  function toggleTable(tableName: string, checked: boolean) {
    const current = source.selectedTables ?? [];
    onChange({
      ...source,
      selectedTables: checked
        ? [...current, tableName]
        : current.filter((n) => n !== tableName),
    });
  }

  function toggleAllTables(checked: boolean) {
    onChange({
      ...source,
      selectedTables: checked ? availableTables.map((t) => t.name) : [],
    });
  }

  const Icon = SOURCE_ICONS[source.type];

  return (
    <div
      className={`border rounded-xl p-4 ${
        isPrimary
          ? "border-brand-300 bg-brand-50/30"
          : "border-gray-200 bg-white"
      }`}
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div
            className={`w-7 h-7 rounded-lg flex items-center justify-center ${
              isPrimary ? "bg-brand-100" : "bg-gray-100"
            }`}
          >
            <Icon
              className={`w-4 h-4 ${
                isPrimary ? "text-brand-600" : "text-gray-500"
              }`}
            />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-900">
              {SOURCE_LABELS[source.type]}
            </p>
            {isPrimary && (
              <p className="text-xs text-brand-600">
                Primary — DirectQuery live connection
              </p>
            )}
          </div>
        </div>
        {onRemove && (
          <button
            onClick={onRemove}
            className="p-1 text-gray-400 hover:text-red-500 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Label */}
      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-600 mb-1">
          Display name
        </label>
        <input
          value={source.label}
          onChange={(e) => onChange({ ...source, label: e.target.value })}
          className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
          placeholder="Source label"
        />
      </div>

      {/* Semantic model picker */}
      {source.type === "SemanticModel" && (
        <>
          <div className="mb-3">
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Workspace
            </label>
            <select
              value={source.workspaceId ?? ""}
              onChange={(e) => handleWorkspaceChange(e.target.value)}
              className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="">Select workspace…</option>
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name} {ws.isPremium ? "★ Premium" : ""}
                </option>
              ))}
            </select>
          </div>
          <div className="mb-3">
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Semantic model
            </label>
            {loadingModels ? (
              <div className="flex items-center gap-2 text-xs text-gray-500 py-2">
                <Spinner size="sm" /> Loading models…
              </div>
            ) : (
              <select
                value={source.datasetId ?? ""}
                onChange={(e) => handleModelChange(e.target.value, models)}
                disabled={models.length === 0}
                className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:bg-gray-50"
              >
                <option value="">
                  {models.length === 0
                    ? "Select a workspace first"
                    : "Select model…"}
                </option>
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* ── Table selection ──────────────────────────────────────────── */}
          {source.datasetId && (
            <div className="mb-3">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-gray-600">
                  Tables to include
                </label>
                {loadingTables ? (
                  <span className="text-xs text-gray-400 flex items-center gap-1">
                    <Spinner size="sm" /> Fetching…
                  </span>
                ) : availableTables.length > 0 ? (
                  <span className="text-xs text-gray-400">
                    {(source.selectedTables ?? []).length} / {availableTables.length} selected
                  </span>
                ) : null}
              </div>

              {loadingTables ? (
                <div className="text-xs text-gray-400 py-2 pl-1">
                  Loading table list…
                </div>
              ) : availableTables.length > 0 ? (
                <div className="border border-gray-200 rounded-lg overflow-hidden">
                  {/* Select-all row */}
                  <label className="flex items-center gap-2 px-3 py-2 bg-gray-50 border-b border-gray-100 cursor-pointer hover:bg-gray-100 transition-colors">
                    <input
                      type="checkbox"
                      checked={
                        (source.selectedTables ?? []).length === availableTables.length &&
                        availableTables.length > 0
                      }
                      onChange={(e) => toggleAllTables(e.target.checked)}
                      className="accent-brand-600"
                    />
                    <span className="text-xs font-medium text-gray-700">
                      Select all tables
                    </span>
                  </label>
                  {/* Individual table rows */}
                  <div className="max-h-44 overflow-y-auto divide-y divide-gray-50">
                    {availableTables.map((table) => (
                      <label
                        key={table.name}
                        className="flex items-center gap-2 px-3 py-1.5 cursor-pointer hover:bg-gray-50 transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={(source.selectedTables ?? []).includes(table.name)}
                          onChange={(e) => toggleTable(table.name, e.target.checked)}
                          className="accent-brand-600"
                        />
                        <Database className="w-3 h-3 text-gray-400 shrink-0" />
                        <span className="text-xs text-gray-700">{table.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-gray-400 pl-1">
                  No tables returned by the API — the model may be large or
                  schema introspection is disabled. Enter table names manually:
                </p>
              )}

              {/* Manual fallback when API returns no tables */}
              {!loadingTables && availableTables.length === 0 && source.datasetId && (
                <input
                  value={(source.selectedTables ?? []).join(", ")}
                  onChange={(e) =>
                    onChange({
                      ...source,
                      selectedTables: e.target.value
                        .split(",")
                        .map((t) => t.trim())
                        .filter(Boolean),
                    })
                  }
                  className="mt-2 w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  placeholder="Orders, Products, Customers"
                />
              )}
            </div>
          )}
        </>
      )}

      {/* Database sources */}
      {(source.type === "SQL" || source.type === "AzureSQL") && (
        <div className="grid grid-cols-2 gap-3 mb-3">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Server
            </label>
            <input
              value={source.server ?? ""}
              onChange={(e) => onChange({ ...source, server: e.target.value })}
              className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              placeholder={
                source.type === "AzureSQL"
                  ? "server.database.windows.net"
                  : "SERVERNAME\\INSTANCE"
              }
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Database
            </label>
            <input
              value={source.database ?? ""}
              onChange={(e) =>
                onChange({ ...source, database: e.target.value })
              }
              className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              placeholder="my_database"
            />
          </div>
        </div>
      )}

      {(source.type === "Snowflake" || source.type === "BigQuery") && (
        <div className="grid grid-cols-2 gap-3 mb-3">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              {source.type === "Snowflake" ? "Account URL" : "Project ID"}
            </label>
            <input
              value={source.server ?? ""}
              onChange={(e) => onChange({ ...source, server: e.target.value })}
              className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              placeholder={
                source.type === "Snowflake"
                  ? "account.snowflakecomputing.com"
                  : "my-gcp-project"
              }
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              {source.type === "Snowflake" ? "Database" : "Dataset"}
            </label>
            <input
              value={source.database ?? ""}
              onChange={(e) =>
                onChange({ ...source, database: e.target.value })
              }
              className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              placeholder={source.type === "Snowflake" ? "ANALYTICS" : "my_dataset"}
            />
          </div>
        </div>
      )}

      {source.type === "SharePoint" && (
        <div className="mb-3">
          <label className="block text-xs font-medium text-gray-600 mb-1">
            SharePoint site URL
          </label>
          <input
            value={source.server ?? ""}
            onChange={(e) => onChange({ ...source, server: e.target.value })}
            className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            placeholder="https://yourtenant.sharepoint.com/sites/yoursite"
          />
        </div>
      )}

      {source.type === "Excel" && (
        <div className="mb-3">
          <label className="block text-xs font-medium text-gray-600 mb-1">
            File path (gateway)
          </label>
          <input
            value={source.filePath ?? ""}
            onChange={(e) => onChange({ ...source, filePath: e.target.value })}
            className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            placeholder="C:\Data\Sales.xlsx"
          />
        </div>
      )}

      {/* Tables (optional comma-separated list) */}
      {source.type !== "SemanticModel" && (
        <div className="mb-3">
          <label className="block text-xs font-medium text-gray-600 mb-1">
            Tables to include{" "}
            <span className="text-gray-400 font-normal">
              (comma-separated, leave blank for placeholder)
            </span>
          </label>
          <input
            value={(source.tables ?? []).join(", ")}
            onChange={(e) =>
              onChange({
                ...source,
                tables: e.target.value
                  .split(",")
                  .map((t) => t.trim())
                  .filter(Boolean),
              })
            }
            className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            placeholder="Orders, Products, Customers"
          />
        </div>
      )}

      {/* Storage mode (additional sources only) */}
      {!isPrimary && (
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">
            Storage mode
          </label>
          <select
            value={source.storageMode ?? "DirectQuery"}
            onChange={(e) =>
              onChange({ ...source, storageMode: e.target.value as StorageMode })
            }
            className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            <option value="DirectQuery">DirectQuery</option>
            <option value="Import">Import</option>
            <option value="Dual">Dual</option>
          </select>
          <p className="text-xs text-gray-400 mt-1">
            DirectQuery = live query. Import = cached copy. Dual = both.
          </p>
        </div>
      )}
    </div>
  );
}

// ─── Main builder ─────────────────────────────────────────────────────────────

interface Props {
  workspaces: (Workspace & { isPremium?: boolean })[];
  onParentModelSearch: (workspaceId: string) => Promise<SemanticModel[]>;
}

type DeployStatus =
  | { type: "idle" }
  | { type: "loading" }
  | { type: "success"; message: string; tmdlFiles: Record<string, string> }
  | { type: "error"; message: string; tmdlFiles?: Record<string, string> };

export default function ModelBuilder({ workspaces, onParentModelSearch }: Props) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [targetWorkspaceId, setTargetWorkspaceId] = useState("");
  const [primarySource, setPrimarySource] = useState<CompositeSource>(
    emptySource("SemanticModel")
  );
  const [additionalSources, setAdditionalSources] = useState<CompositeSource[]>([]);
  const [status, setStatus] = useState<DeployStatus>({ type: "idle" });
  const [previewFile, setPreviewFile] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const targetWorkspace = workspaces.find((w) => w.id === targetWorkspaceId);

  function addSource(type: SourceType) {
    setAdditionalSources((prev) => [...prev, emptySource(type)]);
  }
  function updateSource(id: string, updated: CompositeSource) {
    setAdditionalSources((prev) => prev.map((s) => (s.id === id ? updated : s)));
  }
  function removeSource(id: string) {
    setAdditionalSources((prev) => prev.filter((s) => s.id !== id));
  }

  const config: CompositeModelConfig = {
    name,
    description,
    targetWorkspaceId,
    targetWorkspaceName: targetWorkspace?.name ?? "",
    primarySource,
    additionalSources,
    defaultStorageMode: "DirectQuery",
  };

  const canBuild = !!name && !!targetWorkspaceId && !!primarySource.datasetId;
  const tmdlPreview = name && primarySource.datasetId ? buildTmdlFiles(config) : null;

  // ── Deploy ──────────────────────────────────────────────────────────────────
  async function handleDeploy() {
    if (!canBuild) return;
    setStatus({ type: "loading" });
    try {
      const res = await fetch("/api/models/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      const data = await res.json();
      if (data.success) {
        setStatus({
          type: "success",
          message: `"${name}" deployed to ${targetWorkspace?.name}.`,
          tmdlFiles: data.tmdlFiles ?? {},
        });
      } else {
        setStatus({
          type: "error",
          message: data.error,
          tmdlFiles: data.tmdlFiles,
        });
      }
    } catch (err: unknown) {
      setStatus({
        type: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // ── Download TMDL ZIP ───────────────────────────────────────────────────────
  async function handleDownloadTmdl() {
    if (!name || !primarySource.datasetId) return;
    setDownloading(true);
    try {
      const res = await fetch("/api/models/download-tmdl", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${name}.tmdl.zip`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      alert(`Download failed: ${err instanceof Error ? err.message : err}`);
    } finally {
      setDownloading(false);
    }
  }

  // ── TMDL files from status or live preview ──────────────────────────────────
  const displayedFiles =
    status.type === "success" || status.type === "error"
      ? (status as any).tmdlFiles
      : tmdlPreview;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* ── LEFT: Form ── */}
      <div className="lg:col-span-2 space-y-6">
        {/* Model details */}
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="text-sm font-semibold text-gray-900 mb-4">Model details</h2>
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-medium text-gray-600 mb-1">
                Model name *
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                placeholder="Sales Composite Model"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-medium text-gray-600 mb-1">
                Target workspace *
              </label>
              <select
                value={targetWorkspaceId}
                onChange={(e) => setTargetWorkspaceId(e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                <option value="">Select workspace…</option>
                {workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name} {ws.isPremium ? "★" : ""}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">
                Description
              </label>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                placeholder="Optional"
              />
            </div>
          </div>
        </div>

        {/* Primary source */}
        <div>
          <h2 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
            Primary Source
            <Badge variant="default">Live → DirectQuery</Badge>
          </h2>
          <SourceForm
            source={primarySource}
            workspaces={workspaces}
            onModelSearch={onParentModelSearch}
            onChange={setPrimarySource}
            isPrimary
          />
        </div>

        {/* Additional sources */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-gray-900">
              Additional Sources
              <span className="text-gray-400 font-normal ml-1">
                ({additionalSources.length})
              </span>
            </h2>
          </div>

          {additionalSources.length === 0 && (
            <p className="text-xs text-gray-400 mb-3">
              Adding a source activates composite mode — the primary live connection
              becomes DirectQuery and new sources are merged in.
            </p>
          )}

          <div className="space-y-3 mb-3">
            {additionalSources.map((src) => (
              <SourceForm
                key={src.id}
                source={src}
                workspaces={workspaces}
                onModelSearch={onParentModelSearch}
                onChange={(u) => updateSource(src.id, u)}
                onRemove={() => removeSource(src.id)}
                isPrimary={false}
              />
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                "SemanticModel",
                "SQL",
                "AzureSQL",
                "Snowflake",
                "BigQuery",
                "SharePoint",
                "Excel",
              ] as SourceType[]
            ).map((type) => {
              const Icon = SOURCE_ICONS[type];
              return (
                <button
                  key={type}
                  onClick={() => addSource(type)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-dashed border-gray-300 rounded-lg text-gray-600 hover:border-brand-400 hover:text-brand-600 hover:bg-brand-50 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <Icon className="w-3.5 h-3.5" />
                  {SOURCE_LABELS[type]}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── RIGHT: TMDL preview + actions ── */}
      <div className="space-y-4">
        {/* TMDL file tree */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center gap-2">
            <FileCode2 className="w-4 h-4 text-brand-500" />
            <h3 className="text-sm font-semibold text-gray-900">TMDL files</h3>
            {displayedFiles && (
              <span className="text-xs text-gray-400 ml-auto">
                {Object.keys(displayedFiles).length} files
              </span>
            )}
          </div>

          {displayedFiles ? (
            <div className="p-2">
              <TmdlFileTree
                files={displayedFiles}
                selected={previewFile}
                onSelect={setPreviewFile}
              />
            </div>
          ) : (
            <p className="text-xs text-gray-400 p-4">
              Fill in model name + primary source to preview TMDL files.
            </p>
          )}
        </div>

        {/* File content preview */}
        {previewFile && displayedFiles && displayedFiles[previewFile] && (
          <div className="bg-gray-900 rounded-xl overflow-hidden">
            <div className="flex items-center justify-between px-3 py-2 border-b border-gray-700">
              <span className="text-xs text-gray-400 font-mono">{previewFile}</span>
              <button
                onClick={() => setPreviewFile(null)}
                className="text-gray-500 hover:text-gray-300"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <pre className="text-xs text-green-300 font-mono p-3 overflow-auto max-h-56 leading-relaxed">
              {displayedFiles[previewFile]}
            </pre>
          </div>
        )}

        {/* Actions */}
        <div className="space-y-2">
          <button
            onClick={handleDeploy}
            disabled={!canBuild || status.type === "loading"}
            className="w-full flex items-center justify-center gap-2 bg-brand-600 text-white px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {status.type === "loading" ? (
              <>
                <Spinner size="sm" /> Deploying via XMLA…
              </>
            ) : (
              <>
                <Rocket className="w-4 h-4" /> Deploy to workspace
              </>
            )}
          </button>

          <button
            onClick={handleDownloadTmdl}
            disabled={!canBuild || downloading}
            className="w-full flex items-center justify-center gap-2 border border-gray-200 text-gray-700 px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {downloading ? (
              <>
                <Spinner size="sm" /> Packaging…
              </>
            ) : (
              <>
                <Download className="w-4 h-4" /> Download TMDL (.zip)
              </>
            )}
          </button>
        </div>

        {/* TMDL usage hint */}
        <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 text-xs text-gray-500 space-y-1">
          <p className="font-medium text-gray-700">Using the TMDL ZIP</p>
          <p>• <strong>Tabular Editor 3:</strong> File → Open → From Folder</p>
          <p>• <strong>Power BI Desktop:</strong> File → Import → Power Query</p>
          <p>• <strong>pbi-tools CLI:</strong> <code className="bg-gray-100 px-1 rounded">pbi-tools deploy &lt;folder&gt;</code></p>
          <p>• <strong>SSMS:</strong> Connect XMLA → New Query → paste TMDL</p>
        </div>

        {/* Status */}
        {(status.type === "success" || status.type === "error") && (
          <div
            className={`rounded-xl border p-4 ${
              status.type === "success"
                ? "bg-green-50 border-green-200"
                : "bg-red-50 border-red-200"
            }`}
          >
            <div className="flex items-start gap-2">
              {status.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
              )}
              <div className="flex-1">
                <p
                  className={`text-xs font-medium ${
                    status.type === "success" ? "text-green-800" : "text-red-800"
                  }`}
                >
                  {status.type === "success" ? "Deployed!" : "Deployment failed"}
                </p>
                <p
                  className={`text-xs mt-0.5 ${
                    status.type === "success" ? "text-green-700" : "text-red-700"
                  }`}
                >
                  {status.message}
                </p>
                {status.type === "error" && (
                  <p className="text-xs text-red-600 mt-1">
                    Download the TMDL ZIP and apply via SSMS or Tabular Editor.
                  </p>
                )}
              </div>
              <button onClick={() => setStatus({ type: "idle" })}>
                <X className="w-3.5 h-3.5 text-gray-400" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
