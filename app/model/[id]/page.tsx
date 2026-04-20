import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { getDataset, getDatasetDatasources, getDatasetTables } from "@/lib/powerbi";
import TableExplorer from "@/components/TableExplorer";
import { Badge } from "@/components/Navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Database,
  RefreshCw,
  ExternalLink,
  Server,
  Plus,
  Info,
} from "lucide-react";

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ workspaceId?: string }>;
}

const SOURCE_TYPE_COLORS: Record<string, string> = {
  Sql: "bg-blue-50 text-blue-700 border-blue-200",
  OData: "bg-purple-50 text-purple-700 border-purple-200",
  File: "bg-green-50 text-green-700 border-green-200",
  Snowflake: "bg-cyan-50 text-cyan-700 border-cyan-200",
  AzureDataLakeStorage: "bg-orange-50 text-orange-700 border-orange-200",
};

export default async function ModelDetailPage({ params, searchParams }: Props) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/");

  const accessToken = (session as any).accessToken as string;
  const { id: datasetId } = await params;
  const { workspaceId } = await searchParams;

  let dataset: any = null;
  let datasources: any[] = [];
  let tables: any[] = [];
  let error: string | null = null;

  try {
    [dataset, datasources, tables] = await Promise.all([
      getDataset(datasetId, accessToken),
      getDatasetDatasources(datasetId, accessToken).catch(() => []),
      getDatasetTables(datasetId, accessToken).catch(() => []),
    ]);
  } catch (err: unknown) {
    error = err instanceof Error ? err.message : "Failed to load model";
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <Link
          href={workspaceId ? `/workspace/${workspaceId}` : "/dashboard"}
          className="p-2 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <h1 className="text-xl font-bold text-gray-900 truncate">
              {dataset?.name ?? "Loading…"}
            </h1>
            {dataset?.isRefreshable && <Badge variant="success">Refreshable</Badge>}
            {dataset?.targetStorageMode === "PremiumFiles" && (
              <Badge variant="premium">Premium storage</Badge>
            )}
          </div>
          <p className="text-xs text-gray-400 font-mono">{datasetId}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {dataset?.webUrl && (
            <a
              href={dataset.webUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 border border-gray-200 text-gray-600 px-3 py-1.5 rounded-lg text-xs hover:bg-gray-50 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Open in Power BI
            </a>
          )}
          <Link
            href={`/builder?parentDatasetId=${datasetId}&parentWorkspaceId=${workspaceId ?? ""}`}
            className="flex items-center gap-1.5 bg-brand-600 text-white px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-brand-700 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> Use as parent model
          </Link>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-6 text-sm text-red-700">
          <strong>Error:</strong> {error}
        </div>
      )}

      {dataset && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Schema explorer */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-100 flex items-center gap-2">
                <Database className="w-4 h-4 text-brand-500" />
                <h2 className="text-sm font-semibold text-gray-900">
                  Tables & columns
                </h2>
                <span className="text-xs text-gray-400 ml-auto">
                  {tables.length} table{tables.length !== 1 ? "s" : ""}
                </span>
              </div>
              <div className="max-h-[600px] overflow-y-auto scrollbar-thin">
                <TableExplorer tables={tables} />
              </div>
            </div>
          </div>

          {/* Right: Metadata */}
          <div className="space-y-4">
            {/* Model info */}
            <div className="bg-white rounded-xl border border-gray-200 p-4">
              <h3 className="text-sm font-semibold text-gray-900 mb-3">Model info</h3>
              <dl className="space-y-2">
                {[
                  { label: "Configured by", value: dataset.configuredBy },
                  { label: "Storage mode", value: dataset.targetStorageMode ?? "Standard" },
                  { label: "Add rows API", value: dataset.addRowsAPIEnabled ? "Enabled" : "Disabled" },
                ].map((item) =>
                  item.value ? (
                    <div key={item.label} className="flex justify-between gap-2">
                      <dt className="text-xs text-gray-500">{item.label}</dt>
                      <dd className="text-xs font-medium text-gray-900 text-right">{item.value}</dd>
                    </div>
                  ) : null
                )}
              </dl>
            </div>

            {/* Data sources */}
            <div className="bg-white rounded-xl border border-gray-200 p-4">
              <div className="flex items-center gap-2 mb-3">
                <Server className="w-4 h-4 text-gray-400" />
                <h3 className="text-sm font-semibold text-gray-900">Data sources</h3>
                <span className="text-xs text-gray-400 ml-auto">{datasources.length}</span>
              </div>
              {datasources.length === 0 ? (
                <p className="text-xs text-gray-400">No data sources returned by REST API.</p>
              ) : (
                <div className="space-y-2">
                  {datasources.map((src, i) => (
                    <div key={i} className="rounded-lg border border-gray-100 p-3">
                      <div className="flex items-center gap-2 mb-1">
                        <span
                          className={`text-xs px-1.5 py-0.5 rounded border font-medium ${
                            SOURCE_TYPE_COLORS[src.datasourceType] ?? "bg-gray-50 text-gray-600 border-gray-200"
                          }`}
                        >
                          {src.datasourceType}
                        </span>
                      </div>
                      {src.connectionDetails?.server && (
                        <p className="text-xs font-mono text-gray-500 truncate">
                          {src.connectionDetails.server}
                        </p>
                      )}
                      {src.connectionDetails?.database && (
                        <p className="text-xs text-gray-400 truncate">
                          {src.connectionDetails.database}
                        </p>
                      )}
                      {src.connectionDetails?.url && (
                        <p className="text-xs font-mono text-gray-500 truncate">
                          {src.connectionDetails.url}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Upstream datasets */}
            {dataset.upstreamDatasets && dataset.upstreamDatasets.length > 0 && (
              <div className="bg-white rounded-xl border border-gray-200 p-4">
                <h3 className="text-sm font-semibold text-gray-900 mb-3">Upstream models</h3>
                <div className="space-y-2">
                  {dataset.upstreamDatasets.map((up: any) => (
                    <Link
                      key={up.datasetId}
                      href={`/model/${up.datasetId}`}
                      className="block rounded-lg border border-gray-100 p-2 hover:border-brand-200 hover:bg-brand-50 transition-colors"
                    >
                      <p className="text-xs font-medium text-gray-800">{up.datasetName ?? up.datasetId}</p>
                      {up.workspaceName && (
                        <p className="text-xs text-gray-400">{up.workspaceName}</p>
                      )}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
